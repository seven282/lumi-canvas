// Trash domain (split from shared.ts, #546).
import { z, type Ctx } from "@hatch/space-sdk";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { extractBlobKeysTolerant } from "./payload-repair";
import { detachedCleanup, reclaimBlobs } from "./board-blob-reclaim";
import { rowToFull } from "./shared-board-state";
import { KIND_LABELS, boardNameOf, logActivityStatement } from "./shared-ops";

export async function prepareTrashNodes(
  ctx: Ctx,
  ids: number[],
  boardIdScope?: number,
  // Every id that must still exist when the caller's batch lands
  // (fix 268): deleteNodes passes the whole cross-board set so a
  // concurrent delete of any one card skips every trash insert
  // (and the conditional deletes) instead of trashing a subset
  // twice or deleting the rest untrashed. Defaults to this
  // call's own rows.
  guardIds?: number[],
): Promise<{
  title: string;
  boardId: number | null;
  statement: BatchItem<"sqlite"> | null;
  count: number;
  ids: number[];
}> {
  const db = ctx.db<typeof schema>();
  const found = await db
    .select()
    .from(schema.nodes)
    .where(inArray(schema.nodes.id, ids));
  // Scoped callers (deleteNodes) trash only their own board's
  // cards; unscoped rows are never swept into another project.
  const rows =
    boardIdScope == null
      ? found
      : found.filter((r) => r.boardId === boardIdScope);
  if (rows.length === 0) {
    return { title: "", boardId: null, statement: null, count: 0, ids: [] };
  }
  const idSet = new Set(rows.map((r) => r.id));
  const boardId = rows[0]?.boardId ?? null;
  const edgeRows =
    boardId == null
      ? []
      : await db
          .select()
          .from(schema.edges)
          .where(eq(schema.edges.boardId, boardId));
  const edges = edgeRows
    .filter((e) => idSet.has(e.fromId) || idSet.has(e.toId))
    .map((e) => ({
      id: e.id,
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ?? "",
    }));
  const first = rows[0];
  const firstTitle = first
    ? first.title || KIND_LABELS[first.kind] || "卡片"
    : "卡片";
  const title =
    rows.length === 1 ? firstTitle : `${rows.length} 张卡片（「${firstTitle}」等）`;
  // v1.6.13: hand the trash insert back as a statement so the
  // caller lands trash + card/edge deletion in ONE batch — a
  // failure between the two used to leave a trash copy of cards
  // that were still on the board (restore then duplicated them).
  // Fix 268: the insert is conditional (INSERT..SELECT from the
  // source rows): if a concurrent delete already removed any
  // guarded card, this inserts nothing, so two racing deletes
  // cannot each land a trash copy. Callers pair it with equally
  // conditional deletes and check the delete returning count.
  const guard = guardIds ?? rows.map((r) => r.id);
  const statement = db.insert(schema.trashItems).select(
    db.select({
      // Explicit id past sqlite_sequence (never reuse a purged
      // trash id), computed inside the batch transaction.
      id: sql<number>`(SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'trash_items'), (SELECT COALESCE(MAX(id), 0) FROM trash_items)) + 1)`.as("id"),
      boardId: sql<number | null>`${boardId}`.as("boardId"),
      boardName: sql<string>`${await boardNameOf(ctx, boardId)}`.as("boardName"),
      kind: sql<"nodes">`${"nodes"}`.as("kind"),
      title: sql<string>`${title}`.as("title"),
      payload: sql<string>`${JSON.stringify({ nodes: rows.map(rowToFull), edges })}`.as("payload"),
      nodeCount: sql<number>`${rows.length}`.as("nodeCount"),
      createdAt: sql<number>`${Date.now()}`.as("createdAt"),
    }).from(schema.nodes).where(and(
      eq(schema.nodes.id, rows[0]?.id ?? -1),
      sql`(SELECT COUNT(*) FROM nodes WHERE id IN (${sql.join(
        guard.map((id) => sql`${id}`), sql`, `,
      )})) = ${guard.length}`,
    )).limit(1),
  );
  return { title, boardId, statement, count: rows.length, ids: rows.map((r) => r.id) };
}

export const trashOut = z.object({
  id: z.number(),
  kind: z.enum(["nodes", "board"]),
  title: z.string(),
  boardName: z.string(),
  nodeCount: z.number(),
  createdAt: z.string(),
});

export const activityOut = z.object({
  id: z.number(),
  boardId: z.number().nullable(),
  boardName: z.string(),
  action: z.string(),
  detail: z.string(),
  // Audit actor (review14 #465): role/kind only, no PII.
  actorRole: z.string(),
  actorKind: z.string(),
  createdAt: z.string(),
});

/** Permanently delete one trash entry and its unreferenced blobs. */
export async function purgeTrashInternal(
  ctx: Ctx,
  trashId: number,
  // #531: single-item purge audits inside the delete batch;
  // emptyTrash omits it and logs one summary for the run.
  audit?: { action: string; detail: string },
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [item] = await db
    .select()
    .from(schema.trashItems)
    .where(eq(schema.trashItems.id, trashId))
    .limit(1);
  if (!item) return false;
  // Loose extraction: a payload strict parsing rejects must
  // still purge its pictures instead of leaking them (fix 3).
  const blobKeys = extractBlobKeysTolerant(item.payload);
  // Atomic row cleanup (review item 103): the trash row and the
  // detached snapshot/generation/bookmark rows land in ONE batch,
  // so a failure keeps the trash entry (and its retry path)
  // instead of orphaning detached rows behind a vanished entry.
  // Snapshots / generations / bookmarks of a deleted board were
  // kept so a restore could reattach them; a purge removes them
  // for good. Detached rows (v1.6.32) carry the old board id in
  // detached_board_id with board_id NULL.
  let detachedBoardId: number | null = null;
  if (item.kind === "board" && item.boardId != null) {
    const [board] = await db
      .select({ id: schema.boards.id })
      .from(schema.boards)
      .where(eq(schema.boards.id, item.boardId))
      .limit(1);
    if (!board) detachedBoardId = item.boardId;
  }
  const detached = detachedBoardId != null
    ? await detachedCleanup(ctx, detachedBoardId)
    : null;
  const statements = [
    ...(audit
      ? [logActivityStatement(ctx, null, audit.action, audit.detail,
          sql`EXISTS (SELECT 1 FROM trash_items WHERE id = ${trashId})`,
          item.boardName)]
      : []),
    db
      .delete(schema.trashItems)
      .where(eq(schema.trashItems.id, trashId))
      .returning({ id: schema.trashItems.id }),
    ...(detached?.statements ?? []),
  ];
  const [first, ...rest] = statements;
  const results = first ? await db.batch([first, ...rest] as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]) : [];
  // A concurrent purge won the race: the trash row was already
  // gone, so report "nothing purged" instead of false success.
  const deletedRows = Array.isArray(results)
    ? results[audit ? 1 : 0] : null;
  if (Array.isArray(deletedRows) && deletedRows.length === 0) return false;
  // Blobs live outside the DB batch, so they go last and only
  // when nothing references them any more (fix 266: detached
  // snapshot/generation keys are collected too, not just the
  // trash payload's).
  await reclaimBlobs(
    ctx, [...blobKeys, ...(detached?.blobKeys ?? [])], "purgeTrash");
  return true;
}


// v1.3.4 split: activity/ops/rate-limit live in shared-ops.ts.

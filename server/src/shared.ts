// Component engineering round 3 (v0.11.0): shared schemas and
// helpers for the server actions, extracted verbatim from
// actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { z, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { nextUpdatedAt, parseData } from "./core";
import { assertBoardExists, extractBlobKeysTolerant } from "./payload-repair";
export { assertBoardExists, parseBoardPayloadTolerant } from "./payload-repair";
export { assertBoardCapacity, boardRevGuardStatement, assertTemplateCapacity, casUpdateNode, pruneRetention, RETENTION_CAPS, touchBoardStatement, touchBoardsStatement, boardCapacityGuardStatement, batchWithBoardCapacity, boardCountGuardStatement, batchWithBoardCountCap, assertBoardCountCapacity, templateCountGuardStatement, batchWithTemplateCap, MAX_BOARDS, MAX_BOOKMARKS_PER_BOARD, templateBlobKeys, reclaimBlobs, detachedCleanup, sweepOrphanBlobs, type PruneResult } from "./board-guard";
import { detachedCleanup, reclaimBlobs } from "./board-guard";
import { captureBoardPayload, rowToFull } from "./shared-board-state";
export { kindSchema, fullNodeSchema, fullEdgeSchema, captureBoardPayload, captureBoardState, replaceBoardStateInternal, rowToFull, type FullNode, type FullEdge, type BoardPayload } from "./shared-board-state";
import { kindSchema } from "./shared-board-state";
export { NodeNotFoundError, getNodeRow, getNodeRowOrNull, type NodeRow } from "./node-row";
import type { NodeRow } from "./node-row";

import { KIND_LABELS, boardNameOf, logActivity, recordOps } from "./shared-ops";
import { resolveBlobUrls } from "./shared-blobs";

export {
  composeGeneration,
  referenceDescCache,
  referencePromptSuffix,
} from "./shared-generation";
export { stylePromptSuffix } from "./shared-style";

export const dataSchema = z.record(z.string(), z.string().max(120_000));

export const nodeOut = z.object({
  id: z.number(),
  boardId: z.number(),
  kind: kindSchema,
  title: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  z: z.number(),
  color: z.string(),
  data: dataSchema,
  imageUrl: z.string().nullable(),
  thumbUrl: z.string().nullable(),
  /** Generated clip URL (data.genVideoKey) so shot/final cards
   *  play on the card face without a per-card fetch (v1.6.59). */
  genVideoUrl: z.string().nullable(),
  // Returned so the client can restore exact board states (undo /
  // redo) including which stored image each card points at.
  imageBlobKey: z.string().nullable(),
  thumbBlobKey: z.string().nullable(),
  updatedAt: z.string(),
});

export const boardOut = z.object({
  id: z.number(),
  name: z.string(),
  nodeCount: z.number(),
  rev: z.number(),
  updatedAt: z.string(),
});



export async function nodeToOut(
  ctx: Ctx,
  row: NodeRow,
  urls?: Map<string, string | null>,
): Promise<z.infer<typeof nodeOut>> {
  const data = parseData(row.data);
  const resolved = urls ?? (await resolveBlobUrls(ctx, [row.imageBlobKey, row.thumbBlobKey, data.genVideoKey]));
  return {
    id: row.id, boardId: row.boardId, kind: row.kind, title: row.title,
    x: row.x, y: row.y, w: row.w, h: row.h, z: row.z, color: row.color,
    data,
    imageUrl: row.imageBlobKey ? (resolved.get(row.imageBlobKey) ?? null) : null,
    thumbUrl: row.thumbBlobKey ? (resolved.get(row.thumbBlobKey) ?? null) : null,
    genVideoUrl: data.genVideoKey ? (resolved.get(data.genVideoKey) ?? null) : null,
    imageBlobKey: row.imageBlobKey, thumbBlobKey: row.thumbBlobKey,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Whole-board variant: one deduped, concurrency-capped blob-URL
 *  resolution for every card instead of 2 serial getUrl per card. */
export async function nodesToOut(ctx: Ctx, rows: NodeRow[]) {
  const urls = await resolveBlobUrls(
    ctx, rows.flatMap((r) => [r.imageBlobKey, r.thumbBlobKey, parseData(r.data).genVideoKey]),
  );
  return Promise.all(rows.map((r) => nodeToOut(ctx, r, urls)));
}

/** CAS node write + board rev bump in ONE batch (fix 267):
 *  casUpdateNode (board-guard) followed by a standalone touch
 *  left a window where the card write had committed but rev had
 *  not moved, so a stale device's undo/restore could still match
 *  its expectedRev and erase the edit. The touch is conditional
 *  on the node carrying the new updatedAt, so a lost CAS race
 *  (zero rows, throws like casUpdateNode) does not bump rev. */
export async function casUpdateNodeAndTouchBoard(
  ctx: Ctx,
  node: { id: number; boardId: number; updatedAt: Date },
  set: Partial<typeof schema.nodes.$inferInsert>,
): Promise<Date> {
  const db = ctx.db<typeof schema>();
  const now = nextUpdatedAt(node.updatedAt);
  const [updated] = await db.batch([
    db.update(schema.nodes)
      .set({ ...set, updatedAt: now })
      .where(and(
        eq(schema.nodes.id, node.id),
        eq(schema.nodes.updatedAt, node.updatedAt),
      ))
      .returning({ id: schema.nodes.id }),
    db.update(schema.boards)
      .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
      .where(and(
        eq(schema.boards.id, node.boardId),
        sql`EXISTS (SELECT 1 FROM nodes WHERE id = ${node.id} AND updated_at = ${now.getTime()})`,
      )),
  ]);
  if (!updated || updated.length === 0) {
    throw new Error(
      "这张卡刚在其他设备修改或已被删除，为避免覆盖已暂停保存。刷新画布看最新版再操作。",
    );
  }
  return now;
}

export const okResponse = z.object({ ok: z.literal(true) });

export { MAX_BOARD_NODES, MAX_BOARD_EDGES, isBlobReferenced, deleteBlobIfUnreferenced, discardBlob, sweepBlobTombstones, BLOB_TOMBSTONE_GRACE_MS, resolveBlobUrls, nextBoardId, nextNodeId, nextEdgeId, nextGenerationId } from "./shared-blobs";

export const edgeOut = z.object({
  id: z.number(),
  fromId: z.number(),
  toId: z.number(),
  label: z.string(),
});

export const snapshotOut = z.object({
  id: z.number(),
  boardId: z.number(),
  name: z.string(),
  kind: z.enum(["auto", "manual", "before-restore"]),
  nodeCount: z.number(),
  edgeCount: z.number(),
  createdAt: z.string(),
});

/** Same FNV-1a stable hash as client stableDataHash (lib/core.ts), so
 *  snapshot previews diff against the live board by content. */
export function stableDataHash(data: Record<string, string>): string {
  const keys = Object.keys(data).sort();
  let hash = 0x811c9dc5;
  const mix = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const k of keys) { mix(k); mix("\u0000"); mix(data[k] ?? ""); mix("\u0001"); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export type SnapshotRow = typeof schema.snapshots.$inferSelect;

export type SnapshotMeta = Pick<
  SnapshotRow, "id" | "boardId" | "detachedBoardId" | "name" | "kind" | "nodeCount" | "edgeCount" | "createdAt"
>;
export const snapshotMetaCols = {
  id: schema.snapshots.id, boardId: schema.snapshots.boardId,
  detachedBoardId: schema.snapshots.detachedBoardId,
  name: schema.snapshots.name, kind: schema.snapshots.kind,
  nodeCount: schema.snapshots.nodeCount, edgeCount: schema.snapshots.edgeCount,
  createdAt: schema.snapshots.createdAt,
  payloadHash: schema.snapshots.payloadHash, payloadBytes: schema.snapshots.payloadBytes,
};
export function snapshotToOut(row: SnapshotMeta): z.infer<typeof snapshotOut> {
  return {
    id: row.id,
    // Detached rows (board in trash, v1.6.32) still report the
    // board they belong to so the client contract stays numeric.
    boardId: row.boardId ?? row.detachedBoardId ?? 0,
    name: row.name,
    kind: row.kind,
    nodeCount: row.nodeCount,
    edgeCount: row.edgeCount,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Dedupe key stored in snapshots.payload_hash (review 141):
 *  two independent FNV-1a lanes (forward + reverse, different
 *  seeds) + length — a single 32-bit hash collision used to
 *  silently skip saving a version. Dedupe ALSO compares
 *  payloadBytes, and pre-0010 rows still compare full payload. */
export function snapshotPayloadHash(payloadJson: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < payloadJson.length; i++) {
    a ^= payloadJson.charCodeAt(i);
    a = Math.imul(a, 0x01000193);
    b ^= payloadJson.charCodeAt(payloadJson.length - 1 - i) + i;
    b = Math.imul(b, 0x85ebca6b);
    b ^= b >>> 13;
  }
  return `${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}-${payloadJson.length}`;
}
/** Per-board snapshot retention: count caps per kind plus a total
 *  payload byte budget. Manual/before-restore used to grow forever. */
export const SNAPSHOT_RETENTION = { auto: 30, manual: 50, "before-restore": 20 } as const;
export const SNAPSHOT_MAX_TOTAL_BYTES = 64 * 1024 * 1024;
/** Whole-database snapshot budget (item 63): per-board caps alone
 *  let many boards each hold 64MB. Oldest auto snapshots across
 *  boards prune first; manual/before-restore are never touched. */
export const SNAPSHOT_GLOBAL_MAX_BYTES = 192 * 1024 * 1024;
const utf8Encoder = new TextEncoder();
export function utf8Bytes(text: string): number {
  return utf8Encoder.encode(text).length;
}

export async function createSnapshotInternal(
  ctx: Ctx,
  boardId: number,
  name: string,
  kind: "auto" | "manual" | "before-restore",
  minIntervalMinutes: number,
): Promise<{ snapshot: z.infer<typeof snapshotOut>; created: boolean; pruned: number }> {
  await assertBoardExists(ctx, boardId);
  const db = ctx.db<typeof schema>();
  const payload = await captureBoardPayload(ctx, boardId);
  const payloadJson = JSON.stringify(payload);
  const payloadHash = snapshotPayloadHash(payloadJson);
  // Real UTF-8 bytes (item 63): payloadJson.length counts UTF-16
  // code units, so Chinese-heavy boards blew the 64MB budget
  // while the meter read far under it.
  const payloadBytes = utf8Bytes(payloadJson);
  // Single-snapshot cap for EVERY kind (review 141): auto and
  // before-restore used to write payloads far past the budget.
  if (payloadBytes > SNAPSHOT_MAX_TOTAL_BYTES) {
    throw new Error(
      "这个项目的数据太大了，单个版本快照超过 64MB 上限。先拆分项目或删掉一些大字段卡再保存版本。",
    );
  }
  const meta = () => db.select(snapshotMetaCols).from(schema.snapshots)
    .where(eq(schema.snapshots.boardId, boardId))
    .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id));
  const [latest] = await meta().limit(1);
  if (latest) {
    // Pre-0010 rows have no hash: compare that one payload, backfill.
    let same = latest.payloadHash === payloadHash && latest.payloadBytes === payloadBytes;
    if (!latest.payloadHash) {
      const [full] = await db.select({ payload: schema.snapshots.payload })
        .from(schema.snapshots).where(eq(schema.snapshots.id, latest.id)).limit(1);
      same = full?.payload === payloadJson;
      if (full) await db.update(schema.snapshots)
        .set({ payloadHash: snapshotPayloadHash(full.payload), payloadBytes: utf8Bytes(full.payload) })
        .where(eq(schema.snapshots.id, latest.id));
    }
    if (same) return { snapshot: snapshotToOut(latest), created: false, pruned: 0 };
  }
  if (kind === "auto" && minIntervalMinutes > 0) {
    const [latestAuto] = await db.select(snapshotMetaCols).from(schema.snapshots)
      .where(and(eq(schema.snapshots.boardId, boardId), eq(schema.snapshots.kind, "auto")))
      .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id)).limit(1);
    if (latestAuto && Date.now() - latestAuto.createdAt.getTime() < minIntervalMinutes * 60_000) {
      return { snapshot: snapshotToOut(latestAuto), created: false, pruned: 0 };
    }
  }
  const [row] = await db.insert(schema.snapshots).values({
    boardId, name, kind, payload: payloadJson, payloadHash,
    payloadBytes,
    nodeCount: payload.nodes.length, edgeCount: payload.edges.length,
  }).returning(snapshotMetaCols);
  if (!row) throw new Error("保存版本失败，请再试一次。");
  // Retention prune on metadata only: per-kind count caps, then the
  // board byte budget (oldest first; newest of each kind and the
  // just-created row are never pruned).
  const all = await meta();
  const keep = new Set<number>([row.id]);
  const seen = { auto: 0, manual: 0, "before-restore": 0 };
  for (const r of all) if (++seen[r.kind] <= SNAPSHOT_RETENTION[r.kind]) keep.add(r.id);
  let totalBytes = all.filter((r) => keep.has(r.id))
    .reduce((sum, r) => sum + r.payloadBytes, 0);
  const newestOfKind = new Set<number>();
  const kindsSeen = new Set<string>();
  for (const r of all) if (!kindsSeen.has(r.kind)) { kindsSeen.add(r.kind); newestOfKind.add(r.id); }
  for (const r of [...all].reverse()) {
    if (totalBytes <= SNAPSHOT_MAX_TOTAL_BYTES) break;
    if (!keep.has(r.id) || r.id === row.id || newestOfKind.has(r.id)) continue;
    keep.delete(r.id); totalBytes -= r.payloadBytes;
  }
  const stale = all.filter((r) => !keep.has(r.id)).map((r) => r.id);
  if (stale.length > 0) {
    // Review #431: collect payload blob keys BEFORE deleting the
    // snapshot rows; reclaim only keys no live row references.
    const stalePayloads = await db
      .select({ payload: schema.snapshots.payload })
      .from(schema.snapshots)
      .where(inArray(schema.snapshots.id, stale));
    await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, stale));
    await reclaimBlobs(
      ctx,
      stalePayloads.flatMap((r) => extractBlobKeysTolerant(r.payload)),
      "createSnapshotInternal",
    );
    await recordOps(ctx, "slow", "snapshot", "snapshot-budget", boardId, `pruned=${stale.length}`);
    await logActivity(ctx, boardId, "清理旧版本",
      `按保留上限（自动 ${SNAPSHOT_RETENTION.auto} / 手动 ${SNAPSHOT_RETENTION.manual} / 恢复前 ${SNAPSHOT_RETENTION["before-restore"]}，总计 ≤64MB）清理了 ${stale.length} 个旧版本快照`);
  }
  // Global budget: sum payload_bytes across boards (metadata
  // only); prune oldest auto snapshots until under it.
  let prunedTotal = stale.length;
  const [sumRow] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.snapshots.payloadBytes}), 0)`.as("total") })
    .from(schema.snapshots);
  let globalBytes = sumRow?.total ?? 0;
  if (globalBytes > SNAPSHOT_GLOBAL_MAX_BYTES) {
    const autos = await db
      .select({ id: schema.snapshots.id, payloadBytes: schema.snapshots.payloadBytes })
      .from(schema.snapshots)
      .where(eq(schema.snapshots.kind, "auto"))
      .orderBy(asc(schema.snapshots.createdAt), asc(schema.snapshots.id));
    const drop: number[] = [];
    for (const a of autos) {
      if (globalBytes <= SNAPSHOT_GLOBAL_MAX_BYTES) break;
      if (a.id === row.id) continue;
      drop.push(a.id);
      globalBytes -= a.payloadBytes;
    }
    if (drop.length > 0) {
      const dropPayloads = await db
        .select({ payload: schema.snapshots.payload })
        .from(schema.snapshots)
        .where(inArray(schema.snapshots.id, drop));
      await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, drop));
      await reclaimBlobs(
        ctx,
        dropPayloads.flatMap((r) => extractBlobKeysTolerant(r.payload)),
        "createSnapshotInternal",
      );
      prunedTotal += drop.length;
    }
  }
  return { snapshot: snapshotToOut(row), created: true, pruned: prunedTotal };
}


/**
 * Move cards into the recycle bin before they are deleted, with the
 * edges touching them, so a restore brings back pictures and links.
 * Blobs are kept; only a purge deletes unreferenced ones.
 */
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
  const deletedRows = Array.isArray(results) ? results[0] : null;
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
export { KIND_LABELS, boardNameOf, logActivity, logActivityStatement, recordOps, recordOpsCapped } from "./shared-ops";
export { enforceRateLimit } from "./shared-rate";

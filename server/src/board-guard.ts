// Board capacity / CAS / retention guards (v1.6.34, code-review
// round 2 items 40/42/43/62): the checks every write path must
// share, split out of shared.ts by responsibility (item 76).
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";
import {
  MAX_BOARD_EDGES, MAX_BOARD_NODES, deleteBlobIfUnreferenced,
  isBlobReferenced, sweepBlobTombstones,
} from "./shared-blobs";
import { nextUpdatedAt, parseData } from "./core";
import { extractBlobKeysTolerant } from "./payload-repair";
import { logActivity, recordOps } from "./shared-ops";
import type { BatchItem } from "drizzle-orm/batch";

/** Refuse a write that would push a board past the whole-board
 *  payload caps (5000 cards / 10000 edges). Every card/edge
 *  creating path calls this — template/library/subject/aux/edge
 *  paths used to skip it, after which snapshot/trash restore
 *  declared the board corrupt or silently truncated edges. */
export async function assertBoardCapacity(
  ctx: Ctx,
  boardId: number,
  addNodes: number,
  addEdges = 0,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  if (addNodes > 0) {
    const [row] = await db
      .select({ n: count() })
      .from(schema.nodes)
      .where(eq(schema.nodes.boardId, boardId));
    if ((row?.n ?? 0) + addNodes > MAX_BOARD_NODES) {
      throw new Error(
        `这个项目已达 ${MAX_BOARD_NODES} 张卡上限，先删掉一些或拆到新项目再添加。`,
      );
    }
  }
  if (addEdges > 0) {
    const [row] = await db
      .select({ n: count() })
      .from(schema.edges)
      .where(eq(schema.edges.boardId, boardId));
    if ((row?.n ?? 0) + addEdges > MAX_BOARD_EDGES) {
      throw new Error(
        `这个项目已达 ${MAX_BOARD_EDGES} 条连线上限，先删掉一些连线再添加。`,
      );
    }
  }
}

/** Compare-and-swap node write (item 42): the update only lands
 *  if the row still carries the updatedAt the caller read, and
 *  the new updatedAt is strictly increasing — media uploads used
 *  to write with WHERE id only and a plain new Date(), breaking
 *  the optimistic-lock invariant updateNode relies on and
 *  silently overwriting concurrent field edits. Zero rows back
 *  (card edited or deleted meanwhile) throws so the caller can
 *  clean up any blob it just stored. */
export async function casUpdateNode(
  ctx: Ctx,
  node: { id: number; updatedAt: Date },
  set: Partial<typeof schema.nodes.$inferInsert>,
): Promise<Date> {
  const now = nextUpdatedAt(node.updatedAt);
  const updated = await ctx
    .db<typeof schema>()
    .update(schema.nodes)
    .set({ ...set, updatedAt: now })
    .where(
      and(
        eq(schema.nodes.id, node.id),
        eq(schema.nodes.updatedAt, node.updatedAt),
      ),
    )
    .returning({ id: schema.nodes.id });
  if (updated.length === 0) {
    throw new Error(
      "这张卡刚在其他设备修改或已被删除，为避免覆盖已暂停保存。刷新画布看最新版再操作。",
    );
  }
  return now;
}

/** Rev-bump statement (review 132): every canvas-content write
 *  lands this in the SAME batch as the mutation, so a stale
 *  device's expectedRev can never still match after any edit.
 *  touchBoard (shared.ts) is the standalone form. */
export function touchBoardStatement(ctx: Ctx, boardId: number) {
  return ctx.db<typeof schema>().update(schema.boards)
    .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
    .where(eq(schema.boards.id, boardId));
}
export function touchBoardsStatement(ctx: Ctx, boardIds: number[]) {
  return ctx.db<typeof schema>().update(schema.boards)
    .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
    .where(inArray(schema.boards.id, [...new Set(boardIds)]));
}

/** Batch guard statement (items 40/41): an INSERT..SELECT that
 *  only produces a row when the board rev no longer matches the
 *  expected one — and that row collides with the board's own
 *  primary key, aborting the whole batch. Placed first, it makes
 *  whole-board replace atomic w.r.t. the rev check: either the
 *  rev still matches and the replace lands, or nothing does.
 *  (The sequential test stub also stops at the throw.) */
export function boardRevGuardStatement(
  ctx: Ctx,
  boardId: number,
  expectedRev: number,
) {
  const db = ctx.db<typeof schema>();
  return db
    .insert(schema.boards)
    .select(
      // Insert-select needs every column, in table order.
      db
        .select({
          id: schema.boards.id, name: schema.boards.name,
          rev: schema.boards.rev, createdAt: schema.boards.createdAt,
          updatedAt: schema.boards.updatedAt,
        })
        .from(schema.boards)
        .where(
          and(eq(schema.boards.id, boardId), ne(schema.boards.rev, expectedRev)),
        ),
    );
}

/** Fix 275: atomic capacity guard for a write batch. Same
 *  INSERT..SELECT PK-collision pattern as boardRevGuardStatement:
 *  the guard row is produced only when the board is ALREADY at
 *  (cap - add + 1), aborting the whole batch — so the count
 *  check and the inserts commit or roll back together and two
 *  concurrent creates at 4999 cards cannot both slip past 5000.
 *  assertBoardCapacity stays as the friendly pre-check; this is
 *  the race-proof backstop inside the batch. A board created in
 *  the same batch does not exist yet at guard time, produces no
 *  guard row, and is bounded by its payload schema instead. */
export function boardCapacityGuardStatement(
  ctx: Ctx,
  boardId: number,
  addNodes: number,
  addEdges = 0,
  requireBoard = true,
) {
  const db = ctx.db<typeof schema>();
  const over: ReturnType<typeof sql>[] = [];
  if (addNodes > 0) {
    over.push(sql`(SELECT COUNT(*) FROM nodes WHERE board_id = ${boardId}) + ${addNodes} > ${MAX_BOARD_NODES}`);
  }
  if (addEdges > 0) {
    over.push(sql`(SELECT COUNT(*) FROM edges WHERE board_id = ${boardId}) + ${addEdges} > ${MAX_BOARD_EDGES}`);
  }
  // Review11 (FK): the guard also aborts when the board no
  // longer exists, so a concurrent board delete between the
  // friendly pre-check and this batch cannot leave orphan
  // cards/edges when the runtime leaves foreign_keys OFF.
  // Two identical guard rows PK-collide with each other, which
  // aborts even when the boards table is empty (the old
  // select-from-boards form produced no row then). Callers
  // creating the board in the same batch pass requireBoard
  // false — their payload schema bounds the counts instead.
  const cond = sql`(${requireBoard
    ? sql`NOT EXISTS (SELECT 1 FROM boards WHERE id = ${boardId})`
    : sql`0`}${over.length ? sql` OR (${sql.join(over, sql` OR `)})` : sql``})`;
  const row = () => db.select({
    id: sql<number>`${boardId}`.as("id"),
    name: sql<string>`''`.as("name"),
    rev: sql<number>`0`.as("rev"),
    createdAt: sql<number>`0`.as("created_at"),
    updatedAt: sql<number>`0`.as("updated_at"),
  }).from(sql`(SELECT 1 AS one)` as never).where(cond);
  return db.insert(schema.boards).select(unionAll(row(), row() as never));
}

/** Run statements as one batch behind the capacity guard;
 *  a guard abort is translated back into the friendly cap
 *  message (the raw error is a PK constraint violation). */
export async function batchWithBoardCapacity(
  ctx: Ctx,
  boardId: number,
  addNodes: number,
  addEdges: number,
  statements: BatchItem<"sqlite">[],
  opts: { requireBoard?: boolean } = {},
): Promise<unknown[]> {
  const db = ctx.db<typeof schema>();
  const guard = boardCapacityGuardStatement(
    ctx, boardId, addNodes, addEdges,
    opts.requireBoard ?? true) as BatchItem<"sqlite">;
  try {
    const results = await db.batch([guard, ...statements]);
    return Array.isArray(results) ? results.slice(1) : [];
  } catch (err) {
    // Friendly translation: cap message when really full,
    // board-gone message when the FK guard aborted; otherwise
    // the original failure is the real one.
    await assertBoardCapacity(ctx, boardId, addNodes, addEdges);
    if (opts.requireBoard ?? true) {
      const [board] = await db.select({ id: schema.boards.id })
        .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
      if (!board) {
        throw new Error("这个项目不存在了，可能已在其他设备删除。刷新看最新版。");
      }
    }
    throw err;
  }
}

/** Project / bookmark ceilings (fix 275). Boards: 500 aligns
 *  with getWorkspace's max page size and is far above real use;
 *  only NEW boards are refused, existing ones stay fully
 *  usable. Bookmarks: 200 per board aligns with listBookmarks'
 *  default page the UI actually loads. */
export const MAX_BOARDS = 500;
export const MAX_BOOKMARKS_PER_BOARD = 200;

/** Guard row produced only when the board count is at the cap
 *  (selects any existing board, PK-collides, aborts the batch).
 *  At cap >= 1 an existing row always exists to collide with. */
export function boardCountGuardStatement(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  return db.insert(schema.boards).select(
    db.select({
      id: schema.boards.id, name: schema.boards.name,
      rev: schema.boards.rev, createdAt: schema.boards.createdAt,
      updatedAt: schema.boards.updatedAt,
    }).from(schema.boards)
      .where(sql`(SELECT COUNT(*) FROM boards) >= ${MAX_BOARDS}`)
      .limit(1),
  );
}

export async function assertBoardCountCapacity(ctx: Ctx): Promise<void> {
  const [row] = await ctx.db<typeof schema>()
    .select({ n: count() }).from(schema.boards);
  if ((row?.n ?? 0) >= MAX_BOARDS) {
    throw new Error(
      `项目已达 ${MAX_BOARDS} 个上限，先删掉一些不用的项目再新建（已有项目不受影响）。`,
    );
  }
}

/** Batch behind the board-count guard, friendly error on abort. */
export async function batchWithBoardCountCap(
  ctx: Ctx,
  statements: BatchItem<"sqlite">[],
): Promise<unknown[]> {
  const db = ctx.db<typeof schema>();
  const guard = boardCountGuardStatement(ctx) as BatchItem<"sqlite">;
  try {
    const results = await db.batch([guard, ...statements]);
    return Array.isArray(results) ? results.slice(1) : [];
  } catch (err) {
    await assertBoardCountCapacity(ctx);
    throw err;
  }
}

/** Template-count guard: same pattern against card_templates,
 *  so saveTemplate/saveSubjectAsset cannot race past 1000. */
export function templateCountGuardStatement(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  return db.insert(schema.cardTemplates).select(
    db.select({
      id: schema.cardTemplates.id, name: schema.cardTemplates.name,
      kind: schema.cardTemplates.kind, title: schema.cardTemplates.title,
      w: schema.cardTemplates.w, h: schema.cardTemplates.h,
      color: schema.cardTemplates.color, data: schema.cardTemplates.data,
      imageBlobKey: schema.cardTemplates.imageBlobKey,
      thumbBlobKey: schema.cardTemplates.thumbBlobKey,
      createdAt: schema.cardTemplates.createdAt,
      updatedAt: schema.cardTemplates.updatedAt,
    }).from(schema.cardTemplates)
      .where(sql`(SELECT COUNT(*) FROM card_templates) >= ${RETENTION_CAPS.cardTemplates}`)
      .limit(1),
  );
}

/** Retention caps (item 62): trash / generations / templates
 *  used to grow forever. Prune oldest beyond the cap on write,
 *  mirroring the snapshot retention shape. Fix 266: pruning a
 *  trash entry runs the same cleanup as purge (detached
 *  snapshot/generation/bookmark rows + reference-checked blob
 *  deletion) and pruning generations/templates reclaims their
 *  blobs — the old row-only delete orphaned detached rows and
 *  payload blobs forever. */
export const RETENTION_CAPS = {
  trashItems: 200,
  generations: 500,
  cardTemplates: 1000,
} as const;

export interface PruneResult { count: number; titles: string[] }

/** Prune oldest beyond the cap and SAY SO (review 139): the
 *  deleted entries are returned and written to the activity log
 *  — retention used to silently eat the oldest trash/history. */
/** Blob keys a template/subject-bundle row references: its own
 *  image/thumb plus aux-image keys inside data.auxImages. */
export function templateBlobKeys(row: {
  imageBlobKey: string | null;
  thumbBlobKey: string | null;
  data: string;
}): string[] {
  const keys = [row.imageBlobKey, row.thumbBlobKey].filter(
    (k): k is string => !!k,
  );
  try {
    const aux: unknown = JSON.parse(parseData(row.data).auxImages ?? "[]");
    if (Array.isArray(aux)) {
      for (const a of aux as Record<string, unknown>[]) {
        for (const k of [a?.imageBlobKey, a?.thumbBlobKey]) {
          if (typeof k === "string" && k) keys.push(k);
        }
      }
    }
  } catch { /* auxImages is best-effort JSON */ }
  return keys;
}

/** Reference-checked blob cleanup shared by prune/purge/delete
 *  paths: every key goes through deleteBlobIfUnreferenced AFTER
 *  its row is gone, so a blob still used by a live card,
 *  template, snapshot or trash payload is never deleted. One
 *  failed key must not strand the rest; failures land in ops. */
export async function reclaimBlobs(
  ctx: Ctx,
  keys: Iterable<string | null | undefined>,
  action: string,
): Promise<void> {
  const failed: string[] = [];
  for (const key of new Set([...keys].filter((k): k is string => !!k))) {
    try {
      await deleteBlobIfUnreferenced(ctx, key);
    } catch {
      failed.push(key);
    }
  }
  if (failed.length > 0) {
    await recordOps(ctx, "error", "", action, null,
      `${action} 后 ${failed.length} 个图片待清理：${failed.slice(0, 8).join("、")}`);
  }
}

/** Detached rows of a deleted board + every blob key they and
 *  the trash payload reference, collected BEFORE deletion
 *  (snapshot payloads / generation rows are themselves blob
 *  references, so their keys must be gathered first or they
 *  orphan — purge used to miss exactly those). */
export async function detachedCleanup(
  ctx: Ctx,
  detachedBoardId: number,
): Promise<{ statements: BatchItem<"sqlite">[]; blobKeys: string[] }> {
  const db = ctx.db<typeof schema>();
  const [snaps, gens] = await Promise.all([
    db.select({ payload: schema.snapshots.payload })
      .from(schema.snapshots)
      .where(eq(schema.snapshots.detachedBoardId, detachedBoardId)),
    db.select({ imageBlobKey: schema.generations.imageBlobKey })
      .from(schema.generations)
      .where(eq(schema.generations.detachedBoardId, detachedBoardId)),
  ]);
  const blobKeys = [
    ...snaps.flatMap((s) => extractBlobKeysTolerant(s.payload)),
    ...gens.map((g) => g.imageBlobKey),
  ];
  return {
    blobKeys,
    statements: [
      db.delete(schema.snapshots)
        .where(eq(schema.snapshots.detachedBoardId, detachedBoardId)),
      db.delete(schema.generations)
        .where(eq(schema.generations.detachedBoardId, detachedBoardId)),
      db.delete(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.detachedBoardId, detachedBoardId)),
    ] as BatchItem<"sqlite">[],
  };
}

export async function pruneRetention(
  ctx: Ctx,
  table: keyof typeof RETENTION_CAPS,
): Promise<PruneResult> {
  const db = ctx.db<typeof schema>();
  const cap = RETENTION_CAPS[table];
  const target = schema[table];
  const [row] = await db.select({ n: count() }).from(target);
  const excess = (row?.n ?? 0) - cap;
  if (excess > 0) {
    const stale = await db.select().from(target)
      .orderBy(asc(target.createdAt), asc(target.id))
      .limit(excess);
    if (stale.length > 0) {
      const blobKeys: string[] = [];
      const statements: BatchItem<"sqlite">[] = [];
      if (table === "trashItems") {
        for (const item of stale as (typeof schema.trashItems.$inferSelect)[]) {
          blobKeys.push(...extractBlobKeysTolerant(item.payload));
          // Whole-board entry whose board is really gone: its
          // detached snapshots/generations/bookmarks die with it,
          // exactly as in purgeTrashInternal (fix 266).
          if (item.kind === "board" && item.boardId != null) {
            const [board] = await db.select({ id: schema.boards.id })
              .from(schema.boards)
              .where(eq(schema.boards.id, item.boardId)).limit(1);
            if (!board) {
              const detached = await detachedCleanup(ctx, item.boardId);
              statements.push(...detached.statements);
              blobKeys.push(...detached.blobKeys);
            }
          }
        }
      } else if (table === "generations") {
        for (const gen of stale as (typeof schema.generations.$inferSelect)[]) {
          blobKeys.push(gen.imageBlobKey);
        }
      } else {
        for (const tpl of stale as (typeof schema.cardTemplates.$inferSelect)[]) {
          blobKeys.push(...templateBlobKeys(tpl));
        }
      }
      statements.push(
        db.delete(target)
          .where(inArray(target.id, stale.map((r) => r.id)))
          .returning({ id: target.id }) as BatchItem<"sqlite">,
      );
      const [first, ...rest] = statements;
      const results = first ? await db.batch([first, ...rest]) : [];
      const gone = (Array.isArray(results)
        ? results[results.length - 1] : []) as { id: number }[];
      const goneIds = new Set(
        (Array.isArray(gone) ? gone : []).map((r) => r.id));
      const titles = stale.filter((r) => goneIds.has(r.id))
        .map((r) => String(
          (r as { title?: string; name?: string; instruction?: string })
            .title
          ?? (r as { name?: string }).name
          ?? (r as { instruction?: string }).instruction
          ?? "").slice(0, 40)).filter(Boolean);
      if (goneIds.size > 0) {
        await reclaimBlobs(ctx, blobKeys, "pruneRetention");
        const what = table === "trashItems" ? "回收站" : table === "generations" ? "生成历史" : "模板/主体资产包";
        await logActivity(ctx, null, "保留上限清理",
          `${what}超过 ${cap} 条上限，清理了最旧的 ${goneIds.size} 条${titles.length ? `（${titles.slice(0, 3).join("、")}等）` : ""}`);
      }
      await maybeSweepOrphanBlobs(ctx);
      return { count: goneIds.size, titles };
    }
  }
  await maybeSweepOrphanBlobs(ctx);
  return { count: 0, titles: [] };
}

/** Orphan-blob reconciliation sweep (fix 266): blobs no row
 *  references any more (leaks from before the prune/purge
 *  cleanup, failed deletes) are reclaimed at low frequency.
 *  Safety rails: only blobs older than 30 days (a client-held
 *  undo payload or an in-flight upload can still reference a
 *  young key), at most 200 reference checks / 50 deletes per
 *  sweep, every candidate re-checked with isBlobReferenced
 *  immediately before deletion, outcome recorded in ops.
 *  Throttled in-memory to once per 6h per isolate and skipped
 *  when the runtime/mock has no blobs.list. */
let lastOrphanSweepMs = 0;
export async function sweepOrphanBlobs(
  ctx: Ctx,
  opts: { minAgeMs?: number; maxChecks?: number; maxDeletes?: number } = {},
): Promise<{ checked: number; deleted: number }> {
  const list = (ctx.blobs as { list?: unknown }).list;
  if (typeof list !== "function") return { checked: 0, deleted: 0 };
  const minAgeMs = opts.minAgeMs ?? 30 * 24 * 3600_000;
  const maxChecks = opts.maxChecks ?? 200;
  const maxDeletes = opts.maxDeletes ?? 50;
  const now = Date.now();
  const all: { key: string; createdAtMs?: number }[] =
    await ctx.blobs.list().catch(() => []);
  // Fail-closed (review #384): unknown age is never old age —
  // a missing timestamp must not delete in-flight uploads.
  const candidates = all
    .filter((b) => Number.isFinite(b.createdAtMs) &&
      now - (b.createdAtMs as number) >= minAgeMs)
    .sort((a, b) => (a.createdAtMs as number) - (b.createdAtMs as number));
  let checked = 0;
  let deleted = 0;
  for (const blob of candidates) {
    if (checked >= maxChecks || deleted >= maxDeletes) break;
    checked++;
    if (await isBlobReferenced(ctx, blob.key)) continue;
    await ctx.blobs.delete(blob.key).catch(() => undefined);
    deleted++;
  }
  if (deleted > 0) {
    await recordOps(ctx, "error", "", "orphanBlobSweep", null,
      `孤儿图片清扫：检查 ${checked} 个，回收 ${deleted} 个无引用图片`);
  }
  return { checked, deleted };
}

async function maybeSweepOrphanBlobs(ctx: Ctx): Promise<void> {
  const now = Date.now();
  if (now - lastOrphanSweepMs < 6 * 3600_000) return;
  lastOrphanSweepMs = now;
  await sweepBlobTombstones(ctx).catch(() => undefined);
  await sweepOrphanBlobs(ctx).catch(() => undefined);
}

/** Batch behind the template-count guard, friendly error. */
export async function batchWithTemplateCap(
  ctx: Ctx,
  statements: BatchItem<"sqlite">[],
): Promise<unknown[]> {
  const db = ctx.db<typeof schema>();
  const guard = templateCountGuardStatement(ctx) as BatchItem<"sqlite">;
  try {
    const results = await db.batch([guard, ...statements]);
    return Array.isArray(results) ? results.slice(1) : [];
  } catch (err) {
    await assertTemplateCapacity(ctx);
    throw err;
  }
}

/** Templates + subject bundles are user assets sharing one table
 *  (review 139): at the cap, refuse the new save and ask for a
 *  manual cleanup instead of silently deleting the oldest. */
export async function assertTemplateCapacity(ctx: Ctx): Promise<void> {
  const [row] = await ctx.db<typeof schema>()
    .select({ n: count() }).from(schema.cardTemplates);
  if ((row?.n ?? 0) >= RETENTION_CAPS.cardTemplates) {
    throw new Error(
      `模板/主体资产包已达 ${RETENTION_CAPS.cardTemplates} 条上限，先在模板库里删掉一些不用的，再保存新的（不会自动删你的旧模板）。`,
    );
  }
}

/** Newest-first page helper shared by list actions that gained
 *  limit/offset+total (item 62). */
export async function countRows(
  ctx: Ctx,
  table: typeof schema.boards | typeof schema.nodes,
): Promise<number> {
  const [row] = await ctx.db<typeof schema>().select({ n: count() }).from(table);
  return row?.n ?? 0;
}


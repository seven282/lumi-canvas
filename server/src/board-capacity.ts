// Board capacity guards (split from board-guard.ts, #546):
// card/edge/board/template ceilings every write path shares.
import type { Ctx } from "@hatch/space-sdk";
import { count, eq, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";
import { MAX_BOARD_EDGES, MAX_BOARD_NODES } from "./shared-blobs";
import { RETENTION_CAPS } from "./board-retention";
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


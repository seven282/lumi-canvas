// Board capacity / CAS / retention guards (v1.6.34, code-review
// round 2 items 40/42/43/62): the checks every write path must
// share, split out of shared.ts by responsibility (item 76).
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import * as schema from "./schema";
import { MAX_BOARD_EDGES, MAX_BOARD_NODES } from "./shared-blobs";
import { nextUpdatedAt } from "./core";
import { logActivity } from "./shared-ops";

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

/** Retention caps (item 62): trash / generations / templates
 *  used to grow forever. Prune oldest beyond the cap on write,
 *  mirroring the snapshot retention shape. Generations prune
 *  keeps blobs (history rows only; blob GC stays with purge). */
export const RETENTION_CAPS = {
  trashItems: 200,
  generations: 500,
  cardTemplates: 1000,
} as const;

export interface PruneResult { count: number; titles: string[] }

/** Prune oldest beyond the cap and SAY SO (review 139): the
 *  deleted entries are returned and written to the activity log
 *  — retention used to silently eat the oldest trash/history. */
export async function pruneRetention(
  ctx: Ctx,
  table: keyof typeof RETENTION_CAPS,
): Promise<PruneResult> {
  const db = ctx.db<typeof schema>();
  const cap = RETENTION_CAPS[table];
  const target = schema[table];
  const [row] = await db.select({ n: count() }).from(target);
  const excess = (row?.n ?? 0) - cap;
  if (excess <= 0) return { count: 0, titles: [] };
  // Label column differs per table (trash title / template name /
  // generation instruction); read it for the log line.
  const labelCol = (target as unknown as Record<string, unknown>).title
    ?? (target as unknown as Record<string, unknown>).name
    ?? (target as unknown as Record<string, unknown>).instruction
    ?? target.id;
  const stale = await db
    .select({ id: target.id, label: labelCol as typeof target.id })
    .from(target)
    .orderBy(asc(target.createdAt), asc(target.id))
    .limit(excess);
  if (stale.length === 0) return { count: 0, titles: [] };
  const gone = await db.delete(target)
    .where(inArray(target.id, stale.map((r) => r.id)))
    .returning({ id: target.id });
  const goneIds = new Set(gone.map((r) => r.id));
  const titles = stale.filter((r) => goneIds.has(r.id))
    .map((r) => String(r.label ?? "").slice(0, 40)).filter(Boolean);
  if (gone.length > 0) {
    const what = table === "trashItems" ? "回收站" : table === "generations" ? "生成历史" : "模板/主体资产包";
    await logActivity(ctx, null, "保留上限清理",
      `${what}超过 ${cap} 条上限，清理了最旧的 ${gone.length} 条${titles.length ? `（${titles.slice(0, 3).join("、")}等）` : ""}`);
  }
  return { count: gone.length, titles };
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


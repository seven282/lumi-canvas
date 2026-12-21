// CAS + rev guards (split from board-guard.ts, #546).
import type { Ctx } from "@hatch/space-sdk";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import * as schema from "./schema";
import { nextUpdatedAt } from "./core";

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

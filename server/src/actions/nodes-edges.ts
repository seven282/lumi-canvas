import { defineAction, z } from "@hatch/space-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { defaultEdgeLabel, parseData } from "../core";
import { flowLinkError, isLegalFlowLink } from "../node-flow";
import { assertBoardExists, touchBoardStatement, getNodeRow, okResponse, logActivity, assertBoardCapacity, batchWithBoardCapacity } from "../shared";
import { idSchema } from "../validation";
export const nodeEdgeActions = {
  createEdge: defineAction({
    description: "在两张卡片之间连一条线（例如人物 → 镜头）。",
    request: z.object({
      boardId: idSchema,
      fromId: idSchema,
      toId: idSchema,
      label: z.string().max(60).optional(),
    }),
    // edge rides along so the client patches its board cache
    // locally instead of refetching the whole board (151).
    response: z.object({
      id: z.number(),
      edge: z.object({
        id: z.number(), fromId: z.number(), toId: z.number(),
        label: z.string(),
      }),
      created: z.boolean(),
    }),
    async handler(ctx, args) {
      if (args.fromId === args.toId) throw new Error("不能把卡片连到它自己。");
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, args.boardId));
      const from = await getNodeRow(ctx, args.fromId);
      const to = await getNodeRow(ctx, args.toId);
      if (from.boardId !== args.boardId || to.boardId !== args.boardId) throw new Error("这两张卡不在同一个项目里，不能连线。");
      // Typed flow (v1.7.15) checked before the dup shortcut:
      // reversing an existing legal link is still illegal.
      if (!isLegalFlowLink(from.kind, parseData(from.data), to.kind, parseData(to.data)))
        throw new Error(flowLinkError(from.kind, parseData(from.data), to.kind, parseData(to.data)));
      const dup = existing.find(
        (e) =>
          (e.fromId === args.fromId && e.toId === args.toId) ||
          (e.fromId === args.toId && e.toId === args.fromId),
      );
      if (dup) {
        return {
          id: dup.id, created: false,
          edge: { id: dup.id, fromId: dup.fromId, toId: dup.toId, label: dup.label },
        };
      }
      await assertBoardCapacity(ctx, args.boardId, 0, 1);
      const label =
        args.label?.trim() || defaultEdgeLabel(from.kind, to.kind);
      // Edge insert + rev bump in ONE batch (fix 267), behind
      // the atomic capacity guard (fix 275).
      const [[row]] = await batchWithBoardCapacity(
        ctx, args.boardId, 0, 1, [
        db.insert(schema.edges)
          .values({
            boardId: args.boardId,
            fromId: args.fromId,
            toId: args.toId,
            label,
          })
          .returning() as BatchItem<"sqlite">,
        touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">,
      ]) as [[typeof schema.edges.$inferSelect]];
      if (!row) throw new Error("连线失败，请再试一次。");
      await logActivity(ctx, args.boardId, "连线", `「${from.title || "未命名"}」→「${to.title || "未命名"}」（${label}）`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        id: row.id, created: true,
        edge: { id: row.id, fromId: row.fromId, toId: row.toId, label: row.label },
      };
    },
  }),
  deleteEdge: defineAction({
    description: "删除一条连线。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      // Honest delete (review 138): returning() proves the row
      // actually went; a concurrent delete reports false, writes
      // no log and does not bump rev. Fix 267: the rev bump
      // rides in the same batch, conditional on the edge still
      // existing at batch time (touch first, then delete).
      let deleted = false;
      if (edge) {
        const [, gone] = await db.batch([
          db.update(schema.boards)
            .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
            .where(and(
              eq(schema.boards.id, edge.boardId),
              sql`EXISTS (SELECT 1 FROM edges WHERE id = ${args.id})`,
            )),
          db.delete(schema.edges)
            .where(eq(schema.edges.id, args.id))
            .returning({ id: schema.edges.id }),
        ]);
        deleted = gone.length > 0;
      }
      if (deleted && edge) {
        await logActivity(ctx, edge.boardId, "删除连线", edge.label || "引用关系");
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return { ok: true, deleted };
    },
  }),
  updateEdgeLabel: defineAction({
    description: "修改一条连线的标签文字（说明引用关系）。",
    request: z.object({
      id: idSchema,
      label: z.string().trim().max(60),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      if (!edge) throw new Error("这条连线不存在了，可能已被删除。");
      // Label update + rev bump in ONE batch (fix 267); the
      // touch is conditional on the edge still existing.
      const [, updated] = await db.batch([
        db.update(schema.boards)
          .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
          .where(and(
            eq(schema.boards.id, edge.boardId),
            sql`EXISTS (SELECT 1 FROM edges WHERE id = ${args.id})`,
          )),
        db.update(schema.edges).set({ label: args.label })
          .where(eq(schema.edges.id, args.id))
          .returning({ id: schema.edges.id }),
      ]);
      if (updated.length === 0) {
        throw new Error("这条连线不存在了，可能已被删除。");
      }
      await logActivity(ctx, edge.boardId, "连线标签", `改为「${args.label || "（空）"}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return { ok: true };
    },
  }),
};

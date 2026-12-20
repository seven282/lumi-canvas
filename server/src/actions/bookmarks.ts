// Bookmark actions （书签视角， v1.2.5 split from library.ts):
// saved viewports per board — list / create / rename / delete.
import { defineAction, z } from "@hatch/space-sdk";
import { asc, count, eq } from "drizzle-orm";
import * as schema from "../schema";
import { coordSchema } from "../core";
import { assertBoardExists, logActivity } from "../shared";
import { idSchema, labelSchema } from "../validation";

export const bookmarkActions = {
  listBookmarks: defineAction({
    description: "列出这个项目保存的书签视角（常用区域一键跳回）。",
    request: z.object({
      boardId: idSchema,
      limit: z.number().int().min(1).max(500).default(200),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      total: z.number(),
      bookmarks: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          x: z.number(),
          y: z.number(),
          k: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId))
        .orderBy(asc(schema.viewBookmarks.id))
        .limit(args.limit ?? 200).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() })
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId));
      return {
        total: totalRow?.n ?? rows.length,
        bookmarks: rows.map((r) => ({
          id: r.id,
          name: r.name,
          x: r.x,
          y: r.y,
          k: r.k,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  createBookmark: defineAction({
    description: "把当前画布视角存为书签，之后一键跳回这块区域。",
    request: z.object({
      boardId: idSchema,
      name: z.string().trim().max(40).default(""),
      x: coordSchema,
      y: coordSchema,
      k: z.number().min(0.05).max(4),
    }),
    response: z.object({ id: z.number(), name: z.string() }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.viewBookmarks.id })
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId));
      const name = args.name || `视角 ${existing.length + 1}`;
      const [row] = await db
        .insert(schema.viewBookmarks)
        .values({
          boardId: args.boardId,
          name,
          x: args.x,
          y: args.y,
          k: args.k,
        })
        .returning();
      if (!row) throw new Error("保存视角失败，请再试一次。");
      await logActivity(ctx, args.boardId, "保存书签视角", `「${row.name}」`);
      ctx.invalidateQueries();
      return { id: row.id, name: row.name };
    },
  }),
  renameBookmark: defineAction({
    description: "给已保存的书签视角改名（画布书签命名，v1.2.4）。",
    request: z.object({
      id: idSchema,
      name: labelSchema,
    }),
    response: z.object({ id: z.number(), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [bm] = await db
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.id, args.id))
        .limit(1);
      if (!bm) throw new Error("这个书签已经不在了，请刷新再试。");
      const updated = await db
        .update(schema.viewBookmarks)
        .set({ name: args.name })
        .where(eq(schema.viewBookmarks.id, args.id))
        .returning({ id: schema.viewBookmarks.id });
      if (updated.length === 0) {
        throw new Error("这个书签已经不在了，请刷新再试。");
      }
      await logActivity(ctx, bm.boardId, "书签改名", `「${bm.name}」→「${args.name}」`);
      ctx.invalidateQueries();
      return { id: args.id, name: args.name };
    },
  }),
  deleteBookmark: defineAction({
    description: "删除一个书签视角。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const [bm] = await db.select().from(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id)).limit(1);
      const gone = await db.delete(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.id, args.id))
        .returning({ id: schema.viewBookmarks.id });
      const deleted = gone.length > 0;
      if (deleted && bm) await logActivity(ctx, bm.boardId, "删除书签视角", `「${bm.name}」`);
      ctx.invalidateQueries();
      return { ok: true, deleted };
    },
  }),
};

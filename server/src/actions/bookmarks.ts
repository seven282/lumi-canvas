// Bookmark actions （书签视角， v1.2.5 split from library.ts):
// saved viewports per board — list / create / rename / delete.
import { defineAction, z } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "../schema";
import { coordSchema } from "../core";
import { assertBoardExists, okResponse, logActivity } from "../shared";
import { idSchema, labelSchema } from "../validation";

export const bookmarkActions = {
  listBookmarks: defineAction({
    description: "列出这个项目保存的书签视角（常用区域一键跳回）。",
    request: z.object({ boardId: idSchema }),
    response: z.object({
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
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId))
        .orderBy(asc(schema.viewBookmarks.id));
      return {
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
      await db
        .update(schema.viewBookmarks)
        .set({ name: args.name })
        .where(eq(schema.viewBookmarks.id, args.id));
      await logActivity(ctx, bm.boardId, "书签改名", `「${bm.name}」→「${args.name}」`);
      ctx.invalidateQueries();
      return { id: args.id, name: args.name };
    },
  }),
  deleteBookmark: defineAction({
    description: "删除一个书签视角。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [bm] = await db.select().from(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id)).limit(1);
      await db.delete(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id));
      if (bm) await logActivity(ctx, bm.boardId, "删除书签视角", `「${bm.name}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
};

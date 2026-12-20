// Component engineering (v1.0.0): ops actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, count, desc, eq, gt, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { touchBoard, okResponse, fullNodeSchema, fullEdgeSchema, type BoardPayload, logActivity, recordOps, trashOut, activityOut, purgeTrashInternal, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextBoardId, nextNodeId, nextEdgeId } from "../shared";
import { idSchema, optionalIdSchema, labelSchema } from "../validation";

export const opsActions = {
  listTrash: defineAction({
    description: "列出回收站里的已删除卡片与项目，新到旧，可恢复或彻底删除。",
    request: z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({ items: z.array(trashOut), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.trashItems)
        .orderBy(desc(schema.trashItems.createdAt), desc(schema.trashItems.id))
        .limit(args.limit ?? 100)
        .offset(args.offset ?? 0);
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.trashItems);
      return {
        total: totalRow?.n ?? rows.length,
        items: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          boardName: r.boardName,
          nodeCount: r.nodeCount,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  restoreTrash: defineAction({
    description:
      "从回收站恢复卡片或整个项目：图片与连线一起回来，卡片回到原项目（原项目不在了就新建一个）。",
    request: z.object({ id: idSchema }),
    response: z.object({
      boardId: z.number(),
      nodeCount: z.number(),
      kind: z.enum(["nodes", "board"]),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id))
        .limit(1);
      if (!item) throw new Error("回收站里没有这一项了。");
      let payload: BoardPayload & { name?: string };
      try {
        const parsed: unknown = JSON.parse(item.payload);
        payload = z
          .object({
            name: z.string().max(60).optional(),
            nodes: z.array(fullNodeSchema).max(MAX_BOARD_NODES),
            edges: z.array(fullEdgeSchema).max(MAX_BOARD_EDGES),
          })
          .parse(parsed);
      } catch {
        throw new Error("这一项的数据损坏，无法恢复。");
      }
      // Atomic restore (v1.5.5): board (if recreated) + reattached
      // versions/history/bookmarks + cards + edges + trash removal
      // land as one batch with pre-assigned ids — a failure midway
      // used to leave a half-restored project and a consumed trash
      // entry, or duplicates on retry.
      const statements: BatchItem<"sqlite">[] = [];
      let targetBoardId: number;
      if (item.kind === "board") {
        targetBoardId = await nextBoardId(ctx);
        statements.push(
          db.insert(schema.boards).values({
            id: targetBoardId,
            name: (payload.name || item.title || "恢复的项目").slice(0, 60),
          }),
        );
        if (item.boardId != null) {
          statements.push(
            db
              .update(schema.snapshots)
              .set({ boardId: targetBoardId })
              .where(eq(schema.snapshots.boardId, item.boardId)),
            db
              .update(schema.generations)
              .set({ boardId: targetBoardId })
              .where(eq(schema.generations.boardId, item.boardId)),
            db
              .update(schema.viewBookmarks)
              .set({ boardId: targetBoardId })
              .where(eq(schema.viewBookmarks.boardId, item.boardId)),
          );
        }
      } else {
        const existing =
          item.boardId != null
            ? await db
                .select({ id: schema.boards.id })
                .from(schema.boards)
                .where(eq(schema.boards.id, item.boardId))
                .limit(1)
            : [];
        if (existing[0]) {
          targetBoardId = existing[0].id;
        } else {
          targetBoardId = await nextBoardId(ctx);
          statements.push(
            db.insert(schema.boards).values({
              id: targetBoardId,
              name: `${item.boardName || "回收站"}（恢复）`.slice(0, 60),
            }),
          );
        }
      }
      const siblings = await db
        .select({ id: schema.nodes.id, z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, targetBoardId));
      const existingIds = new Set(siblings.map((n) => n.id));
      let zTop = siblings.reduce((m, n) => Math.max(m, n.z), 0);
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const idMap = new Map<number, number>();
      for (const n of payload.nodes) {
        zTop += 1;
        const id = nodeId++;
        idMap.set(n.id, id);
        statements.push(
          db.insert(schema.nodes).values({
            id,
            boardId: targetBoardId,
            kind: n.kind,
            title: n.title,
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
            z: n.kind === "frame" ? Math.min(n.z, 1) : zTop,
            color: n.color,
            data: JSON.stringify(n.data),
            imageBlobKey: n.imageBlobKey,
            thumbBlobKey: n.thumbBlobKey ?? null,
          }),
        );
      }
      const seen = new Set<string>();
      for (const e of payload.edges) {
        const fromId =
          idMap.get(e.fromId) ??
          (existingIds.has(e.fromId) ? e.fromId : null);
        const toId =
          idMap.get(e.toId) ?? (existingIds.has(e.toId) ? e.toId : null);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        statements.push(
          db.insert(schema.edges).values({
            id: edgeId++,
            boardId: targetBoardId,
            fromId,
            toId,
            label: e.label ?? "",
          }),
        );
      }
      statements.push(
        db.delete(schema.trashItems).where(eq(schema.trashItems.id, item.id)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      await touchBoard(ctx, targetBoardId);
      await logActivity(
        ctx,
        targetBoardId,
        "回收站恢复",
        item.kind === "board"
          ? `项目「${item.title}」（${idMap.size} 张卡）`
          : `「${item.title}」`,
      );
      ctx.invalidateQueries();
      return {
        boardId: targetBoardId,
        nodeCount: idMap.size,
        kind: item.kind,
      };
    },
  }),
  purgeTrash: defineAction({
    description: "彻底删除回收站里的一项，图片一并清理，无法再恢复。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const [item] = await ctx
        .db<typeof schema>()
        .select({ title: schema.trashItems.title })
        .from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id))
        .limit(1);
      await purgeTrashInternal(ctx, args.id);
      await logActivity(
        ctx,
        null,
        "彻底删除",
        `回收站「${item?.title ?? ""}」`,
      );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  emptyTrash: defineAction({
    description: "清空回收站，全部彻底删除，无法再恢复。",
    request: z.object({}),
    response: z.object({ purged: z.number() }),
    async handler(ctx) {
      const rows = await ctx
        .db<typeof schema>()
        .select({ id: schema.trashItems.id })
        .from(schema.trashItems);
      let purged = 0;
      for (const r of rows) {
        if (await purgeTrashInternal(ctx, r.id)) purged += 1;
      }
      if (purged > 0) {
        await logActivity(ctx, null, "清空回收站", `彻底删除 ${purged} 项`);
      }
      ctx.invalidateQueries();
      return { purged };
    },
  }),
  listActivity: defineAction({
    description: "列出操作记录（谁改了什么），可只看当前项目或全部，新到旧。",
    request: z.object({
      boardId: optionalIdSchema,
      limit: z.number().int().min(1).max(500).default(120),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({ entries: z.array(activityOut), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows =
        args.boardId != null
          ? await db
              .select()
              .from(schema.activityLog)
              .where(eq(schema.activityLog.boardId, args.boardId))
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(args.limit ?? 120)
              .offset(args.offset ?? 0)
          : await db
              .select()
              .from(schema.activityLog)
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(args.limit ?? 120)
              .offset(args.offset ?? 0);
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.activityLog)
        .where(
          args.boardId != null
            ? eq(schema.activityLog.boardId, args.boardId)
            : undefined,
        );
      return {
        total: totalRow?.n ?? rows.length,
        entries: rows.map((r) => ({
          id: r.id,
          boardId: r.boardId,
          boardName: r.boardName,
          action: r.action,
          detail: r.detail,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  logClientActivity: defineAction({
    description:
      "把客户端发生的操作（导出、自动备份、批量生成等）记入操作记录。",
    request: z.object({
      boardId: optionalIdSchema,
      action: labelSchema,
      detail: z.string().trim().max(200).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await logActivity(ctx, args.boardId, args.action, args.detail);
      return { ok: true };
    },
  }),
  getSyncStatus: defineAction({
    description: "查询项目同步状态：服务端更新时间、卡片数，供客户端显示已同步/冲突提示。",
    request: z.object({ boardId: idSchema }),
    response: z.object({
      boardId: z.number(),
      updatedAt: z.string(),
      nodeCount: z.number(),
      serverTime: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db.select().from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
      if (!board) throw new Error("这个项目不存在了。");
      const [countRow] = await db.select({ n: count() }).from(schema.nodes).where(eq(schema.nodes.boardId, args.boardId));
      const [newestRow] = await db.select({ updatedAt: schema.nodes.updatedAt }).from(schema.nodes).where(eq(schema.nodes.boardId, args.boardId)).orderBy(desc(schema.nodes.updatedAt)).limit(1);
      const newest = Math.max(board.updatedAt.getTime(), newestRow?.updatedAt.getTime() ?? 0);
      return {
        boardId: board.id,
        updatedAt: new Date(newest).toISOString(),
        nodeCount: countRow?.n ?? 0,
        serverTime: new Date().toISOString(),
      };
    },
  }),
  reportOps: defineAction({
    description: "客户端上报一条错误/慢操作记录到运行状态日志（不含卡片内容）。",
    request: z.object({
      kind: z.enum(["error", "slow"]),
      action: labelSchema,
      message: z.string().max(200).default(""),
      durationMs: z.number().min(0).max(600_000).default(0),
      boardId: optionalIdSchema,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      // v1.6.10: client-reported rows are capped per minute so a
      // looping error reporter cannot flood ops_log (and, before
      // the prune fix, flush rate-limit hits). Excess reports are
      // dropped silently — the client already has the error.
      const db = ctx.db<typeof schema>();
      const recent = await db
        .select({ id: schema.opsLog.id })
        .from(schema.opsLog)
        .where(
          and(
            inArray(schema.opsLog.kind, ["error", "slow"]),
            gt(schema.opsLog.createdAt, new Date(Date.now() - 60_000)),
          ),
        )
        .limit(31);
      if (recent.length < 30) {
        await recordOps(ctx, args.kind, "", args.action, args.boardId, args.message, args.durationMs);
      }
      return { ok: true };
    },
  }),
  listOps: defineAction({
    description: "列出运行状态：限流、保存冲突、错误与慢操作记录（新到旧）。",
    request: z.object({ limit: z.number().int().min(1).max(200).default(80) }),
    response: z.object({
      entries: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          bucket: z.string(),
          action: z.string(),
          detail: z.string(),
          durationMs: z.number(),
          createdAt: z.string(),
        }),
      ),
      counts: z.object({
        rateRejected: z.number(),
        conflicts: z.number(),
        errors: z.number(),
        slow: z.number(),
        generateLastHour: z.number(),
        aiLastHour: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.opsLog)
        .orderBy(desc(schema.opsLog.id))
        .limit(1000);
      const hourAgo = Date.now() - 3_600_000;
      const visible = rows.filter((r) => r.kind !== "rate");
      return {
        entries: visible.slice(0, args.limit).map((r) => ({
          id: r.id,
          kind: r.kind,
          bucket: r.bucket,
          action: r.action,
          detail: r.detail,
          durationMs: r.durationMs,
          createdAt: r.createdAt.toISOString(),
        })),
        counts: {
          rateRejected: rows.filter((r) => r.kind === "rate-rejected").length,
          conflicts: rows.filter((r) => r.kind === "conflict").length,
          errors: rows.filter((r) => r.kind === "error").length,
          slow: rows.filter((r) => r.kind === "slow").length,
          generateLastHour: rows.filter(
            (r) => r.kind === "rate" && r.bucket === "generate" && r.createdAt.getTime() > hourAgo,
          ).length,
          aiLastHour: rows.filter(
            (r) => r.kind === "rate" && r.bucket === "ai" && r.createdAt.getTime() > hourAgo,
          ).length,
        },
      };
    },
  }),
  getHealth: defineAction({
    description: "健康检查：数据库可达、项目/卡片计数、服务端时间。",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      boards: z.number(),
      nodes: z.number(),
      serverTime: z.string(),
    }),
    async handler(ctx): Promise<{ ok: true; boards: number; nodes: number; serverTime: string }> {
      const db = ctx.db<typeof schema>();
      const boardRows = await db.select({ id: schema.boards.id }).from(schema.boards);
      const nodeRows = await db.select({ id: schema.nodes.id }).from(schema.nodes);
      return {
        ok: true,
        boards: boardRows.length,
        nodes: nodeRows.length,
        serverTime: new Date().toISOString(),
      };
    },
  }),
};

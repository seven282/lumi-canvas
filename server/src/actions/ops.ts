// Component engineering (v1.0.0): ops actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, count, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { touchBoard, okResponse, type BoardPayload, logActivity, recordOps, trashOut, activityOut, parseBoardPayloadTolerant, purgeTrashInternal, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextBoardId, nextNodeId, nextEdgeId } from "../shared";
import { remapDataRefs } from "../core";
import { idSchema, optionalIdSchema, labelSchema } from "../validation";
import { viewerRole } from "../viewer-guard";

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
        .select({
          id: schema.trashItems.id, kind: schema.trashItems.kind,
          title: schema.trashItems.title, boardName: schema.trashItems.boardName,
          nodeCount: schema.trashItems.nodeCount, createdAt: schema.trashItems.createdAt,
        })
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
      droppedNodes: z.number(),
      droppedEdges: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id))
        .limit(1);
      if (!item) throw new Error("回收站里没有这一项了。");
      // Tolerant repair (fix 3): clamp out-of-bounds stored
      // values instead of declaring the whole entry corrupt.
      let payload: BoardPayload & { name?: string; droppedNodes: number; droppedEdges: number };
      try {
        const repaired = parseBoardPayloadTolerant(
          JSON.parse(item.payload), MAX_BOARD_NODES, MAX_BOARD_EDGES);
        if (!repaired) throw new Error("bad payload");
        payload = repaired;
      } catch {
        throw new Error("这一项的数据损坏，无法恢复。");
      }
      if (new Set(payload.nodes.map((n) => n.id)).size !== payload.nodes.length) {
        throw new Error("这一项的数据损坏（卡片 id 重复），无法恢复。");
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
          // Reattach rows detached at delete time (v1.6.32):
          // they carry detached_board_id = the old board id and
          // board_id NULL; clear the marker as they reattach.
          statements.push(
            db
              .update(schema.snapshots)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(eq(schema.snapshots.detachedBoardId, item.boardId)),
            db
              .update(schema.generations)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(eq(schema.generations.detachedBoardId, item.boardId)),
            db
              .update(schema.viewBookmarks)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(eq(schema.viewBookmarks.detachedBoardId, item.boardId)),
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
      if (siblings.length + payload.nodes.length > MAX_BOARD_NODES) {
        throw new Error(`恢复后会超过 ${MAX_BOARD_NODES} 张卡上限，先删掉一些或拆到新项目再恢复。`);
      }
      const existingIds = new Set(siblings.map((n) => n.id));
      let zTop = siblings.reduce((m, n) => Math.max(m, n.z), 0);
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const idMap = new Map<number, number>();
      for (const n of payload.nodes) idMap.set(n.id, nodeId++);
      for (const n of payload.nodes) {
        zTop += 1;
        statements.push(
          db.insert(schema.nodes).values({
            id: idMap.get(n.id) ?? 0,
            boardId: targetBoardId,
            kind: n.kind,
            title: n.title,
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
            z: n.kind === "frame" ? Math.min(n.z, 1) : zTop,
            color: n.color,
            // Remap board-local refs to the new ids; refs to
            // cards still on the target board stay valid.
            data: JSON.stringify(remapDataRefs(n.data, idMap, existingIds)),
            imageBlobKey: n.imageBlobKey,
            thumbBlobKey: n.thumbBlobKey ?? null,
          }),
        );
      }
      // Edge capacity + honest dropped count (review 137):
      // restoring into a near-cap board used to push edges past
      // the whole-board limit, and duplicate/dangling edges were
      // dropped without counting them.
      const [edgeTotal] = await db.select({ n: count() })
        .from(schema.edges).where(eq(schema.edges.boardId, targetBoardId));
      const existingEdgeRows = await db
        .select({ fromId: schema.edges.fromId, toId: schema.edges.toId })
        .from(schema.edges).where(eq(schema.edges.boardId, targetBoardId));
      const seen = new Set(existingEdgeRows.map((e) =>
        `${Math.min(e.fromId, e.toId)}-${Math.max(e.fromId, e.toId)}`));
      let droppedEdges = payload.droppedEdges;
      const validEdges: { fromId: number; toId: number; label: string }[] = [];
      for (const e of payload.edges) {
        const fromId =
          idMap.get(e.fromId) ??
          (existingIds.has(e.fromId) ? e.fromId : null);
        const toId =
          idMap.get(e.toId) ?? (existingIds.has(e.toId) ? e.toId : null);
        if (fromId == null || toId == null || fromId === toId) { droppedEdges++; continue; }
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) { droppedEdges++; continue; }
        seen.add(key);
        validEdges.push({ fromId, toId, label: e.label ?? "" });
      }
      if ((edgeTotal?.n ?? 0) + validEdges.length > MAX_BOARD_EDGES) {
        throw new Error(`恢复后会超过 ${MAX_BOARD_EDGES} 条连线上限，先删掉一些连线或拆到新项目再恢复。`);
      }
      for (const e of validEdges) {
        const { fromId, toId } = e;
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
        droppedNodes: payload.droppedNodes,
        droppedEdges,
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
      // Honest result (review item 104): a missing entry is an
      // error, not a logged false success.
      const purged = await purgeTrashInternal(ctx, args.id);
      if (!purged) {
        throw new Error("回收站里没有这一项了，可能已在其他设备彻底删除。");
      }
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
    description: "清空回收站（单次最多 200 项，remaining>0 时再调用续跑），全部彻底删除，无法再恢复。",
    request: z.object({}),
    response: z.object({
      purged: z.number(),
      failed: z.number(),
      remaining: z.number(),
    }),
    async handler(ctx) {
      // Batched purge (review item 102): one call handles at most
      // 200 entries and reports purged/failed/remaining, so a big
      // bin cannot turn into one unbounded serial request and a
      // mid-run failure no longer hides how much was deleted.
      const db = ctx.db<typeof schema>();
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.trashItems);
      const total = totalRow?.n ?? 0;
      const rows = await db
        .select({ id: schema.trashItems.id })
        .from(schema.trashItems)
        .orderBy(asc(schema.trashItems.id))
        .limit(200);
      let purged = 0;
      let failed = 0;
      for (const r of rows) {
        try {
          if (await purgeTrashInternal(ctx, r.id)) purged += 1;
        } catch {
          failed += 1;
        }
      }
      const remaining = Math.max(0, total - purged);
      if (purged > 0) {
        await logActivity(ctx, null, "清空回收站",
          `彻底删除 ${purged} 项${failed > 0 ? `，${failed} 项失败` : ""}${remaining > purged + failed ? `，还剩 ${remaining} 项待续跑` : ""}`);
      }
      ctx.invalidateQueries();
      return { purged, failed, remaining };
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
      // Bounded + attributed (review 134): this sink is open to
      // view-role viewers, so cap it like reportOps (30/min),
      // verify the board exists, and mark viewer-sourced rows —
      // otherwise anyone could forge audit entries and flush the
      // real history out of the 500-row retention window.
      const db = ctx.db<typeof schema>();
      if (args.boardId != null) {
        const [board] = await db.select({ id: schema.boards.id })
          .from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
        if (!board) return { ok: true };
      }
      const recent = await db.select({ id: schema.opsLog.id })
        .from(schema.opsLog)
        .where(and(
          eq(schema.opsLog.kind, "rate"),
          eq(schema.opsLog.bucket, "client-act"),
          gt(schema.opsLog.createdAt, new Date(Date.now() - 60_000)),
        ))
        .limit(31);
      if (recent.length >= 30) return { ok: true };
      await recordOps(ctx, "rate", "client-act", "logClientActivity", args.boardId, "");
      const viewer = viewerRole(ctx) === "view";
      await logActivity(ctx, args.boardId,
        viewer ? `访客·${args.action}`.slice(0, 40) : args.action,
        args.detail);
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
      // Two parallel reads (review 168): every canvas write now
      // bumps boards.updatedAt/rev (review 132), so the old
      // third query — newest node by updatedAt, an unindexed
      // full-board scan+sort every poll — is gone.
      const [[board], [countRow]] = await Promise.all([
        db.select().from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1),
        db.select({ n: count() }).from(schema.nodes).where(eq(schema.nodes.boardId, args.boardId)),
      ]);
      if (!board) throw new Error("这个项目不存在了。");
      const newest = board.updatedAt.getTime();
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
    description: "列出运行状态：限流、保存冲突、错误与慢操作记录（新到旧，可按 kind 过滤分页，计数为全表 SQL 统计）。",
    request: z.object({
      limit: z.number().int().min(1).max(200).default(80),
      offset: z.number().int().min(0).max(100000).default(0),
      kind: z.enum(["rate-rejected", "error", "slow", "conflict"]).optional(),
    }),
    response: z.object({
      entries: z.array(z.object({
        id: z.number(), kind: z.string(), bucket: z.string(),
        action: z.string(), detail: z.string(),
        durationMs: z.number(), createdAt: z.string(),
      })),
      total: z.number(),
      counts: z.object({
        rateRejected: z.number(), conflicts: z.number(),
        errors: z.number(), slow: z.number(),
        generateLastHour: z.number(), aiLastHour: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Entries filtered+paginated in SQL; counts are full-table
      // SQL aggregates (the old newest-1000 window under-reported
      // both once rate hits flooded the log).
      const visible = args.kind
        ? eq(schema.opsLog.kind, args.kind)
        : ne(schema.opsLog.kind, "rate");
      const rows = await db.select().from(schema.opsLog).where(visible)
        .orderBy(desc(schema.opsLog.id))
        .limit(args.limit ?? 80).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() })
        .from(schema.opsLog).where(visible);
      const byKind = await db.select({ kind: schema.opsLog.kind, n: count() })
        .from(schema.opsLog).groupBy(schema.opsLog.kind);
      const countOf = (kind: string) => byKind.find((r) => r.kind === kind)?.n ?? 0;
      const hourAgo = new Date(Date.now() - 3_600_000);
      const lastHour = async (bucket: string) => {
        const [row] = await db.select({ n: count() }).from(schema.opsLog)
          .where(and(eq(schema.opsLog.kind, "rate"),
            eq(schema.opsLog.bucket, bucket), gt(schema.opsLog.createdAt, hourAgo)));
        return row?.n ?? 0;
      };
      return {
        total: totalRow?.n ?? rows.length,
        entries: rows.map((r) => ({
          id: r.id, kind: r.kind, bucket: r.bucket, action: r.action,
          detail: r.detail, durationMs: r.durationMs,
          createdAt: r.createdAt.toISOString(),
        })),
        counts: {
          rateRejected: countOf("rate-rejected"),
          conflicts: countOf("conflict"),
          errors: countOf("error"),
          slow: countOf("slow"),
          generateLastHour: await lastHour("generate"),
          aiLastHour: await lastHour("ai"),
        },
      };
    },
  }),
  getHealth: defineAction({
    description: "健康检查：数据库可达、项目/卡片计数、外键强制状态、服务端时间。",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      boards: z.number(),
      nodes: z.number(),
      // Whether this connection enforces the FKs from
      // migration 0011 (PRAGMA foreign_keys); CHECKs are
      // always enforced. False is not an error — action code
      // maintains the same invariants explicitly.
      foreignKeys: z.boolean(),
      serverTime: z.string(),
    }),
    async handler(ctx): Promise<{ ok: true; boards: number; nodes: number; foreignKeys: boolean; serverTime: string }> {
      const db = ctx.db<typeof schema>();
      const [boardCount] = await db.select({ n: count() }).from(schema.boards);
      const [nodeCount] = await db.select({ n: count() }).from(schema.nodes);
      let foreignKeys = false;
      try {
        const row: unknown = await db.get(sql`PRAGMA foreign_keys`);
        const value =
          typeof row === "object" && row !== null
            ? Array.isArray(row)
              ? row[0]
              : (row as { foreign_keys?: unknown }).foreign_keys
            : undefined;
        foreignKeys = Number(value) === 1;
      } catch {
        foreignKeys = false;
      }
      return {
        ok: true,
        boards: boardCount?.n ?? 0,
        nodes: nodeCount?.n ?? 0,
        foreignKeys,
        serverTime: new Date().toISOString(),
      };
    },
  }),
};

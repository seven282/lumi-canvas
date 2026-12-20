// Boards actions (split from actions.ts; see docs/COMPONENTS.md).
import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { coordSchema, dataInSchema, payloadWithinBudget, remapDataRefs, zOrderSchema } from "../core";
import { kindSchema, nodeOut, boardOut, nodesToOut, recordOps, snapshotMetaCols, okResponse, edgeOut, snapshotOut, fullNodeSchema, fullEdgeSchema, type BoardPayload, captureBoardPayload, parseBoardPayloadTolerant, replaceBoardStateInternal, stableDataHash, snapshotToOut, createSnapshotInternal, logActivity, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextBoardId, nextNodeId, nextEdgeId, pruneRetention, batchWithBoardCountCap, reclaimBlobs } from "../shared";
import { extractBlobKeysTolerant } from "../payload-repair";
import { idSchema, boardNameSchema, optionalBoardNameSchema, cardWidthSchema, cardHeightSchema, titleSchema } from "../validation";
import { isReadOnlyViewer } from "../viewer-guard";
export const boardActions = {
  getWorkspace: defineAction({
    description: "列出所有项目画布；还没有项目时自动建一个空项目。",
    request: z.object({
      limit: z.number().int().min(1).max(500).default(200),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({ boards: z.array(boardOut), total: z.number() }),
    async handler(ctx, args): Promise<{ boards: z.infer<typeof boardOut>[]; total: number }> {
      const db = ctx.db<typeof schema>();
      // Count FIRST (review 131): an out-of-range offset page is
      // empty even when boards exist — the old code read that as
      // "no projects" and inserted a fresh board on every call,
      // and a view-role viewer could farm unlimited projects.
      const [totalRow] = await db.select({ n: count() }).from(schema.boards);
      let total = totalRow?.n ?? 0;
      if (total === 0 && !isReadOnlyViewer(ctx)) {
        // Conditional insert: concurrent first-opens create ONE
        // board, not one per request.
        const now = Date.now();
        await db.all(sql`
          INSERT INTO boards (name, rev, created_at, updated_at)
          SELECT ${"未命名项目"}, 0, ${now}, ${now}
          WHERE NOT EXISTS (SELECT 1 FROM boards)`);
        const [after] = await db.select({ n: count() }).from(schema.boards);
        total = after?.n ?? 0;
      }
      const rows = await db.select().from(schema.boards)
        .orderBy(desc(schema.boards.updatedAt), desc(schema.boards.id))
        .limit(args.limit ?? 200).offset(args.offset ?? 0);
      // Node counts for THIS PAGE only (review 151): the old
      // groupBy counted every card in the workspace per call.
      const counts = rows.length === 0 ? [] : await db
        .select({ boardId: schema.nodes.boardId, n: count() })
        .from(schema.nodes)
        .where(inArray(schema.nodes.boardId, rows.map((b) => b.id)))
        .groupBy(schema.nodes.boardId);
      const countOf = new Map(counts.map((c) => [c.boardId, c.n]));
      return {
        total,
        boards: rows.map((b) => ({
          id: b.id,
          name: b.name,
          nodeCount: countOf.get(b.id) ?? 0,
          rev: b.rev,
          updatedAt: b.updatedAt.toISOString(),
        })),
      };
    },
  }),
  createBoard: defineAction({
    description: "新建一个项目画布。",
    request: z.object({ name: boardNameSchema }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [insertedRows] = await batchWithBoardCountCap(ctx, [
        db.insert(schema.boards).values({ name: args.name })
          .returning() as BatchItem<"sqlite">,
      ]);
      const row = (insertedRows as { id: number }[])?.[0];
      if (!row) throw new Error("新建项目失败，请再试一次。");
      await logActivity(ctx, row.id, "新建项目", `「${args.name}」`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  renameBoard: defineAction({
    description: "给项目画布改名。",
    request: z.object({ id: idSchema, name: boardNameSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const renamed = await ctx
        .db<typeof schema>()
        .update(schema.boards)
        .set({ name: args.name, updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
        .where(eq(schema.boards.id, args.id))
        .returning({ id: schema.boards.id });
      if (renamed.length === 0) {
        throw new Error("这个项目不存在了，可能已在其他设备删除。");
      }
      await logActivity(ctx, args.id, "项目改名", `改名为「${args.name}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deleteBoard: defineAction({
    description: "删除一个项目画布；整项目先进回收站，可恢复，彻底删除才清图片。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .select()
        .from(schema.boards)
        .where(eq(schema.boards.id, args.id))
        .limit(1);
      // Idempotent delete, honestly reported (item 58).
      if (!board) return { ok: true, deleted: false };
      const payload = await captureBoardPayload(ctx, args.id);
      // Blobs, snapshots, generations and bookmarks stay: restoring
      // from the trash reattaches them. Purge cleans them up.
      // v1.6.13: trash insert + board deletion in one batch.
      // v1.6.32 (FK rebuild): detach snapshots/generations/
      // bookmarks explicitly (board_id -> NULL, detached_board_id
      // remembers this board) in the same batch, so the FK
      // ON DELETE SET NULL never has to guess and behaviour is
      // identical whether the runtime enables foreign_keys.
      // Fix 268: every statement is conditional on the board
      // still existing when the batch lands (trash insert via
      // INSERT..SELECT from the board row, detach/deletes via
      // EXISTS, board delete via returning). A concurrent
      // delete that won makes this batch a no-op reporting
      // deleted:false — no duplicate whole-project trash entry.
      const boardExists = sql`EXISTS (SELECT 1 FROM boards WHERE id = ${args.id})`;
      const results = await db.batch([
        db.insert(schema.trashItems).select(
          db.select({
            id: sql<number>`(SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'trash_items'), (SELECT COALESCE(MAX(id), 0) FROM trash_items)) + 1)`.as("id"),
            boardId: sql<number | null>`${board.id}`.as("boardId"),
            boardName: sql<string>`${board.name}`.as("boardName"),
            kind: sql<"board">`${"board"}`.as("kind"),
            title: sql<string>`${board.name}`.as("title"),
            payload: sql<string>`${JSON.stringify({ name: board.name, ...payload })}`.as("payload"),
            nodeCount: sql<number>`${payload.nodes.length}`.as("nodeCount"),
            createdAt: sql<number>`${Date.now()}`.as("createdAt"),
          }).from(schema.boards)
            .where(eq(schema.boards.id, args.id)).limit(1),
        ),
        db.update(schema.snapshots)
          .set({ boardId: null, detachedBoardId: args.id })
          .where(and(eq(schema.snapshots.boardId, args.id), boardExists)),
        db.update(schema.generations)
          .set({ boardId: null, detachedBoardId: args.id })
          .where(and(eq(schema.generations.boardId, args.id), boardExists)),
        db.update(schema.viewBookmarks)
          .set({ boardId: null, detachedBoardId: args.id })
          .where(and(eq(schema.viewBookmarks.boardId, args.id), boardExists)),
        db.delete(schema.edges)
          .where(and(eq(schema.edges.boardId, args.id), boardExists)),
        db.delete(schema.nodes)
          .where(and(eq(schema.nodes.boardId, args.id), boardExists)),
        db.delete(schema.boards).where(eq(schema.boards.id, args.id))
          .returning({ id: schema.boards.id }),
      ]);
      const gone = Array.isArray(results) ? results[results.length - 1] : null;
      if (!Array.isArray(gone) || gone.length === 0) {
        ctx.invalidateQueries();
        return { ok: true, deleted: false };
      }
      await pruneRetention(ctx, "trashItems");
      await logActivity(
        ctx,
        null,
        "删除项目",
        `「${board.name}」（${payload.nodes.length} 张卡）已移入回收站`,
      );
      ctx.invalidateQueries();
      return { ok: true, deleted: true };
    },
  }),
  getBoard: defineAction({
    description: "读取一个画布的全部卡片与连线。",
    request: z.object({ boardId: idSchema }),
    response: z.object({
      nodes: z.array(nodeOut),
      edges: z.array(edgeOut),
      rev: z.number(),
      // Completeness markers (review item 106): totals come from
      // COUNT, the payload fetch is capped at the board limits,
      // and truncated says explicitly when the two disagree so
      // the client can warn instead of trusting a partial board.
      totalNodes: z.number(),
      totalEdges: z.number(),
      truncated: z.boolean(),
    }),
    async handler(ctx, args) {
      const startedAt = Date.now();
      const db = ctx.db<typeof schema>();
      // Five reads in parallel (review 152): serial awaits made
      // whole-board reload latency the SUM of every query.
      const [[nodeTotal], [edgeTotal], nodeRows, edgeRows, [boardRow]] =
        await Promise.all([
          db.select({ n: count() }).from(schema.nodes)
            .where(eq(schema.nodes.boardId, args.boardId)),
          db.select({ n: count() }).from(schema.edges)
            .where(eq(schema.edges.boardId, args.boardId)),
          db.select().from(schema.nodes)
            .where(eq(schema.nodes.boardId, args.boardId))
            .orderBy(asc(schema.nodes.z), asc(schema.nodes.id))
            .limit(MAX_BOARD_NODES),
          db.select().from(schema.edges)
            .where(eq(schema.edges.boardId, args.boardId))
            .orderBy(asc(schema.edges.id))
            .limit(MAX_BOARD_EDGES),
          db.select({ rev: schema.boards.rev }).from(schema.boards)
            .where(eq(schema.boards.id, args.boardId)).limit(1),
        ]);
      const nodes = await nodesToOut(ctx, nodeRows);
      // Cost visibility for big boards without flooding ops_log on
      // every read: only large/slow getBoard calls are recorded.
      const durationMs = Date.now() - startedAt;
      if (nodeRows.length >= 500 || durationMs >= 1000) {
        const blobKeys = new Set(nodeRows.flatMap((r) =>
          [r.imageBlobKey, r.thumbBlobKey].filter(Boolean))).size;
        await recordOps(ctx, "slow", "", "getBoard", args.boardId,
          `getBoard ${nodeRows.length} 张卡 / ${edgeRows.length} 条连线 / ${blobKeys} 个图片 URL，耗时 ${durationMs}ms`,
          durationMs);
      }
      const totalNodes = nodeTotal?.n ?? nodeRows.length;
      const totalEdges = edgeTotal?.n ?? edgeRows.length;
      return {
        nodes,
        totalNodes,
        totalEdges,
        truncated: totalNodes > nodeRows.length || totalEdges > edgeRows.length,
        rev: boardRow?.rev ?? 0,
        edges: edgeRows.map((e) => ({
          id: e.id,
          fromId: e.fromId,
          toId: e.toId,
          label: e.label ?? "",
        })),
      };
    },
  }),
  replaceBoardState: defineAction({
    description:
      "把画布恢复成一份完整状态（撤销/重做用，保留卡片 id 与图片）。",
    request: z.object({
      boardId: idSchema,
      nodes: z.array(fullNodeSchema).max(MAX_BOARD_NODES),
      edges: z.array(fullEdgeSchema).max(MAX_BOARD_EDGES),
      // Whole-board optimistic lock (item 40): the rev this undo/
      // redo state was based on. A stale device is refused
      // instead of silently erasing newer edits.
      expectedRev: z.number().int().min(0),
    }).refine((v) => payloadWithinBudget({ nodes: v.nodes, edges: v.edges }), {
      message: "画布数据太大了（超过 16MB），无法整板恢复。先拆分项目再操作。",
    }),
    response: z.object({ ok: z.literal(true), rev: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; rev: number }> {
      const rev = await replaceBoardStateInternal(ctx, args.boardId, {
        nodes: args.nodes,
        edges: args.edges,
      }, args.expectedRev);
      await logActivity(ctx, args.boardId, "撤销/重做", `画布恢复为 ${args.nodes.length} 张卡的状态`);
      ctx.invalidateQueries();
      return { ok: true, rev };
    },
  }),
  listSnapshots: defineAction({
    description: "列出一个项目的版本快照（自动/手动），新到旧。",
    request: z.object({
      boardId: idSchema,
      limit: z.number().int().min(1).max(500).default(80),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      snapshots: z.array(snapshotOut),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select(snapshotMetaCols)
        .from(schema.snapshots)
        .where(eq(schema.snapshots.boardId, args.boardId))
        .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id))
        .limit(args.limit ?? 80)
        .offset(args.offset ?? 0);
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.snapshots)
        .where(eq(schema.snapshots.boardId, args.boardId));
      return { snapshots: rows.map(snapshotToOut), total: totalRow?.n ?? rows.length };
    },
  }),
  getSnapshotPreview: defineAction({
    description:
      "读取某个版本快照的预览（卡片清单、缩略图、内容哈希），用于恢复前与当前画布或另一版本对比，不改变画布。",
    request: z.object({ id: idSchema }),
    response: z.object({
      snapshot: snapshotOut,
      nodes: z.array(z.object({
        id: z.number(), kind: kindSchema, title: z.string(),
        x: z.number(), y: z.number(), w: z.number(), h: z.number(),
        hash: z.string(),
        imageBlobKey: z.string().nullable(),
        imageUrl: z.string().nullable(),
        thumbUrl: z.string().nullable(),
      })),
      edgeCount: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [snap] = await db
        .select()
        .from(schema.snapshots)
        .where(eq(schema.snapshots.id, args.id))
        .limit(1);
      if (!snap) throw new Error("这个版本不存在了，可能已被删除。");
      let payload: BoardPayload;
      try {
        // Tolerant repair (fix 3): clamp, don't condemn.
        const repaired = parseBoardPayloadTolerant(
          JSON.parse(snap.payload), MAX_BOARD_NODES, MAX_BOARD_EDGES);
        if (!repaired) throw new Error("bad payload");
        payload = repaired;
      } catch {
        throw new Error("这个版本的数据损坏，无法预览。");
      }
      const nodes = await Promise.all(payload.nodes.map(async (n) => ({
        id: n.id, kind: n.kind, title: n.title,
        x: n.x, y: n.y, w: n.w, h: n.h,
        hash: stableDataHash(n.data),
        imageBlobKey: n.imageBlobKey,
        imageUrl: n.imageBlobKey
          ? await ctx.blobs.getUrl(n.imageBlobKey).catch(() => null)
          : null,
        thumbUrl: n.thumbBlobKey
          ? await ctx.blobs.getUrl(n.thumbBlobKey).catch(() => null)
          : null,
      })));
      return { snapshot: snapshotToOut(snap), nodes, edgeCount: payload.edges.length };
    },
  }),
  createSnapshot: defineAction({
    description:
      "给当前画布存一个版本快照；自动快照会去重并按间隔节流。",
    request: z.object({
      boardId: idSchema,
      name: optionalBoardNameSchema,
      kind: z.enum(["auto", "manual"]).default("manual"),
      minIntervalMinutes: z.number().min(0).max(1440).default(0),
    }),
    response: z.object({
      snapshot: snapshotOut,
      created: z.boolean(),
      pruned: z.number(),
    }),
    async handler(ctx, args) {
      const result = await createSnapshotInternal(
        ctx,
        args.boardId,
        args.name,
        args.kind,
        args.minIntervalMinutes,
      );
      if (args.kind === "manual" && result.created) {
        await logActivity(ctx, args.boardId, "保存版本", `「${args.name || "手动版本"}」`);
      }
      ctx.invalidateQueries();
      return result;
    },
  }),
  restoreSnapshot: defineAction({
    description:
      "把画布恢复到某个版本快照；恢复前会自动备份当前状态。",
    request: z.object({
      id: idSchema,
      // Required (review 132): omitting it used to skip the
      // whole-board CAS entirely. Clients refresh rev first.
      expectedRev: z.number().int().min(0),
    }),
    response: z.object({
      nodeCount: z.number(), edgeCount: z.number(),
      droppedNodes: z.number(), droppedEdges: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [snap] = await db
        .select()
        .from(schema.snapshots)
        .where(eq(schema.snapshots.id, args.id))
        .limit(1);
      if (!snap) throw new Error("这个版本不存在了，可能已被删除。");
      // Detached snapshot: its board is in the trash (v1.6.32).
      if (snap.boardId == null) {
        throw new Error("这个版本所属的项目已删除，先从回收站恢复项目，再恢复这个版本。");
      }
      const snapBoardId = snap.boardId;
      let payload: BoardPayload & { droppedNodes: number; droppedEdges: number };
      try {
        // Tolerant repair (fix 3): clamp, don't condemn.
        const repaired = parseBoardPayloadTolerant(
          JSON.parse(snap.payload), MAX_BOARD_NODES, MAX_BOARD_EDGES);
        if (!repaired) throw new Error("bad payload");
        payload = repaired;
      } catch {
        throw new Error("这个版本的数据损坏，无法恢复。");
      }
      await createSnapshotInternal(
        ctx,
        snapBoardId,
        "恢复前自动备份",
        "before-restore",
        0,
      );
      await replaceBoardStateInternal(ctx, snapBoardId, payload, args.expectedRev);
      await logActivity(
        ctx,
        snapBoardId,
        "恢复版本",
        `恢复到「${snap.name || "未命名版本"}」（${payload.nodes.length} 张卡）`,
      );
      ctx.invalidateQueries();
      return {
        nodeCount: payload.nodes.length,
        edgeCount: payload.edges.length,
        droppedNodes: payload.droppedNodes,
        droppedEdges: payload.droppedEdges,
      };
    },
  }),
  deleteSnapshot: defineAction({
    description: "删除一个版本快照。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const [snap] = await db.select().from(schema.snapshots).where(eq(schema.snapshots.id, args.id)).limit(1);
      // returning() proves the row actually went (review item
      // 104): a concurrent delete reports deleted:false and
      // writes no activity log, never a false success.
      const gone = await db.delete(schema.snapshots)
        .where(eq(schema.snapshots.id, args.id))
        .returning({ id: schema.snapshots.id });
      const deleted = gone.length > 0;
      // Fix 266: snapshot-only pictures are reclaimed too.
      if (deleted && snap) {
        await reclaimBlobs(ctx, extractBlobKeysTolerant(snap.payload), "deleteSnapshot");
        await logActivity(ctx, snap.boardId, "删除版本", `「${snap.name || "未命名版本"}」`);
      }
      ctx.invalidateQueries();
      return { ok: true, deleted };
    },
  }),
  importBoard: defineAction({
    description:
      "导入导出的项目 JSON，新建一个项目画布并恢复卡片与连线（图片不随 JSON 导入，需按资产包重新上传）。",
    request: z.object({
      name: boardNameSchema,
      nodes: z
        .array(
          z.object({
            id: idSchema,
            kind: kindSchema,
            title: titleSchema,
            x: coordSchema,
            y: coordSchema,
            w: cardWidthSchema,
            h: cardHeightSchema,
            z: zOrderSchema,
            color: z.string().max(20),
            data: dataInSchema,
          }),
        )
        .max(MAX_BOARD_NODES),
      edges: z
        .array(
          z.object({
            fromId: idSchema,
            toId: idSchema,
            label: z.string().max(60).default(""),
          }),
        )
        .max(MAX_BOARD_EDGES),
    // Whole-payload byte budget at the schema boundary (fix
    // 270): the check used to run in the handler after parsing
    // and building every insert statement.
    }).refine((v) => payloadWithinBudget({ nodes: v.nodes, edges: v.edges }), {
      message: "导入数据太大了（超过 16MB），先拆分项目再导入。",
    }),
    response: z.object({ id: z.number(), nodeCount: z.number(), droppedEdges: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Atomic import (v1.5.5): pre-assign ids and land board +
      // cards + edges as one batch — a failure midway used to leave
      // a half-imported project behind.
      const boardId = await nextBoardId(ctx);
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      if (new Set(args.nodes.map((n) => n.id)).size !== args.nodes.length) {
        throw new Error("导入数据里有重复的卡片 id，无法导入。");
      }
      const idMap = new Map<number, number>();
      for (const n of args.nodes) idMap.set(n.id, nodeId++);
      const statements: BatchItem<"sqlite">[] = [
        db.insert(schema.boards).values({ id: boardId, name: args.name }),
      ];
      for (const n of args.nodes) {
        statements.push(
          db.insert(schema.nodes).values({
            id: idMap.get(n.id) ?? 0,
            boardId,
            kind: n.kind,
            title: n.title,
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
            z: n.z,
            color: n.color,
            data: JSON.stringify(remapDataRefs(n.data, idMap)),
          }),
        );
      }
      const seen = new Set<string>();
      let droppedEdges = 0;
      for (const e of args.edges) {
        const fromId = idMap.get(e.fromId);
        const toId = idMap.get(e.toId);
        if (fromId == null || toId == null || fromId === toId) { droppedEdges++; continue; }
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) { droppedEdges++; continue; }
        seen.add(key);
        statements.push(
          db.insert(schema.edges).values({
            id: edgeId++,
            boardId,
            fromId,
            toId,
            label: e.label ?? "",
          }),
        );
      }
      await batchWithBoardCountCap(ctx, statements);
      await logActivity(
        ctx,
        boardId,
        "导入项目",
        `「${args.name}」（${idMap.size} 张卡）`,
      );
      ctx.invalidateQueries();
      return { id: boardId, nodeCount: idMap.size, droppedEdges };
    },
  }),
};

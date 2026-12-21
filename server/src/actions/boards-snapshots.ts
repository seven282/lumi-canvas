// Snapshot actions (review11 split from boards.ts so neither
// file sits in the >550 near-cap cluster; merged in actions.ts).
import { defineAction, z } from "@hatch/space-sdk";
import { count, desc, eq } from "drizzle-orm";
import * as schema from "../schema";
import { snapshotMetaCols, snapshotOut, parseBoardPayloadTolerant, replaceBoardStateInternal, stableDataHash, snapshotToOut, createSnapshotInternal, enforceRateLimit, logActivity, reclaimBlobs, resolveBlobUrls, MAX_BOARD_NODES, MAX_BOARD_EDGES, kindSchema, type BoardPayload } from "../shared";
import { extractBlobKeysTolerant } from "../payload-repair";
import { idSchema, optionalBoardNameSchema } from "../validation";
export const boardSnapshotActions = {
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
    request: z.object({ id: idSchema, limit: z.number().int().min(1).max(2000).default(500), offset: z.number().int().min(0).max(100000).default(0) }),
    response: z.object({
      totalNodes: z.number(),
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
      // #510 paginate preview nodes; blob URLs only for the page.
      const page = payload.nodes.slice(args.offset ?? 0, (args.offset ?? 0) + (args.limit ?? 500));
      const urls = await resolveBlobUrls(ctx, page.flatMap(
        (n) => [n.imageBlobKey, n.thumbBlobKey]));
      const nodes = page.map((n) => ({
        id: n.id, kind: n.kind, title: n.title,
        x: n.x, y: n.y, w: n.w, h: n.h,
        hash: stableDataHash(n.data),
        imageBlobKey: n.imageBlobKey,
        imageUrl: n.imageBlobKey ? urls.get(n.imageBlobKey) ?? null : null,
        thumbUrl: n.thumbBlobKey ? urls.get(n.thumbBlobKey) ?? null : null,
      }));
      return { totalNodes: payload.nodes.length, snapshot: snapshotToOut(snap), nodes, edgeCount: payload.edges.length };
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
      await enforceRateLimit(ctx, "snapshot", "createSnapshot", args.boardId);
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["snapshots"], ["activity"]] });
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
      // Review11: verify the rev BEFORE the before-restore
      // backup (which also prunes retention) — a stale-rev
      // restore used to be refused only after the backup had
      // already inserted and possibly pruned the oldest
      // snapshot, so a failed restore destroyed history.
      {
        const [board] = await db
          .select({ rev: schema.boards.rev }).from(schema.boards)
          .where(eq(schema.boards.id, snapBoardId)).limit(1);
        if (!board || board.rev !== args.expectedRev) {
          throw new Error(
            "画布已在其他设备更新，为避免覆盖新编辑已暂停恢复。刷新画布看最新版再操作。",
          );
        }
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["snapshots"], ["activity"]] });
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["snapshots"], ["activity"]] });
      return { ok: true, deleted };
    },
  }),
};

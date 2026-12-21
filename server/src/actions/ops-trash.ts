// Trash actions: list / restore / purge deleted cards and boards.
import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { okResponse, type BoardPayload, logActivity, logActivityStatement, trashOut, parseBoardPayloadTolerant, purgeTrashInternal, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextBoardId, nextNodeId, nextEdgeId, batchWithBoardCapacity, boardCountGuardStatement, assertBoardCountCapacity } from "../shared";
import { remapDataRefs } from "../core"; import { idSchema } from "../validation";
export const opsTrashActions = {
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
      const [totalRow] = await db.select({ n: count() }).from(schema.trashItems);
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
      // Fix 268: every insert is conditional on the trash row
      // still existing when the batch lands (INSERT..SELECT
      // from that row), reattach/touch carry the same EXISTS,
      // and the trash delete (last, returning) is the verdict.
      // A concurrent restore/purge that won makes this batch a
      // no-op instead of restoring a second copy.
      const trashStill = eq(schema.trashItems.id, item.id);
      const trashExists = sql`EXISTS (SELECT 1 FROM trash_items WHERE id = ${item.id})`;
      const restoreNow = Date.now();
      const boardInsert = (id: number, name: string) =>
        db.insert(schema.boards).select(
          db.select({
            id: sql<number>`${id}`.as("id"), name: sql<string>`${name}`.as("name"),
            rev: sql<number>`${0}`.as("rev"),
            createdAt: sql<number>`${restoreNow}`.as("createdAt"),
            updatedAt: sql<number>`${restoreNow}`.as("updatedAt"),
          }).from(schema.trashItems).where(trashStill).limit(1),
        );
      let targetBoardId: number;
      let boardPreExisted = false;
      if (item.kind === "board") {
        targetBoardId = await nextBoardId(ctx);
        statements.push(boardInsert(
          targetBoardId,
          (payload.name || item.title || "恢复的项目").slice(0, 60),
        ));
        if (item.boardId != null) {
          // Reattach rows detached at delete time (v1.6.32):
          // they carry detached_board_id = the old board id and
          // board_id NULL; clear the marker as they reattach.
          statements.push(
            db
              .update(schema.snapshots)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(and(eq(schema.snapshots.detachedBoardId, item.boardId), trashExists)),
            db
              .update(schema.generations)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(and(eq(schema.generations.detachedBoardId, item.boardId), trashExists)),
            db
              .update(schema.viewBookmarks)
              .set({ boardId: targetBoardId, detachedBoardId: null })
              .where(and(eq(schema.viewBookmarks.detachedBoardId, item.boardId), trashExists)),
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
          boardPreExisted = true;
          targetBoardId = existing[0].id;
        } else {
          targetBoardId = await nextBoardId(ctx);
          statements.push(boardInsert(
            targetBoardId,
            `${item.boardName || "回收站"}（恢复）`.slice(0, 60),
          ));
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
          db.insert(schema.nodes).select(
            db.select({
              id: sql<number>`${idMap.get(n.id) ?? 0}`.as("id"),
              boardId: sql<number>`${targetBoardId}`.as("boardId"),
              kind: sql<typeof n.kind>`${n.kind}`.as("kind"),
              title: sql<string>`${n.title}`.as("title"),
              x: sql<number>`${n.x}`.as("x"), y: sql<number>`${n.y}`.as("y"),
              w: sql<number>`${n.w}`.as("w"), h: sql<number>`${n.h}`.as("h"),
              z: sql<number>`${n.kind === "frame" ? Math.min(n.z, 1) : zTop}`.as("z"),
              color: sql<string>`${n.color}`.as("color"),
              // Remap board-local refs to the new ids; refs to
              // cards still on the target board stay valid.
              data: sql<string>`${JSON.stringify(remapDataRefs(n.data, idMap, existingIds))}`.as("data"),
              imageBlobKey: sql<string | null>`${n.imageBlobKey}`.as("imageBlobKey"),
              thumbBlobKey: sql<string | null>`${n.thumbBlobKey ?? null}`.as("thumbBlobKey"),
              createdAt: sql<number>`${restoreNow}`.as("createdAt"),
              updatedAt: sql<number>`${restoreNow}`.as("updatedAt"),
              searchText: sql<string>`''`.as("searchText"), // trigger fills (0017)
            }).from(schema.trashItems).where(trashStill).limit(1),
          ),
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
          db.insert(schema.edges).select(
            db.select({
              id: sql<number>`${edgeId++}`.as("id"),
              boardId: sql<number>`${targetBoardId}`.as("boardId"),
              fromId: sql<number>`${fromId}`.as("fromId"),
              toId: sql<number>`${toId}`.as("toId"),
              label: sql<string>`${e.label ?? ""}`.as("label"),
              createdAt: sql<number>`${restoreNow}`.as("createdAt"),
            }).from(schema.trashItems).where(trashStill).limit(1),
          ),
        );
      }
      // Rev bump in the same batch (fix 267), conditional on
      // the trash row still existing; trash delete goes last.
      statements.push(
        // #531 audit in the same batch, guarded on the trash
        // row still existing (the restore verdict condition).
        logActivityStatement(ctx, targetBoardId, "回收站恢复",
          item.kind === "board"
            ? `项目「${item.title}」（${idMap.size} 张卡）`
            : `「${item.title}」`,
          trashExists, item.boardName || item.title),
        db.update(schema.boards)
          .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
          .where(and(eq(schema.boards.id, targetBoardId), trashExists)),
        db.delete(schema.trashItems).where(eq(schema.trashItems.id, item.id))
          .returning({ id: schema.trashItems.id }),
      );
      // Atomic capacity guard (fix 275): restoring into an
      // existing board cannot race past the caps; a board
      // recreated in this same batch is payload-bounded.
      // #529 recreating a board respects the project ceiling
      // atomically (count guard first in the same batch).
      if (!boardPreExisted) statements.unshift(boardCountGuardStatement(ctx) as BatchItem<"sqlite">);
      let results: unknown[];
      try {
        results = await batchWithBoardCapacity(ctx, targetBoardId,
          payload.nodes.length, validEdges.length, statements,
          { requireBoard: boardPreExisted });
      } catch (err) {
        if (!boardPreExisted) await assertBoardCountCapacity(ctx);
        throw err;
      }
      const gone = Array.isArray(results) ? results[results.length - 1] : null;
      if (!Array.isArray(gone) || gone.length === 0) {
        throw new Error("回收站里没有这一项了，可能已在其他设备恢复或彻底删除。");
      }

      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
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
      const [item] = await ctx.db<typeof schema>()
        .select({ title: schema.trashItems.title }).from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id)).limit(1);
      // Honest result (review item 104): a missing entry is an
      // error, not a logged false success.
      const purged = await purgeTrashInternal(ctx, args.id, {
        action: "彻底删除", detail: `回收站「${item?.title ?? ""}」`,
      });
      if (!purged) {
        throw new Error("回收站里没有这一项了，可能已在其他设备彻底删除。");
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { ok: true };
    },
  }),
  emptyTrash: defineAction({
    description: "清空回收站（单次最多 200 项，remaining>0 时再调用续跑），全部彻底删除，无法再恢复。",
    request: z.object({}),
    response: z.object({ purged: z.number(), failed: z.number(), remaining: z.number() }),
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
      const rows = await db.select({ id: schema.trashItems.id })
        .from(schema.trashItems).orderBy(asc(schema.trashItems.id)).limit(200);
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { purged, failed, remaining };
    },
  }),
};

// Card clone + insert-on-edge actions, split from nodes.ts
// (v1.6.16) to keep every source file under the 600-line gate.
import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import { type BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampCoord, coordSchema, dataInSchema, deltaSchema, payloadWithinBudget, remapDataRefs, stripCardLock, stripServerOwnedData } from "../core";
import { assertBoardExists, kindSchema, nodeOut, edgeOut, type NodeRow, nodeToOut, touchBoardStatement, fullNodeSchema, KIND_LABELS, logActivity, logActivityStatement, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextNodeId, nextEdgeId, assertBoardCapacity, batchWithBoardCapacity, enforceRateLimit, boardReferencedBlobKeys, recordOps } from "../shared";
import { idSchema, cardWidthSchema, cardHeightSchema, titleDefaultSchema } from "../validation";

/** Clone-local key (fix 270): sourceId only keys the id remap,
 *  it is never a stored row id. The size-extend dialog mints
 *  negative temp ids (-1, -2, ...) so several copies of one card
 *  stay distinct; the old positive idSchema rejected every such
 *  request. Zero stays invalid (remapDataRefs treats it as no
 *  reference). Edge endpoints use the same key space. */
const cloneKeySchema = z.number().int().refine((v) => v !== 0, {
  message: "复制数据里有不合法的卡片编号。",
});

export const nodeCloneActions = {
  cloneNodes: defineAction({
    description:
      "把一组卡片（含组内连线和图片引用）复制到画布上，带偏移落位（复制粘贴/批量复制）。",
    request: z.object({
      boardId: idSchema,
      nodes: z
        .array(
          fullNodeSchema.extend({ sourceId: cloneKeySchema }),
        )
        .min(1)
        .max(MAX_BOARD_NODES),
      edges: z
        .array(
          z.object({
            fromId: cloneKeySchema,
            toId: cloneKeySchema,
            label: z.string().max(60).default(""),
          }),
        )
        .max(MAX_BOARD_EDGES)
        .default([]),
      dx: deltaSchema.default(36),
      dy: deltaSchema.default(36),
    }).refine((v) => payloadWithinBudget({ nodes: v.nodes, edges: v.edges }), {
      message: "复制数据太大了（超过 16MB），先减少要复制的卡片再操作。",
    }),
    // edges ride along for the client's local cache patch (151).
    response: z.object({ nodes: z.array(nodeOut), edges: z.array(edgeOut) }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "board-write", "cloneNodes", args.boardId);
      await assertBoardExists(ctx, args.boardId);
      if (new Set(args.nodes.map((n) => n.sourceId)).size !== args.nodes.length) {
        throw new Error("复制数据里有重复的卡片，无法复制。");
      }
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      if (siblings.length + args.nodes.length > MAX_BOARD_NODES) {
        throw new Error(`复制后会超过 ${MAX_BOARD_NODES} 张卡上限，先删掉一些或拆到新项目再复制。`);
      }
      // Review17 #554: same board-reference authorization as
      // whole-board restore — a foreign/guessed blob key is
      // dropped to null and counted, never attached.
      const cloneKeys = args.nodes.flatMap((n) =>
        [n.imageBlobKey, n.thumbBlobKey].filter((k): k is string => !!k));
      const allowedKeys = cloneKeys.length === 0
        ? new Set<string>()
        : await boardReferencedBlobKeys(ctx, args.boardId, cloneKeys);
      let droppedBlobKeys = 0;
      const keepKey = (k: string | null | undefined): string | null => {
        if (!k) return null;
        if (allowedKeys.has(k)) return k;
        droppedBlobKeys += 1;
        return null;
      };
      let zTop = siblings.reduce((m, s) => Math.max(m, s.z), 0);
      // Atomic clone (v1.5.5): pre-assign ids, one batch for cards
      // + edges — no half-copied group on failure.
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const idMap = new Map<number, number>();
      const created: NodeRow[] = [];
      const statements: BatchItem<"sqlite">[] = [];
      const now = new Date();
      for (const n of args.nodes) idMap.set(n.sourceId, nodeId++);
      for (const n of args.nodes) {
        zTop += 1;
        const id = idMap.get(n.sourceId) ?? 0;
        const z = n.kind === "frame" ? Math.min(n.z, 1) : zTop;
        const data = JSON.stringify(remapDataRefs(stripServerOwnedData(stripCardLock(n.data)), idMap));
        const x = clampCoord(n.x + args.dx);
        const y = clampCoord(n.y + args.dy);
        const imageBlobKey = keepKey(n.imageBlobKey);
        const thumbBlobKey = keepKey(n.thumbBlobKey);
        statements.push(
          db.insert(schema.nodes).values({
            id,
            boardId: args.boardId,
            kind: n.kind,
            title: n.title,
            x,
            y,
            w: n.w,
            h: n.h,
            z,
            color: n.color,
            data,
            imageBlobKey,
            thumbBlobKey,
          }),
        );
        created.push({
          id, boardId: args.boardId, kind: n.kind, title: n.title,
          x, y, w: n.w, h: n.h, z,
          color: n.color, data, imageBlobKey,
          thumbBlobKey,
          createdAt: now, updatedAt: now,
        });
      }
      const seen = new Set<string>();
      const createdEdges: { id: number; fromId: number; toId: number; label: string }[] = [];
      for (const e of args.edges) {
        const fromId = idMap.get(e.fromId);
        const toId = idMap.get(e.toId);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        createdEdges.push({ id: edgeId, fromId, toId, label: e.label ?? "" });
        statements.push(
          db.insert(schema.edges).values({
            id: edgeId++,
            boardId: args.boardId,
            fromId,
            toId,
            label: e.label ?? "",
          }),
        );
      }
      // Cards + edges + rev bump in ONE batch (fix 267), behind
      // the atomic capacity guard (fix 275).
      statements.push(touchBoardStatement(ctx, args.boardId));
      // #503 audit row lands in the same batch as the clone.
      statements.push(logActivityStatement(ctx, args.boardId, "批量复制", `复制了 ${created.length} 张卡`));
      await batchWithBoardCapacity(
        ctx, args.boardId, args.nodes.length, createdEdges.length,
        statements);
      if (droppedBlobKeys > 0) {
        await recordOps(ctx, "conflict", "blob", "cloneNodes", args.boardId,
          `clone dropped ${droppedBlobKeys} foreign blob keys`);
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        nodes: await Promise.all(created.map((r) => nodeToOut(ctx, r))),
        edges: createdEdges,
      };
    },
  }),

  insertNodeOnEdge: defineAction({
    description:
      "在一条连线中间插入新卡片：建卡、删旧线、连两条新线一次完成，不会留下断线。",
    request: z.object({
      boardId: idSchema,
      edgeId: idSchema,
      kind: kindSchema,
      title: titleDefaultSchema,
      x: coordSchema,
      y: coordSchema,
      w: cardWidthSchema,
      h: cardHeightSchema,
      color: z.string().max(20).default("orange"),
      data: dataInSchema.default({}),
    }),
    // removedEdgeId + the two new edges ride along so the
    // client patches locally instead of refetching (151).
    response: z.object({
      node: nodeOut,
      removedEdgeId: z.number(),
      edges: z.array(edgeOut),
    }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const [edge] = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.id, args.edgeId))
        .limit(1);
      if (!edge || edge.boardId !== args.boardId) {
        throw new Error("这条连线不存在了，可能已被删除。");
      }
      await assertBoardCapacity(ctx, args.boardId, 1, 1);
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop = siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1;
      const nodeId = await nextNodeId(ctx);
      const edgeId = await nextEdgeId(ctx);
      const now = new Date();
      const data = JSON.stringify(stripServerOwnedData(args.data));
      await batchWithBoardCapacity(ctx, args.boardId, 1, 1, [
        db.insert(schema.nodes).values({
          id: nodeId,
          boardId: args.boardId,
          kind: args.kind,
          title: args.title,
          x: args.x,
          y: args.y,
          w: args.w,
          h: args.h,
          z: zTop,
          color: args.color,
          data,
        }),
        db.delete(schema.edges).where(eq(schema.edges.id, args.edgeId)),
        db.insert(schema.edges).values({
          id: edgeId,
          boardId: args.boardId,
          fromId: edge.fromId,
          toId: nodeId,
          label: edge.label ?? "",
        }),
        db.insert(schema.edges).values({
          id: edgeId + 1,
          boardId: args.boardId,
          fromId: nodeId,
          toId: edge.toId,
          label: "",
        }),
        touchBoardStatement(ctx, args.boardId),
      ]);
      await logActivity(
        ctx,
        args.boardId,
        "连线插入",
        `在连线中间插入${KIND_LABELS[args.kind] ?? "卡片"}「${args.title || "未命名"}」`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        node: await nodeToOut(ctx, {
          id: nodeId, boardId: args.boardId, kind: args.kind,
          title: args.title, x: args.x, y: args.y, w: args.w, h: args.h,
          z: zTop, color: args.color, data,
          imageBlobKey: null, thumbBlobKey: null,
          createdAt: now, updatedAt: now,
        }),
        removedEdgeId: args.edgeId,
        edges: [
          { id: edgeId, fromId: edge.fromId, toId: nodeId, label: edge.label ?? "" },
          { id: edgeId + 1, fromId: nodeId, toId: edge.toId, label: "" },
        ],
      };
    },
  }),
};

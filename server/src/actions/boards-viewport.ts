// Viewport slice reads (review #420/#440 split from boards.ts):
// pan-incremental paging + cold-start recent-first slice.
import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, count, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import * as schema from "../schema";
import { coordSchema, BOARD_GONE_MSG, BOARD_BUSY_MSG } from "../core";
import { nodeOut, edgeOut, nodesToOut, MAX_BOARD_EDGES } from "../shared";
import { idSchema } from "../validation";

const BOARD_GONE = BOARD_GONE_MSG;

export const boardViewportActions = {
  getBoardViewport: defineAction({
    description:
      "按世界坐标范围分页读取画布一角的卡片与连线（平移增量同步用；整板读取仍走 getBoard）。",
    request: z.object({
      boardId: idSchema,
      minX: coordSchema,
      minY: coordSchema,
      maxX: coordSchema,
      maxY: coordSchema,
      limit: z.number().int().min(1).max(1000).default(500),
      offset: z.number().int().min(0).max(100000).default(0),
      // Review14 #467: edges already delivered by earlier pages
      // of the same rect, so paging does not re-query/re-send
      // the same incident edge set on every page.
      excludeEdgeIds: z.array(idSchema).max(MAX_BOARD_EDGES).default([]),
      // Review #440: cold-start slice-first pages by recency so
      // the first paint shows the cards the user last touched,
      // not the lowest-z corner of a big board. Pan-incremental
      // paging keeps z order (stable reconcile pages).
      recentFirst: z.boolean().default(false),
    }).refine((v) => v.minX <= v.maxX && v.minY <= v.maxY),
    response: z.object({
      nodes: z.array(nodeOut),
      // Edges incident to this page's cards (either endpoint),
      // so a merged slice never references a card the client
      // has not seen in some page of the same rect.
      edges: z.array(edgeOut),
      rev: z.number(),
      // Cards intersecting the rect (all pages) vs board totals:
      // the client pages until offset+nodes reaches totalInRect
      // before it may treat absence as deletion (reconcile).
      totalInRect: z.number(),
      totalNodes: z.number(),
      totalEdges: z.number(),
      // Review14 #467: incident-edge completeness for THIS page
      // (after excludeEdgeIds). edgesTruncated=true means the
      // client must not reconcile-delete edges absent here.
      totalIncidentEdges: z.number(),
      edgesTruncated: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const inRect = and(
        eq(schema.nodes.boardId, args.boardId),
        lt(schema.nodes.x, args.maxX),
        gt(sql`${schema.nodes.x} + ${schema.nodes.w}`, args.minX),
        lt(schema.nodes.y, args.maxY),
        gt(sql`${schema.nodes.y} + ${schema.nodes.h}`, args.minY),
      );
      // #530 rev sandwich: rev before and after the slice reads;
      // a concurrent edit retries instead of returning a slice
      // whose rev does not describe its rows (reconcile would
      // treat absence as deletion at the wrong rev).
      for (let attempt = 0; ; attempt++) {
      const [revBefore] = await db.select({ rev: schema.boards.rev })
        .from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
      if (!revBefore) throw new Error(BOARD_GONE);
      const [[rectTotal], [nodeTotal], [edgeTotal], nodeRows, [boardRow]] =
        await Promise.all([
          db.select({ n: count() }).from(schema.nodes).where(inRect),
          db.select({ n: count() }).from(schema.nodes)
            .where(eq(schema.nodes.boardId, args.boardId)),
          db.select({ n: count() }).from(schema.edges)
            .where(eq(schema.edges.boardId, args.boardId)),
          db.select().from(schema.nodes).where(inRect)
            .orderBy(...(args.recentFirst
              ? [desc(schema.nodes.updatedAt), desc(schema.nodes.id)]
              : [asc(schema.nodes.z), asc(schema.nodes.id)]))
            .limit(args.limit ?? 500).offset(args.offset ?? 0),
          db.select({ rev: schema.boards.rev }).from(schema.boards)
            .where(eq(schema.boards.id, args.boardId)).limit(1),
        ]);
      if (!boardRow) {
        throw new Error(BOARD_GONE);
      }
      // #505 byte cap per chunk: a page of fat cards (layers/uiDesign
      // JSON) must not blow the response; client pages by offset.
      const BYTE_CAP = 2_000_000;
      let bytes = 0; let cut = nodeRows.length;
      for (let i = 0; i < nodeRows.length; i++) {
        bytes += (nodeRows[i]?.data.length ?? 0) + 400;
        if (bytes > BYTE_CAP && i > 0) { cut = i; break; }
      }
      const pageRows = nodeRows.slice(0, cut);
      const pageIds = pageRows.map((n) => n.id);
      const excludeEdgeIds = args.excludeEdgeIds ?? [];
      const incidentWhere = and(
        eq(schema.edges.boardId, args.boardId),
        or(
          inArray(schema.edges.fromId, pageIds),
          inArray(schema.edges.toId, pageIds),
        ),
        ...(excludeEdgeIds.length > 0
          ? [sql`${schema.edges.id} NOT IN (${sql.join(excludeEdgeIds.map((id) => sql`${id}`), sql`, `)})`]
          : []),
      );
      // Edge cap tightened to the page (review14 #467): a
      // 500-card page no longer pulls the whole 10000-edge set;
      // truncation is reported, never silent.
      const edgeLimit = Math.min(
        MAX_BOARD_EDGES, Math.max(1000, pageIds.length * 4));
      const [edgeRows, incidentTotal] = pageIds.length === 0
        ? [[], 0] as const
        : await Promise.all([
            db.select().from(schema.edges).where(incidentWhere)
              .orderBy(asc(schema.edges.id)).limit(edgeLimit),
            db.select({ n: count() }).from(schema.edges)
              .where(incidentWhere)
              .then((rows) => rows[0]?.n ?? 0),
          ]);
      const [revAfter] = await db.select({ rev: schema.boards.rev })
        .from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
      if (!boardRow || !revAfter || revAfter.rev !== revBefore.rev) {
        if (attempt >= 2) throw new Error(BOARD_BUSY_MSG);
        continue;
      }
      return {
        nodes: await nodesToOut(ctx, pageRows),
        edges: edgeRows.map((e) => ({
          id: e.id,
          fromId: e.fromId,
          toId: e.toId,
          label: e.label ?? "",
        })),
        rev: boardRow.rev,
        totalInRect: rectTotal?.n ?? nodeRows.length,
        totalNodes: nodeTotal?.n ?? nodeRows.length,
        totalEdges: edgeTotal?.n ?? edgeRows.length,
        totalIncidentEdges: incidentTotal,
        edgesTruncated: incidentTotal > edgeRows.length,
      };
      }
    },
  }),};

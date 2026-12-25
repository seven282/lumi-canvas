// Node separation actions (v1.7.15): retarget a typed flow
// link, and the idempotent stock-board separation migration.
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampData, defaultEdgeLabel, parseData } from "../core";
import { FLOW_ROLE_LABEL, flowLinkError, isLegalFlowLink, planSeparation } from "../node-flow";
import { assertBoardCapacity, assertBoardExists, batchWithBoardCapacity, getNodeRow, logActivity, nextEdgeId, nextNodeId, touchBoardStatement } from "../shared";
import { idSchema } from "../validation";

type SeparationCounts = {
  nodesBefore: number; edgesBefore: number;
  nodesAfter: number; edgesAfter: number;
  promptCardsCreated: number; edgesCreated: number;
};

async function separateBoard(ctx: Ctx, boardId: number): Promise<SeparationCounts> {
  await assertBoardExists(ctx, boardId);
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.nodes)
    .where(eq(schema.nodes.boardId, boardId));
  const edgeRows = await db.select().from(schema.edges)
    .where(eq(schema.edges.boardId, boardId));
  const plan = planSeparation(
    rows.map((r) => ({
      id: r.id, kind: r.kind, title: r.title,
      x: r.x, y: r.y, w: r.w, data: parseData(r.data),
    })),
    edgeRows,
  );
  const counts = {
    nodesBefore: rows.length, edgesBefore: edgeRows.length,
    nodesAfter: rows.length + plan.promptNodes.length,
    edgesAfter: edgeRows.length + plan.promptNodes.length +
      plan.edges.length,
    promptCardsCreated: plan.promptNodes.length,
    edgesCreated: plan.promptNodes.length + plan.edges.length,
  };
  if (plan.promptNodes.length === 0 && plan.edges.length === 0) {
    return counts;
  }
  await assertBoardCapacity(ctx, boardId,
    plan.promptNodes.length, counts.edgesCreated);
  const now = new Date();
  const zTop = rows.reduce((m, r) => Math.max(m, r.z), 0);
  const statements: BatchItem<"sqlite">[] = [];
  let nextNode = await nextNodeId(ctx);
  let nextEdge = await nextEdgeId(ctx);
  for (const [i, spec] of plan.promptNodes.entries()) {
    const promptId = nextNode++;
    statements.push(db.insert(schema.nodes).values({
      id: promptId, boardId: boardId, kind: "prompt" as const,
      title: spec.title.slice(0, 120), x: spec.x, y: spec.y,
      w: 280, h: 250, z: zTop + i + 1, color: "blue",
      data: JSON.stringify(clampData(spec.data)),
      createdAt: now, updatedAt: now,
    }) as BatchItem<"sqlite">);
    statements.push(db.insert(schema.edges).values({
      id: nextEdge++, boardId: boardId,
      fromId: promptId, toId: spec.forNodeId, label: FLOW_ROLE_LABEL.prompt,
    }) as BatchItem<"sqlite">);
    const owner = rows.find((r) => r.id === spec.forNodeId);
    if (owner) {
      statements.push(db.update(schema.nodes).set({
        data: JSON.stringify(clampData({
          ...parseData(owner.data),
          promptNodeId: String(promptId),
        })),
        updatedAt: now,
      }).where(eq(schema.nodes.id, owner.id)) as BatchItem<"sqlite">);
    }
  }
  for (const spec of plan.edges) {
    statements.push(db.insert(schema.edges).values({
      id: nextEdge++, boardId: boardId,
      fromId: spec.fromId, toId: spec.toId, label: spec.label,
    }) as BatchItem<"sqlite">);
  }
  statements.push(touchBoardStatement(ctx, boardId) as BatchItem<"sqlite">);
  await batchWithBoardCapacity(ctx, boardId,
    plan.promptNodes.length, counts.edgesCreated, statements);
  await logActivity(ctx, boardId, "node-separation",
    `+${counts.promptCardsCreated} prompt cards, +${counts.edgesCreated} links`);
  ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
  return counts;
}

const separationResponse = z.object({
  ok: z.literal(true),
  nodesBefore: z.number(), edgesBefore: z.number(),
  nodesAfter: z.number(), edgesAfter: z.number(),
  promptCardsCreated: z.number(), edgesCreated: z.number(),
});

export const nodeFlowActions = {
  retargetEdge: defineAction({
    description: "Retarget a link to another card (tap the link, pick a new target; direction stays type-checked).",
    request: z.object({ id: idSchema, toId: idSchema }),
    response: z.object({
      ok: z.literal(true),
      edge: z.object({
        id: z.number(), fromId: z.number(), toId: z.number(),
        label: z.string(),
      }),
    }),
    async handler(ctx, args): Promise<{
      ok: true;
      edge: { id: number; fromId: number; toId: number; label: string };
    }> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges)
        .where(eq(schema.edges.id, args.id)).limit(1);
      if (!edge) throw new Error("edge:gone");
      if (edge.fromId === args.toId) throw new Error("edge:self");
      const from = await getNodeRow(ctx, edge.fromId);
      const to = await getNodeRow(ctx, args.toId);
      if (to.boardId !== edge.boardId) throw new Error("edge:cross-board");
      if (!isLegalFlowLink(from.kind, parseData(from.data), to.kind, parseData(to.data))) {
        throw new Error(flowLinkError(from.kind, parseData(from.data), to.kind, parseData(to.data)));
      }
      const siblings = await db.select().from(schema.edges)
        .where(eq(schema.edges.boardId, edge.boardId));
      const dup = siblings.find((e) => e.id !== edge.id &&
        ((e.fromId === edge.fromId && e.toId === args.toId) ||
          (e.fromId === args.toId && e.toId === edge.fromId)));
      if (dup) throw new Error("edge:dup");
      const label = defaultEdgeLabel(from.kind, to.kind) || edge.label;
      const [, updated] = await db.batch([
        db.update(schema.boards)
          .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
          .where(and(
            eq(schema.boards.id, edge.boardId),
            sql`EXISTS (SELECT 1 FROM edges WHERE id = ${args.id})`,
          )),
        db.update(schema.edges).set({ toId: args.toId, label })
          .where(eq(schema.edges.id, args.id))
          .returning({ id: schema.edges.id }),
      ]);
      if (updated.length === 0) {
        throw new Error("edge:gone");
      }
      await logActivity(ctx, edge.boardId, "retarget-edge", `${from.title} -> ${to.title}`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        ok: true,
        edge: { id: edge.id, fromId: edge.fromId, toId: args.toId, label },
      };
    },
  }),
  separatePromptNodes: defineAction({
    description: "Node-separation migration for one board: extract embedded prompts into prompt cards, auto-link prompt/subject to shots and clips to the final; idempotent, returns node/edge counts before and after.",
    request: z.object({ boardId: idSchema }),
    response: separationResponse,
    async handler(ctx, args): Promise<{ ok: true } & SeparationCounts> {
      return { ok: true, ...(await separateBoard(ctx, args.boardId)) };
    },
  }),
  separateAllPromptNodes: defineAction({
    description: "Node-separation migration for every board at once (stock projects); idempotent, returns summed node/edge counts before and after.",
    request: z.object({}),
    response: separationResponse,
    async handler(ctx): Promise<{ ok: true } & SeparationCounts> {
      const boards = await ctx.db<typeof schema>().select({ id: schema.boards.id }).from(schema.boards);
      const total: SeparationCounts = { nodesBefore: 0, edgesBefore: 0, nodesAfter: 0, edgesAfter: 0, promptCardsCreated: 0, edgesCreated: 0 };
      for (const b of boards) {
        const c = await separateBoard(ctx, b.id);
        for (const k of Object.keys(total) as (keyof SeparationCounts)[]) total[k] += c[k];
      }
      return { ok: true, ...total };
    },
  }),
};

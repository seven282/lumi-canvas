// Node-separation integration cases (v1.7.15), registered
// from tests/integration.test.ts (action-coverage counter).
import { describe, expect, test } from "bun:test";
import { Actions } from "../server/src/actions";

import type { AnyAction } from "./action-call";
type Deps = {
  call: <R>(action: AnyAction<R>, ctx: unknown, args: unknown) => Promise<R>;
  makeCtx: () => unknown;
};

export function registerNodeFlowCases({ call, makeCtx }: Deps) {
describe("integration: node separation (v1.7.15)", () => {
  test("separatePromptNodes migrates idempotently; typed links + retarget", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "节点分离" });
    const mk = (kind: string, title: string, x: number, data: Record<string, string>) =>
      call(Actions.createNode, ctx, { boardId, kind, title, x, y: 0, w: 300, h: 300, color: "orange", data });
    const subject = await mk("subject", "主体", 0, { prompt: "deer" });
    const shot = await mk("shot", "分镜1", 800, { prompt: "jump", importedVideoUrl: "clip.mp4", genFinalFilm: "成片" });
    const fin = await mk("shot", "成片", 1600, { shotRole: "final", importedVideoUrl: "final.mp4" });
    const r = await call(Actions.separatePromptNodes, ctx, { boardId });
    expect([r.nodesBefore, r.edgesBefore]).toEqual([3, 0]);
    expect(r.promptCardsCreated).toBe(2);
    expect(r.nodesAfter).toBe(5);
    expect(r.edgesAfter).toBe(4); // 2 prompt + subject->shot + shot->final
    const again = await call(Actions.separatePromptNodes, ctx, { boardId });
    expect([again.promptCardsCreated, again.edgesCreated]).toEqual([0, 0]);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes.filter((n) => n.kind === "prompt").length).toBe(2);
    expect(board.edges.length).toBe(4);
    // Illegal direction: final -> shot rejected bilingually.
    await expect(call(Actions.createEdge, ctx, {
      boardId, fromId: fin.node.id, toId: shot.node.id,
    })).rejects.toThrow(/Invalid link direction/);
    // Retarget subject->shot onto the final is illegal; onto a
    // fresh still is fine.
    const still = await mk("image", "分镜图", 2400, {});
    const subjEdge = board.edges.find((e) => e.fromId === subject.node.id);
    if (!subjEdge) throw new Error("subject edge missing");
    await expect(call(Actions.retargetEdge, ctx, {
      id: subjEdge.id, toId: fin.node.id,
    })).rejects.toThrow(/Invalid link direction/);
    const moved = await call(Actions.retargetEdge, ctx, {
      id: subjEdge.id, toId: still.node.id,
    });
    expect(moved.edge.toId).toBe(still.node.id);
    const all = await call(Actions.separateAllPromptNodes, ctx, {});
    expect(all.promptCardsCreated).toBe(0); // already separated
  });
});
}

// v1.7.15 node separation: five pipeline roles, typed flow
// links with bilingual rejection, idempotent stock migration
// plan, generation upstream inheritance.
import { describe, expect, test } from "bun:test";
import {
  flowLinkError, flowRoleOf, inheritedFlowSources,
  isLegalFlowLink, planSeparation, type FlowNode,
} from "../server/src/node-flow";

const node = (p: Partial<FlowNode> & { id: number; kind: string }): FlowNode => ({
  title: `卡${p.id}`, x: p.id * 400, y: 0, w: 300, data: {}, ...p,
});

describe("五类节点角色 flowRoleOf", () => {
  test("提示词/主体/图片/视频/成片分类", () => {
    expect(flowRoleOf("prompt", {})).toBe("prompt");
    expect(flowRoleOf("subject", {})).toBe("subject");
    expect(flowRoleOf("character", {})).toBe("subject");
    expect(flowRoleOf("image", {})).toBe("image");
    expect(flowRoleOf("shot", {})).toBe("image");
    expect(flowRoleOf("shot", { genVideoKey: "gen-video/x.mp4" })).toBe("video");
    expect(flowRoleOf("shot", { importedVideoUrl: "u" })).toBe("video");
    expect(flowRoleOf("shot", { shotRole: "final" })).toBe("final");
    expect(flowRoleOf("shot", { finalFilm: "1", genVideoKey: "k" })).toBe("final");
    expect(flowRoleOf("note", {})).toBe("other");
    expect(flowRoleOf("audio", {})).toBe("other");
  });
});

describe("手动连线类型校验", () => {
  test("合法流向通过", () => {
    expect(isLegalFlowLink("prompt", {}, "shot", {})).toBe(true);
    expect(isLegalFlowLink("prompt", {}, "subject", {})).toBe(true);
    expect(isLegalFlowLink("subject", {}, "shot", { genVideoKey: "k" })).toBe(true);
    expect(isLegalFlowLink("image", {}, "shot", { genVideoKey: "k" })).toBe(true);
    expect(isLegalFlowLink("image", {}, "image", {})).toBe(true);
    expect(isLegalFlowLink("shot", { genVideoKey: "k" }, "shot", { shotRole: "final" })).toBe(true);
  });
  test("非法方向拒绝，批注类自由连", () => {
    expect(isLegalFlowLink("shot", { genVideoKey: "k" }, "prompt", {})).toBe(false);
    expect(isLegalFlowLink("shot", { shotRole: "final" }, "image", {})).toBe(false);
    expect(isLegalFlowLink("image", {}, "prompt", {})).toBe(false);
    expect(isLegalFlowLink("prompt", {}, "prompt", {})).toBe(false);
    expect(isLegalFlowLink("subject", {}, "subject", {})).toBe(false);
    expect(isLegalFlowLink("comment", {}, "shot", {})).toBe(true);
    expect(isLegalFlowLink("shot", {}, "audio", {})).toBe(true);
  });
  test("双语拒绝文案点名角色与合法流向", () => {
    const msg = flowLinkError("shot", { genVideoKey: "k" }, "prompt", {});
    expect(msg).toContain("视频片段 → 提示词");
    expect(msg).toContain("Invalid link direction");
    expect(msg).toContain("final film");
  });
});

describe("存量迁移 planSeparation", () => {
  const board = () => [
    node({ id: 1, kind: "subject", title: "主体", data: { prompt: "deer prompt", negative: "long arms" } }),
    node({ id: 2, kind: "shot", title: "分镜1", data: { prompt: "shot prompt", genVideoKey: "k1", genFinalFilm: "成片" } }),
    node({ id: 3, kind: "shot", title: "成片", data: { shotRole: "final", genVideoKey: "kf" } }),
    node({ id: 4, kind: "image", title: "生成图", data: { prompt: "provenance", generatedFrom: "2" } }),
    node({ id: 5, kind: "shot", title: "分镜2", data: {} }),
  ];
  test("抽提示词成卡、主体→分镜、片段→成片，生成图不抽", () => {
    const plan = planSeparation(board(), []);
    expect(plan.promptNodes.map((p) => p.forNodeId)).toEqual([1, 2]);
    expect(plan.promptNodes[0]?.data.negative).toBe("long arms");
    expect(plan.promptNodes[0]?.x).toBeLessThan(400);
    expect(plan.edges).toContainEqual({ fromId: 1, toId: 2, label: "主体" });
    expect(plan.edges).toContainEqual({ fromId: 1, toId: 5, label: "主体" });
    expect(plan.edges).toContainEqual({ fromId: 2, toId: 3, label: "成片" });
  });
  test("幂等：迁移后重跑计划为空", () => {
    const nodes = board();
    nodes[0]!.data.promptNodeId = "10";
    nodes[1]!.data.promptNodeId = "11";
    nodes.push(node({ id: 10, kind: "prompt", data: { prompt: "deer prompt" } }));
    nodes.push(node({ id: 11, kind: "prompt", data: { prompt: "shot prompt" } }));
    const edges = [
      { fromId: 10, toId: 1 }, { fromId: 11, toId: 2 },
      { fromId: 1, toId: 2 }, { fromId: 1, toId: 5 },
      { fromId: 2, toId: 3 },
    ];
    const plan = planSeparation(nodes, edges);
    expect(plan.promptNodes).toEqual([]);
    expect(plan.edges).toEqual([]);
  });
  test("孤提示词卡连到无提示词来源的分镜；多张则不猜", () => {
    const nodes = [
      node({ id: 1, kind: "prompt", data: { text: "unified" } }),
      node({ id: 2, kind: "shot", data: { genVideoKey: "k" } }),
      node({ id: 3, kind: "shot", data: { prompt: "own" } }),
    ];
    const plan = planSeparation(nodes, []);
    expect(plan.edges).toContainEqual({ fromId: 1, toId: 2, label: "提示词" });
    expect(plan.edges.some((e) => e.fromId === 1 && e.toId === 3)).toBe(false);
    const two = [...nodes, node({ id: 4, kind: "prompt", data: { prompt: "other" } })];
    expect(planSeparation(two, []).edges
      .some((e) => e.label === "提示词" && e.toId === 2)).toBe(false);
  });
  test("成片同名多张不猜、空提示词不抽", () => {
    const nodes = [
      node({ id: 1, kind: "shot", data: { genVideoKey: "k", genFinalFilm: "成片", prompt: "  " } }),
      node({ id: 2, kind: "shot", title: "成片", data: { shotRole: "final" } }),
      node({ id: 3, kind: "shot", title: "成片", data: { shotRole: "final" } }),
    ];
    const plan = planSeparation(nodes, []);
    expect(plan.promptNodes).toEqual([]);
    expect(plan.edges).toEqual([]);
  });
});

describe("生成继承上游 inheritedFlowSources", () => {
  test("提示词/主体上游继承，批注不继承", () => {
    const nodes = [
      node({ id: 1, kind: "prompt" }), node({ id: 2, kind: "subject" }),
      node({ id: 3, kind: "comment" }), node({ id: 4, kind: "shot" }),
    ];
    const edges = [
      { fromId: 1, toId: 4 }, { fromId: 2, toId: 4 },
      { fromId: 3, toId: 4 }, { fromId: 1, toId: 2 },
    ];
    expect(inheritedFlowSources(4, nodes, edges)).toEqual([
      { fromId: 1, label: "提示词" }, { fromId: 2, label: "主体" },
    ]);
    expect(inheritedFlowSources(99, nodes, edges)).toEqual([]);
  });
});

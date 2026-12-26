// v1.7.22 bounds dedup equivalence: snap/align/flip/frame/
// PNG-export/size-extend/edge-routing used to compute the
// same bounding box with four spread-map scans each; they
// now share the one-pass selectionBounds. Valid inputs must
// give identical results; empty/non-finite inputs fail
// readably instead of propagating Infinity/NaN.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { selectionBounds } from "../client/src/lib/zoom-selection";
import { alignCards, smartDistribute } from "../client/src/lib/layout-smart";
import { snapDelta } from "../client/src/lib/canvas-snap";
import { planFlip, type FlipCard } from "../client/src/lib/card-flip";
import { routeEdge } from "../client/src/lib/edge-routing";
import { batchStackPatches } from "../client/src/lib/canvas-appearance";
import { sizeExtendPlan, extendedFrame, SIZE_EXTEND_PRESETS } from "../client/src/lib/size-extend";
import { renderCanvasPng } from "../client/src/lib/canvas-png";

const rects = [
  { id: 1, x: -120.5, y: 33, w: 90, h: 41 },
  { id: 2, x: 55, y: -80, w: 130, h: 200 },
  { id: 3, x: 400, y: 90, w: 100, h: 50 },
];

describe("v1.7.22 包围盒单源等价", () => {
  test("selectionBounds 与四趟 spread-map 一致", () => {
    const b = selectionBounds(rects);
    expect(b).toEqual({
      minX: Math.min(...rects.map((r) => r.x)),
      minY: Math.min(...rects.map((r) => r.y)),
      maxX: Math.max(...rects.map((r) => r.x + r.w)),
      maxY: Math.max(...rects.map((r) => r.y + r.h)),
    });
    expect(selectionBounds([])).toBeNull();
    expect(selectionBounds([{ x: NaN, y: 0, w: 10, h: 10 }])).toBeNull();
  });

  test("alignCards 参考盒不变；全非有限时原地不动", () => {
    const left = alignCards(rects, "left");
    expect(left.map((u) => u.x)).toEqual(rects.map(() => Math.round(-120.5)));
    const both = alignCards(rects, "center-both");
    const cx = (-120.5 + 500) / 2;
    expect(both[0]?.x).toBe(Math.round(cx - 45));
    const nan = alignCards(
      [{ id: 1, x: NaN, y: 0, w: 10, h: 10 }, { id: 2, x: Infinity, y: 0, w: 10, h: 10 }],
      "left",
    );
    expect(nan[1]?.x).toBe(Infinity);
    const smart = smartDistribute(rects, 24);
    expect(smart).toHaveLength(3);
    expect(Math.min(...smart.map((u) => u.x))).toBe(Math.round(-120.5));
  });

  test("snapDelta 包围盒锚点不变；空/非有限拖拽原样返回", () => {
    const drag = {
      dragIds: [1],
      startPositions: { 1: { x: 0, y: 0, w: 100, h: 80 } },
      startViewport: { k: 1 },
      gap: 24,
    };
    const snapped = snapDelta(
      [{ id: 2, x: 204, y: 0, w: 100, h: 80 }],
      [],
      drag,
      100,
      0,
    );
    // Moving right edge 200 aligns to neighbour left 204.
    expect(snapped.dx).toBe(104);
    expect(snapped.guideX).toBe(204);
    const empty = snapDelta([], [], { ...drag, startPositions: {} }, 7, 9);
    expect([empty.dx, empty.dy, empty.measures.length]).toEqual([7, 9, 0]);
    const nan = snapDelta([], [], {
      ...drag,
      startPositions: { 1: { x: NaN, y: 0, w: 100, h: 80 } },
    }, 7, 9);
    expect([nan.dx, nan.dy]).toEqual([7, 9]);
  });

  test("planFlip 多选中心不变", () => {
    const cards: FlipCard[] = [
      { id: 1, kind: "image", x: 0, y: 0, w: 100, h: 80, data: {} },
      { id: 2, kind: "image", x: 300, y: 0, w: 100, h: 80, data: {} },
    ];
    const plan = planFlip(cards, "h");
    expect(plan.updates.map((u) => u.x)).toEqual([300, 0]);
    expect(plan.flipped).toBe(2);
  });

  test("routeEdge 绕障上下界不变", () => {
    const routed = routeEdge(
      { x: 0, y: 100, w: 100, h: 80 },
      { x: 500, y: 100, w: 100, h: 80 },
      [{ x: 250, y: 90, w: 100, h: 100 }],
    );
    expect(routed.avoided).toBe(1);
    expect(routed.midY).not.toBe(140);
  });

  test("batchStackPatches 置顶/置底与已到位不变", () => {
    const all = [{ id: 1, z: 5 }, { id: 2, z: 9 }, { id: 3, z: 7 }];
    expect(batchStackPatches(all, [{ id: 1, z: 5 }], "front"))
      .toEqual([{ id: 1, z: 10 }]);
    expect(batchStackPatches(all, [{ id: 2, z: 9 }], "front")).toEqual([]);
    expect(batchStackPatches(all, [{ id: 2, z: 9 }], "back"))
      .toEqual([{ id: 2, z: 4 }]);
    expect(batchStackPatches(all, [{ id: 1, z: 5 }], "back")).toEqual([]);
    expect(batchStackPatches(all, [], "front")).toEqual([]);
  });

  test("sizeExtendPlan 起点与帧矩阵不变", () => {
    const sources = [
      { id: 1, title: "A", x: 0, y: 10, w: 300, h: 400, color: "orange", data: {} },
      { id: 2, title: "B", x: 400, y: -20, w: 200, h: 200, color: "blue", data: {} },
    ];
    const plan = sizeExtendPlan(sources, ["square", "douyin"]);
    expect(plan).toHaveLength(4);
    expect(plan[0]?.x).toBe(600 + 72);
    expect(plan[0]?.y).toBe(-20);
    const preset = SIZE_EXTEND_PRESETS.find((p) => p.key === "square");
    if (!preset) throw new Error("preset missing");
    const frame = extendedFrame(sources[0] as { w: number; h: number }, preset);
    expect([plan[0]?.w, plan[0]?.h]).toEqual([frame.w, frame.h]);
    // Second row starts below the first row's tallest frame + gap.
    expect(plan[2]?.y).toBeGreaterThan(plan[0]?.y ?? 0);
  });

  test("renderCanvasPng 空画布可读报错（不产 Infinity 画布）", async () => {
    await expect(renderCanvasPng("x", [], [])).rejects.toThrow("画布为空");
  });

  test("源码守卫：六处不再四趟 spread-map 求包围盒", () => {
    for (const file of [
      "client/src/lib/canvas-snap.ts",
      "client/src/lib/layout-smart.ts",
      "client/src/lib/card-flip.ts",
      "client/src/lib/canvas-png.ts",
      "client/src/lib/edge-routing.ts",
      "client/src/lib/size-extend.ts",
      "client/src/hooks/useLibraryActions.ts",
    ]) {
      const src = read(file);
      expect(src).toContain("selectionBounds");
      expect(src).not.toMatch(/Math\.(min|max)\(\.\.\.\w+\.map\(\(\w+\) => \w+\.(x|y)/);
    }
    const appearance = read("client/src/lib/canvas-appearance.ts");
    expect(appearance).not.toMatch(/Math\.(min|max)\(\.\.\./);
  });
});

// 大板全量视口化: first screen = viewport slice only, pan
// increments, far-card eviction, whole-board pull plan,
// cancellation + rev race, perf metrics.
import { describe, expect, test } from "bun:test";
import {
  evictFarNodes, fetchViewportSlice, getViewportPerf, mergeViewportSlice,
  recordViewportPerf, sliceToBoardData, visibleWorldRect,
  wholePullPlan, type ViewportSlice,
} from "../client/src/lib/viewport-merge";
import type { BoardData, CanvasNode } from "../client/src/lib/types";

function node(partial: Partial<CanvasNode>): CanvasNode {
  return {
    id: 0, kind: "note", title: "", x: 0, y: 0, w: 100, h: 80, z: 0,
    color: "", data: {}, imageUrl: null, thumbUrl: null,
    createdAt: "", updatedAt: "", ...partial,
  } as CanvasNode;
}
function slice(partial: Partial<ViewportSlice>): ViewportSlice {
  return {
    nodes: [], edges: [], rev: 1, totalInRect: 0, totalNodes: 0,
    totalEdges: 0, totalIncidentEdges: 0, edgesTruncated: false,
    ...partial,
  } as ViewportSlice;
}
const board = (nodes: CanvasNode[], edges: BoardData["edges"] = []): BoardData =>
  ({ nodes, edges, rev: 1, totalNodes: 5000, totalEdges: edges.length, truncated: true }) as BoardData;

describe("大板全量视口化", () => {
  test("首屏只请求视口内卡片：分页合并后 resident = 视口卡数，total 保留整板", async () => {
    const rect = visibleWorldRect({ x: 0, y: 0, k: 1 }, { w: 800, h: 600 });
    expect(rect.maxX - rect.minX).toBeGreaterThan(800);
    const inRect = [1, 2, 3].map((id) => node({ id, x: id * 10, y: 0 }));
    let requested = 0;
    const { slice: s, complete } = await fetchViewportSlice(async (offset) => {
      requested++;
      return slice({ nodes: inRect.slice(offset, offset + 2), totalInRect: 3, totalNodes: 5000, totalEdges: 0 });
    }, 2);
    expect(complete).toBe(true);
    expect(requested).toBe(2);
    const data = sliceToBoardData(s);
    expect(data.nodes.length).toBe(3);
    expect(data.totalNodes).toBe(5000);
    expect(data.truncated).toBe(true);
  });

  test("平移增量：新视口切片合并进 resident，不丢旧卡", async () => {
    const old = board([node({ id: 1, x: 0, y: 0 })]);
    const rect = { minX: 1000, minY: 0, maxX: 2000, maxY: 800 };
    const merged = mergeViewportSlice(old,
      slice({ nodes: [node({ id: 2, x: 1200, y: 0 })], totalInRect: 1, totalNodes: 5000 }),
      rect, true);
    expect(merged.nodes.map((n) => n.id).sort()).toEqual([1, 2]);
    expect(merged.totalNodes).toBe(5000);
  });

  test("离开视口淘汰：超上限丢远卡与悬空连线，keepIds 不丢，totals 不变", () => {
    const evictedBefore = getViewportPerf().evicted;
    const nodes = [
      ...Array.from({ length: 5 }, (_, i) => node({ id: i + 1, x: i * 10, y: 0 })),
      node({ id: 99, x: 100_000, y: 100_000 }),
      node({ id: 100, x: 200_000, y: 0 }),
    ];
    const data = board(nodes, [
      { id: 1, fromId: 1, toId: 99, label: "" },
      { id: 2, fromId: 1, toId: 2, label: "" },
    ]);
    const rect = { minX: 0, minY: 0, maxX: 800, maxY: 600 };
    const out = evictFarNodes(data, rect, new Set([100]), 6);
    expect(out.nodes.map((n) => n.id)).not.toContain(99);
    expect(out.nodes.map((n) => n.id)).toContain(100);
    expect(out.edges.map((e) => e.id)).toEqual([2]);
    expect(out.totalNodes).toBe(5000);
    expect(out.truncated).toBe(true);
    expect(getViewportPerf().evicted - evictedBefore).toBe(1);
    // Dense rect still respects cap, keepIds first.
    expect(evictFarNodes(data, rect, new Set([100]), 3).nodes.length).toBe(3);
    expect(evictFarNodes(data, rect, new Set([100]), 3).nodes.map((n) => n.id)).toContain(100);
    // Under cap: identity preserved.
    expect(evictFarNodes(data, rect, new Set(), 900)).toBe(data);
  });

  test("整板拉取计划：小板 resident / 大板分页 / 超上限明示", () => {
    expect(wholePullPlan(400)).toBe("resident");
    expect(wholePullPlan(401)).toBe("page");
    expect(wholePullPlan(10000)).toBe("page");
    expect(wholePullPlan(10001)).toBe("too-big");
  });

  test("取消：AbortSignal 在分页间中止，不回写", async () => {
    const ctrl = new AbortController();
    let calls = 0;
    await expect(fetchViewportSlice(async () => {
      calls++;
      ctrl.abort();
      return slice({ nodes: [node({ id: calls })], totalInRect: 99, totalNodes: 99 });
    }, 4, ctrl.signal)).rejects.toThrow("viewport-fetch-aborted");
    expect(calls).toBe(1);
  });

  test("竞态：分页中 rev 变化 => complete=false，缺失不作删除证据", async () => {
    let page = 0;
    const { complete } = await fetchViewportSlice(async (offset) => {
      page++;
      return slice({
        nodes: [node({ id: offset + 1 })], rev: page,
        totalInRect: 2, totalNodes: 2,
      });
    }, 2);
    expect(complete).toBe(false);
  });

  test("性能指标计数", () => {
    const before = getViewportPerf();
    recordViewportPerf({ firstScreenCards: 42, panCards: 7, cancels: 1 });
    const perf = getViewportPerf();
    expect(perf.firstScreenCards).toBe(42);
    expect(perf.panCards - before.panCards).toBe(7);
    expect(perf.cancels - before.cancels).toBe(1);
    recordViewportPerf({ firstScreenCards: 3 });
    expect(getViewportPerf().firstScreenCards).toBe(3);
  });
});

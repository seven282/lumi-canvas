// Viewport incremental sync (v1.6.55): reconcile consistency
// for the pan-settle merge — the anti-drift contract is that
// merging a complete rect makes the cached board agree with
// the server inside that rect, never touches cards outside
// it, never moves rev (undo CAS), and is identity-stable when
// nothing changed. Paging and the fetch gate are pure too.
import { describe, expect, test } from "bun:test";
import {
  fetchViewportSlice,
  mergeViewportSlice,
  nodeIntersectsRect,
  rectContains,
  shouldFetchViewport,
  visibleWorldRect,
  type ViewportSlice,
  type WorldRect,
} from "../client/src/lib/viewport-merge";
import type { BoardData, CanvasEdge, CanvasNode } from "../client/src/lib/types";

function node(patch: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "image", title: "卡", x: 0, y: 0,
    w: 200, h: 200, z: 1, color: "orange", data: {},
    imageUrl: null, thumbUrl: null, imageBlobKey: null,
    thumbBlobKey: null, updatedAt: "2026-12-21T00:00:00.000Z",
    ...patch,
  } as CanvasNode;
}
const edge = (id: number, fromId: number, toId: number, label = ""): CanvasEdge =>
  ({ id, fromId, toId, label }) as CanvasEdge;
const rect: WorldRect = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };
function board(nodes: CanvasNode[], edges: CanvasEdge[], patch: Partial<BoardData> = {}): BoardData {
  return {
    nodes, edges, rev: 7,
    totalNodes: nodes.length, totalEdges: edges.length,
    truncated: false, ...patch,
  } as BoardData;
}
function slice(nodes: CanvasNode[], edges: CanvasEdge[], patch: Partial<ViewportSlice> = {}): ViewportSlice {
  return {
    nodes, edges, rev: 9, totalInRect: nodes.length,
    totalNodes: nodes.length, totalEdges: edges.length, ...patch,
  } as ViewportSlice;
}

describe("visibleWorldRect / rectContains / nodeIntersectsRect", () => {
  test("screen rect maps to world and expands by margin", () => {
    const r = visibleWorldRect({ x: -100, y: 50, k: 2 }, { w: 800, h: 600 }, 0.5);
    // Visible world: x 50..450, y -25..275; margin 200/150.
    expect(r).toEqual({ minX: -150, minY: -175, maxX: 650, maxY: 425 });
    expect(rectContains(r, visibleWorldRect({ x: -100, y: 50, k: 2 }, { w: 800, h: 600 }, 0))).toBe(true);
    expect(rectContains(r, { minX: -152, minY: 0, maxX: 0, maxY: 0 })).toBe(false);
  });
  test("degenerate zoom falls back to k=1; intersection is edge-exclusive", () => {
    expect(visibleWorldRect({ x: 0, y: 0, k: 0 }, { w: 100, h: 100 }, 0).maxX).toBe(100);
    expect(nodeIntersectsRect(node({ x: 1000 }), rect)).toBe(false);
    expect(nodeIntersectsRect(node({ x: 999 }), rect)).toBe(true);
    expect(nodeIntersectsRect(node({ x: -200 }), rect)).toBe(false);
    expect(nodeIntersectsRect(node({ x: -199 }), rect)).toBe(true);
  });
});

describe("shouldFetchViewport 门控", () => {
  const base = {
    boardId: 1, lastBoardId: 1, lastRect: rect,
    visibleRect: { minX: 100, minY: 100, maxX: 500, maxY: 500 },
    panning: false, mutating: 0, online: true, boardLoaded: true,
    queuedEdits: 0, hasOverrides: false,
  };
  test("inside last rect: no fetch; panned out: fetch", () => {
    expect(shouldFetchViewport(base)).toBe(false);
    expect(shouldFetchViewport({
      ...base, visibleRect: { minX: 900, minY: 0, maxX: 1500, maxY: 500 },
    })).toBe(true);
    expect(shouldFetchViewport({ ...base, lastRect: null })).toBe(true);
    expect(shouldFetchViewport({ ...base, lastBoardId: 2 })).toBe(true);
  });
  test("local work in flight blocks the merge", () => {
    const out = { ...base, visibleRect: { minX: 900, minY: 0, maxX: 1500, maxY: 500 } };
    expect(shouldFetchViewport({ ...out, panning: true })).toBe(false);
    expect(shouldFetchViewport({ ...out, mutating: 1 })).toBe(false);
    expect(shouldFetchViewport({ ...out, queuedEdits: 1 })).toBe(false);
    expect(shouldFetchViewport({ ...out, hasOverrides: true })).toBe(false);
    expect(shouldFetchViewport({ ...out, online: false })).toBe(false);
    expect(shouldFetchViewport({ ...out, boardLoaded: false })).toBe(false);
    expect(shouldFetchViewport({ ...out, boardId: null })).toBe(false);
  });
});

describe("fetchViewportSlice 分页", () => {
  test("pages until totalInRect, dedupes incident edges, complete", async () => {
    const all = [node({ id: 1 }), node({ id: 2, x: 300 }), node({ id: 3, x: 600 })];
    const calls: number[] = [];
    const { slice: s, complete } = await fetchViewportSlice(async (offset) => {
      calls.push(offset);
      const page = all.slice(offset, offset + 2);
      return slice(page, [edge(10, 1, 2)], { totalInRect: 3 });
    }, 2);
    expect(calls).toEqual([0, 2]);
    expect(complete).toBe(true);
    expect(s.nodes.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(s.edges).toHaveLength(1);
  });
  test("page cap hit: incomplete, absence must not delete", async () => {
    const { slice: s, complete } = await fetchViewportSlice(
      async (offset) => slice([node({ id: offset + 1 })], [], { totalInRect: 99 }),
      1, 2,
    );
    expect(complete).toBe(false);
    expect(s.nodes).toHaveLength(2);
  });
  test("empty rect completes immediately", async () => {
    const { complete } = await fetchViewportSlice(
      async () => slice([], [], { totalInRect: 0 }), 500,
    );
    expect(complete).toBe(true);
  });
});

describe("mergeViewportSlice 对账", () => {
  test("unchanged slice returns the old object (no re-render churn)", () => {
    const a = node({ id: 1 });
    const old = board([a], []);
    const merged = mergeViewportSlice(old, slice([{ ...a }], []), rect, true);
    expect(merged).toBe(old);
  });
  test("cross-device edit upserts, rev never moves, identity kept for untouched", () => {
    const a = node({ id: 1 });
    const far = node({ id: 2, x: 5000, y: 5000 });
    const old = board([a, far], [edge(10, 1, 2)]);
    const edited = node({ id: 1, title: "改过", updatedAt: "2026-12-21T01:00:00.000Z" });
    const merged = mergeViewportSlice(
      old, slice([edited], [edge(10, 1, 2)], { totalNodes: 2, totalEdges: 1 }),
      rect, true,
    );
    expect(merged.nodes.find((n) => n.id === 1)?.title).toBe("改过");
    expect(merged.nodes.find((n) => n.id === 2)).toBe(far);
    expect(merged.rev).toBe(7);
    expect(merged.edges).toHaveLength(1);
  });
  test("complete slice: deleted/moved-out card in rect drops with its edges; outside untouched", () => {
    const a = node({ id: 1 });
    const gone = node({ id: 2, x: 300 });
    const far = node({ id: 3, x: 5000, y: 5000 });
    const old = board([a, gone, far], [edge(10, 1, 2), edge(11, 1, 3)]);
    const merged = mergeViewportSlice(
      old, slice([a], [edge(11, 1, 3)], { totalNodes: 2, totalEdges: 1 }),
      rect, true,
    );
    expect(merged.nodes.map((n) => n.id)).toEqual([1, 3]);
    expect(merged.edges.map((e) => e.id)).toEqual([11]);
    expect(merged.totalNodes).toBe(2);
  });
  test("incomplete slice never deletes (absence is just another page)", () => {
    const a = node({ id: 1 });
    const b = node({ id: 2, x: 300 });
    const old = board([a, b], [edge(10, 1, 2)]);
    const merged = mergeViewportSlice(
      old, slice([a], [], { totalInRect: 5, totalNodes: 2, totalEdges: 1 }),
      rect, false,
    );
    expect(merged.nodes.map((n) => n.id)).toEqual([1, 2]);
    expect(merged.edges).toHaveLength(1);
  });
  test("deleted edge between two slice cards drops; edge to outside card stays", () => {
    const a = node({ id: 1 });
    const b = node({ id: 2, x: 300 });
    const far = node({ id: 3, x: 5000, y: 5000 });
    const old = board([a, b, far], [edge(10, 1, 2), edge(11, 1, 3)]);
    const merged = mergeViewportSlice(
      old, slice([a, b], [edge(11, 1, 3)], { totalNodes: 3, totalEdges: 1 }),
      rect, true,
    );
    expect(merged.edges.map((e) => e.id)).toEqual([11]);
  });
  test("new card pages in past the cap; dangling slice edge is held back", () => {
    const a = node({ id: 1 });
    const old = board([a], [], { totalNodes: 3, truncated: true });
    const fresh = node({ id: 2, x: 300 });
    const merged = mergeViewportSlice(
      old,
      slice([a, fresh], [edge(10, 1, 2), edge(11, 2, 99)], { totalNodes: 3, totalEdges: 2 }),
      rect, true,
    );
    expect(merged.nodes.map((n) => n.id)).toEqual([1, 2]);
    expect(merged.edges.map((e) => e.id)).toEqual([10]);
    expect(merged.truncated).toBe(true);
    expect(merged.totalNodes).toBe(3);
  });
  test("reconcile is idempotent: merging the same slice twice is identity the second time", () => {
    const a = node({ id: 1 });
    const old = board([a], []);
    const s = slice([node({ id: 1, title: "新" }), node({ id: 2, x: 300 })], [edge(10, 1, 2)]);
    const once = mergeViewportSlice(old, s, rect, true);
    const twice = mergeViewportSlice(once, s, rect, true);
    expect(twice).toBe(once);
  });
});

// Review16 client-perf batch: #517 paged board fill caps/abort,
// #533 frame grid equivalence, #534 throttled export progress.
import { describe, expect, test } from "bun:test";
import {
  estimateNodesBytes, fetchBoardPaged, type ViewportSlice,
} from "../client/src/lib/viewport-merge";
import { frameMembers, frameMembersById } from "../client/src/lib/node-utils";
import { makeThrottledProgress } from "../client/src/lib/export-fetch";
import type { CanvasNode } from "../client/src/lib/types";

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

describe("#517 fetchBoardPaged", () => {
  test("pages by received rows, dedupes edges, complete at one rev", async () => {
    const all = [1, 2, 3, 4, 5].map((id) => node({ id }));
    const offsets: number[] = [];
    const { data, complete, capped } = await fetchBoardPaged(async (offset) => {
      offsets.push(offset);
      // Server byte-cap cut: page returns 2 rows though limit was 3.
      return slice({
        nodes: all.slice(offset, offset + 2),
        edges: offset === 0 ? [{ id: 9, fromId: 1, toId: 2, label: "" }] : [],
        totalInRect: 5, totalNodes: 5, totalEdges: 1,
      });
    });
    expect(offsets).toEqual([0, 2, 4]);
    expect(data.nodes.map((n) => n.id)).toEqual([1, 2, 3, 4, 5]);
    expect(complete).toBe(true);
    expect(capped).toBe(false);
    expect(data.truncated).toBe(false);
  });

  test("node cap stops before paging; byte cap stops mid-fill", async () => {
    let calls = 0;
    const cappedNodes = await fetchBoardPaged(async () => {
      calls++;
      return slice({ nodes: [node({ id: 1 })], totalInRect: 9000, totalNodes: 9000 });
    }, { maxNodes: 3000 });
    expect(cappedNodes.capped).toBe(true);
    expect(cappedNodes.complete).toBe(false);
    expect(cappedNodes.data.truncated).toBe(true);
    expect(calls).toBe(1);

    const fat = node({ id: 1, data: { body: "x".repeat(5000) } });
    expect(estimateNodesBytes([fat])).toBeGreaterThan(5000);
    const cappedBytes = await fetchBoardPaged(async () =>
      slice({ nodes: [fat], totalInRect: 10, totalNodes: 10 }),
    { maxBytes: 1000 });
    expect(cappedBytes.capped).toBe(true);
  });

  test("rev move mid-fill is incomplete, abort throws between pages", async () => {
    let page = 0;
    const moved = await fetchBoardPaged(async () => {
      page++;
      return slice({
        nodes: [node({ id: page })], rev: page,
        totalInRect: 3, totalNodes: 3,
      });
    });
    expect(moved.complete).toBe(false);

    const ctrl = new AbortController();
    await expect(fetchBoardPaged(async () => {
      ctrl.abort();
      return slice({ nodes: [node({ id: 1 })], totalInRect: 3, totalNodes: 3 });
    }, { signal: ctrl.signal })).rejects.toThrow("board-fill-aborted");
  });

  test("initial slice seeds accumulator without refetching page one", async () => {
    const offsets: number[] = [];
    const initial = slice({
      nodes: [node({ id: 1 }), node({ id: 2 })],
      totalInRect: 3, totalNodes: 3,
    });
    const { data, complete } = await fetchBoardPaged(async (offset) => {
      offsets.push(offset);
      return slice({ nodes: [node({ id: 3 })], totalInRect: 3, totalNodes: 3 });
    }, { initial });
    expect(offsets).toEqual([2]);
    expect(data.nodes.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(complete).toBe(true);
  });
});

describe("#533 frameMembersById spatial grid", () => {
  test("matches brute force incl. huge frame and negative coords", () => {
    const nodes: CanvasNode[] = [
      node({ id: 1, kind: "frame", x: -2000, y: -2000, w: 9000, h: 9000 }),
      node({ id: 2, kind: "frame", x: 0, y: 0, w: 600, h: 600 }),
      node({ id: 3, kind: "frame", x: 5000, y: 5000, w: 300, h: 300 }),
    ];
    for (let i = 0; i < 200; i++) {
      nodes.push(node({
        id: 10 + i, x: (i * 137) % 6000 - 1000, y: (i * 251) % 6000 - 1000,
      }));
    }
    const byId = frameMembersById(nodes);
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      expect((byId.get(f.id) ?? []).map((n) => n.id))
        .toEqual(frameMembers(f, nodes).map((n) => n.id));
    }
  });
});

describe("#534 makeThrottledProgress", () => {
  test("emits first/final and 5% steps, suppresses in-between", () => {
    const seen: string[] = [];
    const report = makeThrottledProgress((m) => seen.push(m), "图片", 100);
    report(1);
    report(2);
    report(3);
    report(7);
    report(100);
    expect(seen).toEqual([
      "正在打包图片 1/100…",
      "正在打包图片 7/100…",
      "正在打包图片 100/100…",
    ]);
  });
});

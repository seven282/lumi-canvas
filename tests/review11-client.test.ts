// Review round 11 client behaviour: export fetch dedupe +
// bounded concurrency, minimap nodes-only bbox, adjacency
// equivalence, client/server hash alignment, paged fetching,
// pinch rollback.
import { describe, expect, test } from "bun:test";
import { fetchExportImages } from "../client/src/lib/export-fetch";
import { minimapLayout } from "../client/src/lib/minimap";
import { buildAdjacency, linkedFromAdjacency } from "../client/src/lib/node-utils";
import { stableDataHash as clientHash } from "../client/src/lib/reliability";
import { stableDataHash as serverHash } from "../server/src/shared";
import { fetchAllPages } from "../client/src/lib/paging";
import { makePinchRegister } from "../client/src/hooks/usePinchRegister";
import type { CanvasEdge, CanvasNode } from "../client/src/lib/types";

const node = (id: number, kind = "image"): CanvasNode => ({
  id, boardId: 1, kind, title: `n${id}`, x: id * 10, y: 0, w: 100, h: 80,
  z: 1, color: "orange", data: {}, imageUrl: null, thumbUrl: null,
  createdAt: "", updatedAt: "",
} as unknown as CanvasNode);

describe("export fetch（#373）", () => {
  test("相同 URL 只下载一次，结果按下标对齐，失败为 null", async () => {
    let calls = 0;
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls += 1;
      if (url.includes("bad")) return { ok: false } as Response;
      return {
        ok: true,
        blob: async () => new Blob([url]),
        headers: new Headers({ "content-type": "image/png" }),
      } as unknown as Response;
    }) as typeof fetch;
    try {
      const progress: number[] = [];
      const out = await fetchExportImages(
        ["a.png", "b.png", "a.png", "bad.png", null, "a.png"],
        (done) => progress.push(done),
      );
      expect(calls).toBe(3); // a, b, bad; null never fetches
      expect(out[0]?.contentType).toBe("image/png");
      expect(out[2]).toBe(out[0]);
      expect(out[5]).toBe(out[0]);
      expect(out[3]).toBeNull();
      expect(out[4]).toBeNull();
      expect(progress.at(-1)).toBe(6);
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("并发不超过 4", async () => {
    let active = 0;
    let peak = 0;
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return {
        ok: true, blob: async () => new Blob(["x"]),
        headers: new Headers(),
      } as unknown as Response;
    }) as typeof fetch;
    try {
      await fetchExportImages(
        Array.from({ length: 12 }, (_, i) => `u${i}.png`), () => {},
      );
      expect(peak).toBeLessThanOrEqual(4);
      expect(peak).toBeGreaterThan(1);
    } finally {
      globalThis.fetch = orig;
    }
  });
});

describe("minimap（#370）", () => {
  const base = {
    width: 200, height: 140, canvasW: 1000, canvasH: 700,
    nodes: [{ x: 0, y: 0, w: 200, h: 100 }, { x: 400, y: 300, w: 200, h: 100 }],
  };
  test("平移视口不改变缩放（bbox 只看卡片）", () => {
    const a = minimapLayout({ ...base, viewport: { x: 0, y: 0, k: 1 } });
    const b = minimapLayout({ ...base, viewport: { x: -9000, y: 7000, k: 1 } });
    expect(b.scale).toBe(a.scale);
    expect(b.ox).toBe(a.ox);
    expect(b.viewX).not.toBe(a.viewX);
  });
  test("空画布回退视口 bbox", () => {
    const l = minimapLayout({ ...base, nodes: [], viewport: { x: 0, y: 0, k: 2 } });
    expect(l.scale).toBeGreaterThan(0);
    expect(l.viewW).toBe(500);
  });
});

describe("adjacency（#365）", () => {
  test("邻接表与逐边查找等价，方向无关", () => {
    const nodes = [node(1, "shot"), node(2), node(3, "audio"), node(4)];
    const edges = [
      { id: 1, boardId: 1, fromId: 1, toId: 2, label: "" },
      { id: 2, boardId: 1, fromId: 3, toId: 1, label: "" },
      { id: 3, boardId: 1, fromId: 2, toId: 4, label: "" },
    ] as CanvasEdge[];
    const adj = buildAdjacency(nodes, edges);
    expect(linkedFromAdjacency(adj, 1, ["image", "audio"]).map((n) => n.id).sort()).toEqual([2, 3]);
    expect(linkedFromAdjacency(adj, 2, ["shot", "image"]).map((n) => n.id).sort()).toEqual([1, 4]);
    expect(linkedFromAdjacency(adj, 99, ["image"])).toEqual([]);
  });
});

describe("hash 对齐（#353）", () => {
  test("client/server stableDataHash 同输入同输出", () => {
    for (const data of [{}, { a: "1" }, { b: "二", a: "1" }, { prompt: "小鹿" }]) {
      expect(clientHash(data)).toBe(serverHash(data));
    }
    expect(clientHash({ a: "1" })).not.toBe(clientHash({ a: "2" }));
  });
});

describe("分页拉全（#361/#372 模式）", () => {
  test("走完所有页，短页即停", async () => {
    const all = Array.from({ length: 1250 }, (_, i) => i);
    const out = await fetchAllPages(async (limit, offset) => ({
      items: all.slice(offset, offset + limit), total: all.length,
    }), 500);
    expect(out.items.length).toBe(1250);
    expect(out.total).toBe(1250);
  });
});

describe("pinch 回滚（#371）", () => {
  test("第二指落下清拖拽 override 并进入 pinch", () => {
    const pointers = new Map([[1, { x: 0, y: 0 }]]);
    const pinchRef = { current: null as unknown };
    const dragRef = { current: { dragIds: [7, 8] } as unknown };
    let overrides: Record<number, unknown> = { 7: {}, 8: {}, 9: {} };
    const calls: string[] = [];
    const register = makePinchRegister({
      pointersRef: { current: pointers },
      pinchRef: pinchRef as never,
      dragRef: dragRef as never,
      viewport: { x: 0, y: 0, k: 1 },
      viewportRef: { current: { x: 5, y: 6, k: 2 } },
      cancelLongPress: () => calls.push("cancel"),
      stopEdgeScroll: () => calls.push("stop"),
      clearDragPending: () => calls.push("clear"),
      flushViewport: () => calls.push("flush"),
      setOverrides: ((fn: (p: typeof overrides) => typeof overrides) => {
        overrides = fn(overrides);
      }) as never,
      setDraggingId: (() => calls.push("dragging")) as never,
      setPanning: (() => calls.push("panning")) as never,
      setMarquee: (() => calls.push("marquee")) as never,
      setSnapGuides: (() => calls.push("snap")) as never,
    });
    const entered = register(
      { pointerId: 2, clientX: 100, clientY: 0 } as never,
    );
    expect(entered).toBe(true);
    expect(Object.keys(overrides)).toEqual(["9"]);
    expect(dragRef.current).toBeNull();
    expect(calls).toContain("flush");
    const pinch = pinchRef.current as { dist: number; startViewport: { k: number } };
    expect(pinch.dist).toBe(100);
    expect(pinch.startViewport.k).toBe(2);
  });

  test("第一指不进入 pinch", () => {
    const register = makePinchRegister({
      pointersRef: { current: new Map() },
      pinchRef: { current: null } as never,
      dragRef: { current: null } as never,
      viewport: { x: 0, y: 0, k: 1 },
      viewportRef: { current: { x: 0, y: 0, k: 1 } },
      cancelLongPress: () => {}, stopEdgeScroll: () => {},
      clearDragPending: () => {}, flushViewport: () => {},
      setOverrides: (() => {}) as never,
      setDraggingId: (() => {}) as never,
      setPanning: (() => {}) as never,
      setMarquee: (() => {}) as never,
      setSnapGuides: (() => {}) as never,
    });
    expect(register({ pointerId: 1, clientX: 0, clientY: 0 } as never)).toBe(false);
  });
});

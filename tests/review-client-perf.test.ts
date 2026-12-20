// Review items 7/8 (client perf): chrome memo comparator,
// single-pass frame membership, snap candidate prefilter, and
// rAF-coalesced drag moves with pointer-up flush.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { chromePropsEqual, makeChromePropsEqual } from "../client/src/lib/memo-chrome";
import { frameMembers, frameMembersById } from "../client/src/lib/node-utils";
import { snapDelta, type SnapNode } from "../client/src/lib/canvas-snap";
import type { CanvasNode } from "../client/src/lib/types";

describe("chromePropsEqual (item 7)", () => {
  test("ignores callback identity, compares data props", () => {
    const a = { nodes: [1], show: true, onClose: () => 1, setX: () => 2 };
    const b = { nodes: a.nodes, show: true, onClose: () => 3, setX: () => 4 };
    expect(chromePropsEqual(a, b)).toBe(true);
    expect(chromePropsEqual(a, { ...b, show: false })).toBe(false);
    expect(chromePropsEqual(a, { ...b, nodes: [1] })).toBe(false);
  });
  test("small plain objects compare by value (presence/canvasSize)", () => {
    expect(chromePropsEqual(
      { p: { mounted: true, leaving: false } },
      { p: { mounted: true, leaving: false } },
    )).toBe(true);
    expect(chromePropsEqual(
      { p: { mounted: true, leaving: false } },
      { p: { mounted: false, leaving: false } },
    )).toBe(false);
  });
  test("query/mutation results compare by status fields", () => {
    const q1 = { status: "success", data: { x: 1 }, refetch: () => {} };
    const q2 = { status: "success", data: q1.data, refetch: () => {} };
    expect(chromePropsEqual({ q: q1 }, { q: q2 })).toBe(true);
    expect(chromePropsEqual({ q: q1 }, { q: { ...q2, status: "error" } })).toBe(false);
  });
  test("viewport bucket quantizes k and x/y", () => {
    const eq = makeChromePropsEqual({ viewportBucket: { k: 0.05, xy: 24 } });
    expect(eq({ viewport: { k: 1, x: 96, y: 48 } },
              { viewport: { k: 1.01, x: 104, y: 52 } })).toBe(true);
    expect(eq({ viewport: { k: 1, x: 100, y: 50 } },
              { viewport: { k: 1.2, x: 100, y: 50 } })).toBe(false);
    expect(eq({ viewport: { k: 1, x: 100, y: 50 } },
              { viewport: { k: 1, x: 200, y: 50 } })).toBe(false);
  });
});

function node(partial: Partial<CanvasNode>): CanvasNode {
  return {
    id: 0, kind: "note", title: "", x: 0, y: 0, w: 100, h: 80, z: 0,
    color: "", data: {}, imageUrl: null, thumbUrl: null,
    createdAt: "", updatedAt: "", ...partial,
  } as CanvasNode;
}

describe("frameMembersById (item 8)", () => {
  test("matches per-frame frameMembers, incl. overlap and edges", () => {
    const nodes = [
      node({ id: 1, kind: "frame", x: 0, y: 0, w: 400, h: 300 }),
      node({ id: 2, kind: "frame", x: 200, y: 100, w: 400, h: 300 }),
      node({ id: 3, x: 50, y: 50 }),            // frame 1 only
      node({ id: 4, x: 250, y: 150 }),          // both
      node({ id: 5, x: 900, y: 900 }),          // neither
      node({ id: 6, x: 350, y: 260, w: 100 }),  // centre on frame1 edge
    ];
    const byId = frameMembersById(nodes);
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      expect((byId.get(f.id) ?? []).map((n) => n.id))
        .toEqual(frameMembers(f, nodes).map((n) => n.id));
    }
    expect(frameMembersById([node({ id: 9 })]).size).toBe(0);
  });
});

describe("snapDelta candidate prefilter (item 8)", () => {
  const drag = {
    dragIds: [1],
    startPositions: { 1: { x: 0, y: 0, w: 200, h: 100 } },
    startViewport: { k: 1 },
  };
  test("far-away cards do not change the result", () => {
    const near: SnapNode[] = [
      { id: 2, x: 420, y: 0, w: 200, h: 100 },
      { id: 3, x: 0, y: 300, w: 200, h: 100 },
    ];
    const far: SnapNode[] = Array.from({ length: 500 }, (_, i) => ({
      id: 100 + i, x: 100000 + i * 500, y: -100000 - i * 500, w: 200, h: 100,
    }));
    for (const [dx, dy] of [[198, 0], [150, 40], [425, 0], [0, 190], [100, 100]]) {
      expect(snapDelta([...near, ...far], [], drag, dx, dy))
        .toEqual(snapDelta(near, [], drag, dx, dy));
    }
  });
  test("x-aligned card far away in Y still snaps (alignment band)", () => {
    const aligned: SnapNode = { id: 2, x: 420, y: 100000, w: 200, h: 100 };
    const r = snapDelta([aligned], [], drag, 218, 0);
    expect(r.guideX).toBe(420);
  });
});

describe("drag-move coalescing wiring (item 8)", () => {
  const pointer = readFileSync("client/src/hooks/useCanvasPointer.ts", "utf8");
  const aux = readFileSync("client/src/hooks/useCoalescedDragMove.ts", "utf8");
  test("marquee/node/resize schedule, pointer-up flushes final position", () => {
    expect(pointer).toContain("dragMove.schedule(e.clientX, e.clientY)");
    expect(pointer).toContain("const flushed = dragMove.flush()");
    expect(pointer).toContain("effectiveOverrides");
    expect(aux).toContain("useCoalescedDragMove");
    expect(aux).toContain("requestAnimationFrame");
  });
  test("chrome components are memoized with the shared comparator", () => {
    for (const name of ["TopBar", "LeftRail", "CanvasWorld", "AssetColumn", "ZoomBar"]) {
      const src = readFileSync(`client/src/components/chrome/${name}.tsx`, "utf8");
      expect(src).toContain("memo-chrome");
      expect(src).toContain(`export const ${name} = memo(`);
    }
    const app = readFileSync("client/src/App.tsx", "utf8");
    expect(app).toContain('willChange: panning ? "transform" : undefined');
    expect(app).toContain('data-panning={panning ? "1" : undefined}');
  });
});

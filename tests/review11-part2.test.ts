// Review round 11 part 2 behaviour tests (#364/#365/#352):
// node-index reconciliation, timeline track windowing,
// viewport-ignoring memo comparator, wired test-only exports.
import { describe, expect, test } from "bun:test";
import { reconcileNodeIndex } from "../client/src/lib/node-index";
import { trackWindow } from "../client/src/lib/timeline-window";
import { makeChromePropsEqual } from "../client/src/lib/memo-chrome";
import { kanbanSummary } from "../client/src/lib/kanban";
import { cardStatusOf, isCardStatusKey } from "../client/src/lib/card-status";
import type { CanvasNode } from "../client/src/lib/types";

function node(id: number, x = 0): CanvasNode {
  return {
    id, boardId: 1, kind: "note", title: "", x, y: 0, w: 100, h: 80, z: 0,
    color: "", data: {}, imageUrl: null, thumbUrl: null, genVideoUrl: null,
    imageBlobKey: null, thumbBlobKey: null, updatedAt: "",
  };
}

describe("reconcileNodeIndex (#364)", () => {
  test("identical entries keep map identity", () => {
    const a = node(1); const b = node(2);
    const prev = new Map([[1, a], [2, b]]);
    expect(reconcileNodeIndex(prev, [a, b])).toBe(prev);
  });
  test("drag frame patches one entry, others keep identity", () => {
    const a = node(1); const b = node(2);
    const prev = new Map([[1, a], [2, b]]);
    const moved = { ...a, x: 50 };
    const next = reconcileNodeIndex(prev, [moved, b]);
    expect(next).not.toBe(prev);
    expect(next.get(1)).toBe(moved);
    expect(next.get(2)).toBe(b);
    expect(prev.get(1)).toBe(a);
  });
  test("add/remove reconcile", () => {
    const a = node(1); const b = node(2); const c = node(3);
    const prev = new Map([[1, a], [2, b]]);
    const next = reconcileNodeIndex(prev, [b, c]);
    expect([...next.keys()].sort()).toEqual([2, 3]);
  });
});

describe("trackWindow (#365)", () => {
  const widths = Array.from({ length: 100 }, () => 100);
  test("window covers scroll position with spacers summing to total", () => {
    const win = trackWindow(widths, 8, 5000, 800);
    expect(win.start).toBeGreaterThan(0);
    expect(win.end).toBeLessThan(100);
    const rendered = widths.slice(win.start, win.end)
      .reduce((s, w) => s + w, 0) + 8 * (win.end - win.start - 1);
    const total = 100 * 100 + 8 * 99;
    expect(win.leftSpacer + rendered + 8 + win.rightSpacer).toBe(total);
    // First rendered shot starts at or before the scroll offset.
    expect(win.leftSpacer).toBeLessThanOrEqual(5000);
  });
  test("start and end windows clamp", () => {
    const head = trackWindow(widths, 8, 0, 800);
    expect(head.start).toBe(0);
    expect(head.leftSpacer).toBe(0);
    const tail = trackWindow(widths, 8, 99999, 800);
    expect(tail.end).toBe(100);
    expect(tail.rightSpacer).toBe(0);
  });
  test("no viewport renders everything", () => {
    expect(trackWindow(widths, 8, 0, 0).end).toBe(100);
    expect(trackWindow([], 8, 0, 800)).toEqual(
      { start: 0, end: 0, leftSpacer: 0, rightSpacer: 0 });
  });
});

describe("ignoreViewportIf memo (#365)", () => {
  const eq = makeChromePropsEqual({
    ignoreViewportIf: (p) => p.showTimeline === true,
  });
  test("panning does not re-render while timeline open", () => {
    expect(eq(
      { showTimeline: true, viewport: { k: 1, x: 0, y: 0 }, nodes: [] },
      { showTimeline: true, viewport: { k: 1, x: 500, y: 9 }, nodes: [] },
    )).toBe(false); // nodes identity differs
    const nodes: unknown[] = [];
    expect(eq(
      { showTimeline: true, viewport: { k: 1, x: 0, y: 0 }, nodes },
      { showTimeline: true, viewport: { k: 2, x: 500, y: 9 }, nodes },
    )).toBe(true);
  });
  test("viewport still compared when timeline closed (minimap)", () => {
    const nodes: unknown[] = [];
    expect(eq(
      { showTimeline: false, viewport: { k: 1, x: 0, y: 0 }, nodes },
      { showTimeline: false, viewport: { k: 1, x: 500, y: 0 }, nodes },
    )).toBe(false);
  });
});

describe("wired exports (#352)", () => {
  test("kanbanSummary overdue excludes done and frames", () => {
    const mk = (id: number, kind: string, data: Record<string, string>) =>
      ({ id, kind, title: "", data });
    const summary = kanbanSummary([
      mk(1, "note", { due: "2026-01-01", status: "todo" }),
      mk(2, "note", { due: "2026-01-01", status: "done" }),
      mk(3, "frame", { due: "2026-01-01" }),
      mk(4, "note", { due: "2999-01-01", status: "todo" }),
    ], "2026-06-01");
    expect(summary.overdue).toBe(1);
  });
  test("cardStatusOf rejects unknown status via guard", () => {
    expect(isCardStatusKey("doing")).toBe(true);
    expect(isCardStatusKey("bogus")).toBe(false);
    expect(cardStatusOf({ status: "bogus" })).toBeNull();
    expect(cardStatusOf({ status: "doing" })?.key).toBe("doing");
    expect(cardStatusOf({})).toBeNull();
  });
});

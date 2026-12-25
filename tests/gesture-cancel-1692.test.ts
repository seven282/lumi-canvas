// v1.6.92 gesture cancel: Escape during a drag/connect (and a
// system pointercancel) rolls the gesture back instead of
// closing a panel while the drag still commits on release.
import { describe, expect, test } from "bun:test";
import { gestureCancelPlan } from "../client/src/hooks/useCanvasPointerAux";
import { capturePointer } from "../client/src/lib/compat";
import { read } from "./source-read";

const drag = (type: "pan" | "node" | "resize" | "marquee") => ({
  type,
  dragIds: type === "node" ? [3, 4] : type === "resize" ? [3] : [],
  baseSelection: [9],
});

describe("gesture cancel (v1.6.92)", () => {
  test("idle with nothing armed: no plan, Escape falls through", () => {
    expect(gestureCancelPlan(null, false)).toBeNull();
  });

  test("armed connect with no drag only disarms", () => {
expect(gestureCancelPlan(null, true)).toEqual([true, false, [], null]);
  });

  test("node drag clears overrides and restores viewport, keeps selection", () => {
expect(gestureCancelPlan(drag("node"), false)).toEqual([false, true, [3, 4], null]);
  });

  test("resize clears its override without touching the viewport", () => {
    // Connect stays armed behind a drag; a second Escape disarms.
    expect(gestureCancelPlan(drag("resize"), true)).toEqual([false, false, [3], null]);
  });

  test("pan restores viewport; marquee restores pre-drag selection", () => {
    expect(gestureCancelPlan(drag("pan"), false)).toEqual([false, true, [], null]);
    expect(gestureCancelPlan(drag("marquee"), false)).toEqual([false, false, [], [9]]);
  });

  test("pinch restores viewport even with no drag record", () => {
    expect(gestureCancelPlan(null, false, true)).toEqual([false, true, [], null]);
  });

  test("capturePointer tolerates null and a released pointer", () => {
    expect(() => capturePointer(null, 1)).not.toThrow();
    const el = {
      setPointerCapture() {
        throw new Error("NotFoundError");
      },
    } as unknown as HTMLElement;
    expect(() => capturePointer(el, 1)).not.toThrow();
  });

  test("Escape cancels the gesture before closing any panel", () => {
    const src = read("client/src/hooks/useKeyboardShortcuts.ts");
    const cancelAt = src.indexOf("cancelGesture()) return;");
    const panelAt = src.indexOf("if (showShortcuts)");
    expect(cancelAt).toBeGreaterThan(-1);
    expect(cancelAt).toBeLessThan(panelAt);
    // Typing / dialog focus keeps its own Escape meaning.
    expect(src.indexOf("!typing && !keyInfo.inDialog && cancelGesture()")).toBeGreaterThan(-1);
  });

  test("pointercancel cancels instead of committing; cancel never mutates", () => {
    const src = read("client/src/hooks/useCanvasPointer.ts");
    expect(src.indexOf('e.type === "pointercancel"')).toBeGreaterThan(-1);
    const cancelBody = src.slice(
      src.indexOf("const cancelGesture"),
      src.indexOf("const onCanvasPointerMove"),
    );
    expect(cancelBody.indexOf(".mutate(")).toBe(-1);
    expect(cancelBody.indexOf("dragMove.clearPending()")).toBeGreaterThan(-1);
    expect(cancelBody.indexOf("setSnapGuides(EMPTY_SNAP_GUIDES)")).toBeGreaterThan(-1);
  });
});

// v1.7.24 frame-loop resilience + undo-step coalescing audit:
// a throwing frame must not stall camera/edge-scroll/animation
// loops, distinct actions must not merge into one undo step, and
// switching image-editor tools rolls back an in-flight gesture.
import { describe, expect, test } from "bun:test";
import { historyChangeSignature } from "../client/src/hooks/useHistory";
import { read } from "./source-read";

type Snap = Parameters<typeof historyChangeSignature>[0];
const node = (id: number, over: Record<string, unknown> = {}) => ({
  id, kind: "image", title: "", x: 0, y: 0, w: 100, h: 100, z: 1,
  color: "orange", data: {}, imageBlobKey: null, ...over,
});
const snap = (nodes: unknown[], edges: unknown[] = []) =>
  ({ nodes, edges }) as unknown as Snap;

describe("undo coalesce signature (v1.7.24)", () => {
  test("same slider field on same card repeats one signature", () => {
    const a = snap([node(1, { data: { opacity: "0.5" } })]);
    const b = snap([node(1, { data: { opacity: "0.6" } })]);
    const c = snap([node(1, { data: { opacity: "0.7" } })]);
    expect(historyChangeSignature(a, b)).toBe("1:opacity");
    expect(historyChangeSignature(b, c)).toBe("1:opacity");
  });

  test("nudge/resize repeats merge; a different act does not", () => {
    const a = snap([node(1), node(2)]);
    const moved = snap([node(1, { x: 10 }), node(2)]);
    const moved2 = snap([node(1, { x: 20 }), node(2)]);
    const unlocked = snap([node(1, { x: 20, data: { layerLocked: "" } }), node(2)]);
    const alt = snap([node(1, { x: 20, data: { alt: "cat" } }), node(2)]);
    expect(historyChangeSignature(a, moved)).toBe("1:xy");
    expect(historyChangeSignature(moved, moved2)).toBe("1:xy");
    expect(historyChangeSignature(moved2, unlocked)).not.toBe("1:xy");
    expect(historyChangeSignature(unlocked, alt)).not.toBe(
      historyChangeSignature(moved2, unlocked));
  });

  test("structural changes are always their own step (null)", () => {
    const a = snap([node(1)]);
    expect(historyChangeSignature(a, snap([node(1), node(2)]))).toBeNull(); // paste/drop
    expect(historyChangeSignature(snap([node(1), node(2)]), a)).toBeNull(); // delete
    expect(historyChangeSignature(a, snap([node(9)]))).toBeNull(); // replaced id
    expect(historyChangeSignature(a, snap([node(1, { imageBlobKey: "k" })]))).toBeNull();
    expect(historyChangeSignature(a, snap([node(1, { kind: "text" })]))).toBeNull();
    expect(historyChangeSignature(a, snap([node(1)], [{ id: 5, fromId: 1, toId: 1, label: "" }]))).toBeNull();
  });

  test("edge label, empty, identical and bulk changes", () => {
    const e = { id: 5, fromId: 1, toId: 2, label: "" };
    const a = snap([node(1), node(2)], [e]);
    const b = snap([node(1), node(2)], [{ ...e, label: "x" }]);
    const c = snap([node(1), node(2)], [{ ...e, label: "y" }]);
    expect(historyChangeSignature(a, b)).toBe("e5");
    expect(historyChangeSignature(b, c)).toBe("e5");
    expect(historyChangeSignature(snap([]), snap([]))).toBeNull();
    const same = snap([node(1)]);
    expect(historyChangeSignature(same, same)).toBeNull();
    const many = Array.from({ length: 200 }, (_, i) => node(i + 1));
    const shifted = many.map((n) => ({ ...n, x: 5 }));
    expect(historyChangeSignature(snap(many), snap(shifted))).toBeNull(); // bulk align: own step
    const few = many.slice(0, 3).map((n) => ({ ...n, x: 5 }));
    expect(historyChangeSignature(snap(many.slice(0, 3)), snap(few))).toBe("1:xy|2:xy|3:xy");
  });

  test("history effect coalesces only on equal signature, redo cleared", () => {
    const src = read("client/src/hooks/useHistory.ts");
    expect(src.indexOf("sig !== coalesceSigRef.current")).toBeGreaterThan(-1);
    expect(src.indexOf("A coalesced edit still invalidates redo")).toBeGreaterThan(-1);
  });
});

describe("frame loops queue the next frame first (v1.7.24)", () => {
  const before = (src: string, first: string, second: string) => {
    const a = src.indexOf(first);
    const b = src.indexOf(second);
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
  };

  test("edge auto-scroll schedules before applying the drag", () => {
    const src = read("client/src/hooks/useCanvasPointerAux.ts");
    before(src, "edgeScrollRef.current = window.requestAnimationFrame(tick);\n      const dt",
      "applyNodeDrag(cx, cy);");
  });

  test("camera glide + pan inertia schedule before setViewport", () => {
    before(read("client/src/hooks/useAnimatedViewport.ts"),
      "if (t < 1) viewportAnimRef.current = window.requestAnimationFrame(step);",
      "setViewport({ k,");
    before(read("client/src/hooks/useCanvasPointer.ts"),
      "if (!done) viewportAnimRef.current = window.requestAnimationFrame(step);",
      "setViewport((v) => ({ ...v, x: v.x + vx * dt");
  });

  test("card + panel animation previews schedule before applying", () => {
    before(read("client/src/components/canvas/NodeCard.tsx"),
      "raf = window.requestAnimationFrame(tick); // queue first",
      "el.style.transform = animCssTransform(tr);");
    before(read("client/src/components/panels/AnimSections.tsx"),
      "raf = window.requestAnimationFrame(tick); // queue first (v1.7.24)",
      "apply(elapsedRef.current);\n    };");
  });

  test("video export frame error rejects and stops the recorder", () => {
    const src = read("client/src/lib/anim-export.ts");
    expect(src.indexOf("catch (err) { reject(err); }")).toBeGreaterThan(-1);
    expect(src.indexOf('recorder.state !== "inactive"')).toBeGreaterThan(-1);
  });

  test("editor tool switch rolls back the in-flight gesture", () => {
    const src = read("client/src/hooks/useImageEditor.ts");
    expect(src.indexOf("if (next !== tab) onStagePointerCancel();")).toBeGreaterThan(-1);
  });
});

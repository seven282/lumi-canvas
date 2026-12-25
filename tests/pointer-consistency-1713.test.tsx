// v1.7.13 pointer-capture / double-click / gesture-cancel
// consistency audit. Real inconsistencies fixed and pinned:
//  - the second press of a double-click/double-tap started a
//    node drag / resize / pan / marquee, so holding it with a
//    slight move shifted the card or viewport before dblclick
//    routed to text edit / preview / UI editor / create menu;
//  - double-clicks bubbling from chrome inside the canvas
//    (card top bar, connect port, multi-select bar, edge) opened
//    the blank-canvas create menu;
//  - window-listener drags (editor trim/transition, dividers,
//    inspector width, bezier handles, AI sheet) had no
//    pointercancel path: listeners leaked and the drag kept
//    following later moves;
//  - UI-design / image-editor drags treated pointercancel as
//    pointerup (committing), and lostpointercapture left
//    stale drag state behind.
import { describe, expect, test } from "bun:test";
import {
  FakeElement, autoProps, el, fakeEvent, flush, mount,
  runTimers, type Rec,
} from "./probe-harness";
import {
  commonProps, richNodes, seedQueries,
} from "./probe-fixtures";
import { read } from "./source-read";
import { useCanvasPointer } from "../client/src/hooks/useCanvasPointer";
import { isSecondPress } from "../client/src/lib/pointer-press";

type HookFn = (props: never) => unknown;
const has = (src: string, needle: string) =>
  expect(src.includes(needle)).toBe(true);

const ptr = (x: number, y: number, patch: Rec = {}): Rec => ({
  ...fakeEvent(), clientX: x, clientY: y, pageX: x, pageY: y,
  pointerId: 1, pointerType: "mouse", button: 0, buttons: 1,
  ...patch,
});

async function mountPointer(extra: Record<string, unknown> = {}) {
  const calls: Record<string, unknown[][]> = {};
  const spy = (name: string) => (...args: unknown[]) => {
    (calls[name] ??= []).push(args);
  };
  const props = autoProps({
    ...commonProps(),
    canvasRef: { current: new FakeElement("div") },
    handToolRef: { current: false }, spaceDownRef: { current: false },
    viewportRef: { current: { x: 0, y: 0, k: 1 } },
    viewportAnimRef: { current: null },
    overrides: {},
    setDraggingId: spy("setDraggingId"),
    setMarquee: spy("setMarquee"),
    setPanning: spy("setPanning"),
    setSelectedId: spy("setSelectedId"),
    setSelectedIdState: spy("setSelectedIdState"),
    setViewport: spy("setViewport"),
    setOverrides: spy("setOverrides"),
    updateNode: { mutate: spy("updateNode") },
    batchUpdateNodes: { mutate: spy("batchUpdateNodes") },
    ...extra,
  }).props as Rec;
  let captured: unknown = null;
  function Probe() {
    captured = (useCanvasPointer as HookFn)(props as never);
    return el("div", { children: "hook" });
  }
  const { probe, dispose } = mount(el(Probe, {}), seedQueries);
  await flush();
  probe.render();
  expect(probe.renderErrors).toEqual([]);
  const value = captured as Rec;
  return {
    calls,
    fn: (name: string) =>
      value[name] as (...args: unknown[]) => unknown,
    dispose: () => { runTimers(); dispose(); },
  };
}

describe("isSecondPress (v1.7.13)", () => {
  const tap = { t: 1000, x: 100, y: 100, nodeId: 7 };
  test("mouse/pen click count decides", () => {
    expect(isSecondPress(
      { detail: 2, pointerType: "mouse", clientX: 0, clientY: 0 },
      null, 7, 0)).toBe(true);
    expect(isSecondPress(
      { detail: 1, pointerType: "mouse", clientX: 0, clientY: 0 },
      tap, 7, 1100)).toBe(false);
  });
  test("touch double-tap matched by time/place/target", () => {
    const e = { detail: 0, pointerType: "touch", clientX: 110, clientY: 95 };
    expect(isSecondPress(e, tap, 7, 1300)).toBe(true);
    expect(isSecondPress(e, tap, 8, 1300)).toBe(false);
    expect(isSecondPress(e, tap, 7, 1400)).toBe(false);
    expect(isSecondPress(
      { ...e, clientX: 200 }, tap, 7, 1300)).toBe(false);
    expect(isSecondPress(e, null, 7, 1300)).toBe(false);
    expect(isSecondPress(e, { ...tap, nodeId: null }, null, 1300))
      .toBe(true);
  });
});

describe("double-click second press starts no gesture", () => {
  test("node: detail=2 selects but never drags or commits", async () => {
    const nodes = richNodes();
    const node = nodes[2] as Rec;
    const { calls, fn, dispose } = await mountPointer();
    fn("onNodePointerDown")(ptr(200, 200, { detail: 2 }), node);
    fn("onCanvasPointerMove")(ptr(320, 300, { detail: 2 }));
    fn("endPointer")(ptr(320, 300, { detail: 2 }));
    // Only the release-time clear, never a drag start.
    expect((calls.setDraggingId ?? []).filter(([v]) => v != null))
      .toEqual([]);
    expect(calls.updateNode ?? []).toEqual([]);
    expect(calls.batchUpdateNodes ?? []).toEqual([]);
    expect((calls.setSelectedId ?? []).length +
      (calls.setSelectedIdState ?? []).length).toBeGreaterThan(0);
    dispose();
  }, 30000);

  test("resize handle: detail=2 starts no resize", async () => {
    const nodes = richNodes();
    const { calls, fn, dispose } = await mountPointer();
    fn("onResizePointerDown")(ptr(480, 440, { detail: 2 }), nodes[2]);
    fn("onCanvasPointerMove")(ptr(600, 560, { detail: 2 }));
    fn("endPointer")(ptr(600, 560, { detail: 2 }));
    expect((calls.setDraggingId ?? []).filter(([v]) => v != null))
      .toEqual([]);
    expect(calls.updateNode ?? []).toEqual([]);
    dispose();
  }, 30000);

  test("blank canvas: detail=2 starts no marquee/pan, no deselect", async () => {
    const { calls, fn, dispose } = await mountPointer();
    fn("onCanvasPointerDown")(ptr(100, 100, { detail: 2 }));
    fn("onCanvasPointerMove")(ptr(300, 260, { detail: 2 }));
    fn("endPointer")(ptr(300, 260, { detail: 2 }));
    expect(calls.setMarquee ?? []).toEqual([]);
    expect(calls.setPanning ?? []).toEqual([]);
    expect(calls.setSelectedId ?? []).toEqual([]);
    dispose();
  }, 30000);

  test("touch double-tap on a card: second press cannot move it", async () => {
    const nodes = richNodes();
    const node = nodes[2] as Rec;
    const { calls, fn, dispose } = await mountPointer();
    const touch = { pointerType: "touch", detail: 0 };
    fn("onNodePointerDown")(ptr(200, 200, touch), node);
    fn("endPointer")(ptr(200, 200, touch));
    const dragsAfterTap = (calls.setDraggingId ?? [])
      .filter(([v]) => v != null).length;
    fn("onNodePointerDown")(ptr(204, 198, touch), node);
    fn("onCanvasPointerMove")(ptr(340, 320, touch));
    fn("endPointer")(ptr(340, 320, touch));
    // No new drag state, and the held move committed nothing.
    expect((calls.setDraggingId ?? []).filter(([v]) => v != null)
      .length).toBe(dragsAfterTap);
    expect(calls.updateNode ?? []).toEqual([]);
    expect(calls.batchUpdateNodes ?? []).toEqual([]);
    dispose();
  }, 30000);

  test("touch double-tap on blank canvas: second press cannot pan", async () => {
    const { calls, fn, dispose } = await mountPointer();
    const touch = { pointerType: "touch", detail: 0 };
    fn("onCanvasPointerDown")(ptr(100, 100, touch));
    fn("endPointer")(ptr(100, 100, touch));
    const pansAfterTap = (calls.setPanning ?? []).length;
    fn("onCanvasPointerDown")(ptr(104, 102, touch));
    fn("onCanvasPointerMove")(ptr(300, 280, touch));
    fn("endPointer")(ptr(300, 280, touch));
    expect((calls.setPanning ?? []).length).toBe(pansAfterTap);
    dispose();
  }, 30000);

  test("lostpointercapture mid-drag rolls back, release commits nothing", async () => {
    const nodes = richNodes();
    const { calls, fn, dispose } = await mountPointer();
    fn("onNodePointerDown")(ptr(200, 200), nodes[2]);
    fn("onCanvasPointerMove")(ptr(300, 280));
    fn("endPointer")(ptr(300, 280, { type: "lostpointercapture" }));
    fn("endPointer")(ptr(300, 280));
    expect(calls.updateNode ?? []).toEqual([]);
    expect(calls.batchUpdateNodes ?? []).toEqual([]);
    expect((calls.setDraggingId ?? []).at(-1)).toEqual([null]);
    dispose();
  }, 30000);
});

describe("double-click routing per card kind", () => {
  test("ui/text/image/other route in CanvasWorld, all stopPropagation", () => {
    const src = read("client/src/components/chrome/CanvasWorld.tsx");
    const body = src.slice(src.indexOf("onDoubleClick={(e) => {"),
      src.indexOf("onContextMenu={(e) => {"));
    has(body, "e.stopPropagation()");
    has(body, 'node.kind === "ui"');
    has(body, "setUiEditorId(node.id)");
    has(body, 'node.kind === "text" && !readOnly');
    has(body, "setEditingTextId(node.id)");
    has(body, "hasCardImage(node)");
    has(body, "setPreviewId(node.id)");
    has(body, "setOpenPanel({ kind: \"inspector\"");
  });

  test("blank-canvas create menu ignores chrome double-clicks", () => {
    const shell = read("client/src/components/chrome/AppShell.tsx");
    has(shell, "closest(");
    has(shell, "[role='button']");
    const edge = read("client/src/components/chrome/CanvasEdgeLayer.tsx");
    has(edge, "onDoubleClick={(e) => e.stopPropagation()}");
    const overlays = read(
      "client/src/components/canvas/cards/CardOverlays.tsx");
    has(overlays, "if ((e.detail ?? 0) >= 2) return;");
  });
});

describe("gesture cancel rollback everywhere", () => {
  test("window-listener drags listen for pointercancel and restore", () => {
    const cases: [string, string][] = [
      ["client/src/components/editor/EditorTimeline.tsx",
        "trimInSec: trimIn0"],
      ["client/src/components/editor/EditorTimeline.tsx",
        "transitionDir: dir0"],
      ["client/src/components/chrome/EditorWorkspace.tsx",
        "setLayout({ ...layout, [axis]: base })"],
      ["client/src/components/panels/Inspector.tsx",
        "props.onWidthChange(startW)"],
      ["client/src/components/panels/TimelineSmooth.tsx",
        "serializeBezier(bezier)"],
      ["client/src/hooks/useAiSheet.ts", "applySheet(f0)"],
    ];
    // The shared wiring removes every listener on cancel.
    const helper = read("client/src/lib/pointer-press.ts");
    has(helper, '"pointercancel"');
    has(helper, "removeEventListener(t, f)");
    for (const [file, restore] of cases) {
      const src = read(file);
      has(src, "windowPointerDrag(");
      has(src, restore);
    }
  });

  test("UI design cancel restores the element, pushes no history", () => {
    const src = read("client/src/hooks/useUiDesignEditor.ts");
    const body = src.slice(src.indexOf("const onElementPointerCancel"),
      src.indexOf("const runCritique"));
    has(body, "d.orig.x");
    expect(body.includes("pastRef")).toBe(false);
    const ui = read("client/src/components/panels/UiDesign.tsx");
    has(ui, "onPointerCancel={onElementPointerCancel}");
    has(ui, "onLostPointerCapture={onElementPointerCancel}");
  });

  test("image editor cancel discards draft/stroke, restores crop", () => {
    const src = read("client/src/hooks/useImageEditor.ts");
    const body = src.slice(src.indexOf("const onStagePointerCancel"),
      src.indexOf("const onStagePointerUp"));
    has(body, "setDraft(null)");
    has(body, "setCrop(drag.prevCrop)");
    has(body, "s !== stroke");
    const comp = read("client/src/components/panels/ImageEditor.tsx");
    has(comp, "onPointerCancel={onStagePointerCancel}");
    has(comp, "onLostPointerCapture={onStagePointerCancel}");
    // Shape/text layer drags restore their origin on cancel.
    has(comp, "x: drag.ox, y: drag.oy");
    has(comp, "{ x: drag.ox, y: drag.oy }");
  });

  test("canvas lostpointercapture cannot disarm an armed connect", () => {
    const src = read("client/src/hooks/useCanvasPointer.ts");
    has(src, 'e.type === "lostpointercapture"');
    has(src, "dragRef.current?.pointerId === e.pointerId");
    const shell = read("client/src/components/chrome/AppShell.tsx");
    has(shell, "onLostPointerCapture={endPointer}");
  });
});

// Keyboard IME / key-repeat audit (v1.7.11): the global
// shortcut hook had no composition guard at all (only the
// minimap/flip helpers and a few inputs checked isComposing),
// and key-repeat was guarded only for Space/flip. A held
// Ctrl+K/?/Alt+M flickered toggles, held Escape closed layer
// after layer, held Ctrl+V/D/Delete/tool keys repeated
// creates/deletes, and an IME Escape/Enter could reach the
// canvas. Tooltip visibility preference already existed
// (lib/tooltip.ts), so this round fixes the keyboard gaps.
// Repeatable actions (arrows, Tab, undo/redo, zoom) must keep
// repeating; typing scope and the explicit Ctrl+K exception
// are pinned too.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, FakeElement } from "./probe-harness";
import { mountHook95 } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { isComposingKey } from "../client/src/lib/keyboard-yield";

type Fn = (...args: never[]) => unknown;
const nodes = richNodes();
const key = (init: Record<string, unknown>) =>
  dispatchWindowEvent("keydown", init);

function kbProps(extra: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const track = (name: string) => () => { calls.push(name); };
  const count = (name: string) => calls.filter((c) => c === name).length;
  return {
    calls, count,
    props: {
      nodes, nodeById: new Map(nodes.map((n) => [n.id, n])),
      selectedId: 3, selectedIds: [3], selectedEdgeId: null,
      selectedNodes: [makeNode({ id: 3, kind: "image" })],
      clipboardRef: { current: { nodes: [makeNode({ id: 9 })], edges: [] } },
      spaceDownRef: { current: false },
      copySelectionToClipboard: () => { calls.push("copy"); return true; },
      cancelGesture: () => false,
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
      deleteEdge: { mutate: track("deleteEdge") },
      batchUpdateNodes: { mutate: track("move") },
      undo: track("undo"), redo: track("redo"),
      pasteClipboard: track("paste"),
      duplicateSelection: track("duplicate"),
      deleteSelection: track("delete"),
      selectAllWhole: track("selectAll"),
      showNotice: track("notice"),
      setOpenPanel: track("inspector"),
      setShowSearch: track("search"), closeMenus: track("closeMenus"),
      setShowShortcuts: track("shortcuts"),
      toggleMinimap: track("minimap"),
      setSelectedId: track("select"), setSelectedEdgeId: track("selectEdge"),
      setConnectFromId: track("connect"),
      setHandTool: track("hand"), setTextToolArmed: track("textTool"),
      createFrameAround: track("frame"),
      zoomStep: track("zoom"), fitAll: track("fit"),
      zoomToSelection: track("zoomSel"),
      revealSpot: track("reveal"),
      readOnly: false, handTool: false, textToolArmed: false,
      previewId: null, contextMenu: null, openPanel: null,
      showSearch: false, showHistory: false, showAiChat: false,
      showShortcuts: false, showHelp: false, showTemplates: false,
      showTimeline: false, showLayers: false, showAssets: false,
      showBookmarks: false, showShapeMenu: false, showBoards: false,
      showExportMenu: false, showTopMore: false, showMoreTools: false,
      showBatchMore: false, showBatchAlign: false, showGuide: false,
      ...extra,
    },
  };
}

describe("isComposingKey", () => {
  test("isComposing and legacy keyCode 229 both count", () => {
    expect(isComposingKey({ isComposing: true })).toBe(true);
    expect(isComposingKey({ keyCode: 229 })).toBe(true);
    expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false);
    expect(isComposingKey({})).toBe(false);
    expect(isComposingKey(undefined)).toBe(false);
  });
});

describe("global shortcuts: IME composition owns the key", () => {
  test("composing Ctrl+K/Delete/Escape/?/Enter/Ctrl+D fire nothing", async () => {
    const { calls, count, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key({ key: "k", code: "KeyK", ctrlKey: true, isComposing: true });
      key({ key: "Process", code: "Delete", keyCode: 229 });
      key({ key: "Escape", code: "Escape", isComposing: true });
      key({ key: "?", code: "Slash", shiftKey: true, isComposing: true });
      key({ key: "Enter", code: "Enter", isComposing: true });
      key({ key: "d", code: "KeyD", ctrlKey: true, keyCode: 229 });
      expect(calls).toEqual([]);
      // Same keys outside composition still work.
      key({ key: "k", code: "KeyK", ctrlKey: true });
      expect(count("search")).toBe(1);
    } finally { h.dispose(); }
  }, 60000);
});

describe("global shortcuts: held key repeats only repeatable actions", () => {
  test("toggles/creates/deletes/tool keys fire once per press", async () => {
    const { count, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      const press = (init: Record<string, unknown>) => {
        key(init);
        key({ ...init, repeat: true });
        key({ ...init, repeat: true });
      };
      press({ key: "k", code: "KeyK", ctrlKey: true });
      press({ key: "?", code: "Slash", shiftKey: true });
      press({ key: "m", code: "KeyM", altKey: true });
      press({ key: "Enter", code: "Enter" });
      press({ key: "c", code: "KeyC", ctrlKey: true });
      press({ key: "v", code: "KeyV", ctrlKey: true });
      press({ key: "d", code: "KeyD", ctrlKey: true });
      press({ key: "a", code: "KeyA", ctrlKey: true });
      press({ key: "Delete", code: "Delete" });
      press({ key: "h", code: "KeyH" });
      press({ key: "f", code: "KeyF" });
      for (const name of ["search", "shortcuts", "minimap", "inspector",
        "copy", "paste", "duplicate", "selectAll", "delete", "hand", "frame"]) {
        expect(count(name)).toBe(1);
      }
      // Held Escape closes one layer (deselect), not repeatedly.
      press({ key: "Escape", code: "Escape" });
      expect(count("select")).toBe(1);
    } finally { h.dispose(); }
  }, 60000);

  test("arrows/Tab/undo/zoom keep repeating", async () => {
    const { count, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      const press = (init: Record<string, unknown>) => {
        key(init);
        key({ ...init, repeat: true });
      };
      press({ key: "ArrowRight", code: "ArrowRight" });
      press({ key: "Tab", code: "Tab" });
      press({ key: "z", code: "KeyZ", ctrlKey: true });
      press({ key: "+", code: "Equal", shiftKey: true });
      press({ key: "@", code: "Digit2", shiftKey: true });
      expect(count("move")).toBe(2);
      expect(count("select")).toBe(2);
      expect(count("undo")).toBe(2);
      expect(count("zoom")).toBe(2);
      expect(count("zoomSel")).toBe(2);
    } finally { h.dispose(); }
  }, 60000);
});

describe("global shortcuts: typing scope", () => {
  test("input focus blocks canvas keys; Ctrl+K stays the explicit exception", async () => {
    const { calls, count, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      const input = new FakeElement();
      (input as { tagName: string }).tagName = "INPUT";
      const inInput = (init: Record<string, unknown>) =>
        key({ ...init, target: input });
      inInput({ key: "d", code: "KeyD", ctrlKey: true });
      inInput({ key: "Delete", code: "Delete" });
      inInput({ key: "h", code: "KeyH" });
      inInput({ key: "?", code: "Slash", shiftKey: true });
      inInput({ key: "Enter", code: "Enter" });
      expect(calls).toEqual([]);
      inInput({ key: "k", code: "KeyK", ctrlKey: true });
      expect(count("search")).toBe(1);
    } finally { h.dispose(); }
  }, 60000);
});

// Read-only action-gate audit (v1.6.98): chrome hides every
// mutating entry in read-only (card top bar, multi-select bar,
// context menu, left rail; export disabled in manual read-only;
// flip/import gate internally), and non-mutating actions stay
// live (copy, select-all, zoom/fit, external links). Enter
// opened the mutating inspector in read-only and the tool-key
// gate silently swallowed copy/select-all — pinned here.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, spy } from "./probe-harness";
import { mountHook95 } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";

type Fn = (...args: never[]) => unknown;
const nodes = richNodes();
const key = (init: Record<string, unknown>) =>
  dispatchWindowEvent("keydown", init);

function kbProps(extra: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const notices: string[] = [];
  const track = (name: string) => () => { calls.push(name); };
  return {
    calls, notices,
    props: {
      nodes, nodeById: new Map(nodes.map((n) => [n.id, n])),
      selectedId: 3, selectedIds: [3], selectedEdgeId: null,
      selectedNodes: [makeNode({ id: 3, kind: "image" })],
      clipboardRef: { current: { nodes: [makeNode({ id: 9 })], edges: [] } },
      spaceDownRef: { current: false },
      copySelectionToClipboard: () => { calls.push("copy"); return true; },
      cancelGesture: () => false,
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
      deleteEdge: spy(), batchUpdateNodes: spy(),
      undo: track("undo"), redo: track("redo"),
      pasteClipboard: track("paste"),
      duplicateSelection: track("duplicate"),
      deleteSelection: track("delete"),
      selectAllWhole: track("selectAll"),
      showNotice: (m: string) => { notices.push(m); },
      setOpenPanel: track("inspector"),
      readOnly: true, handTool: false, textToolArmed: false,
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

describe("read-only keyboard gate", () => {
  test("mutating keys blocked with notice; copy/select-all stay live", async () => {
    const { calls, notices, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      for (const init of [
        { key: "z", code: "KeyZ", metaKey: true },
        { key: "z", code: "KeyZ", metaKey: true, shiftKey: true },
        { key: "y", code: "KeyY", ctrlKey: true },
        { key: "v", code: "KeyV", metaKey: true },
        { key: "d", code: "KeyD", metaKey: true },
        { key: "Delete", code: "Delete" },
        { key: "Backspace", code: "Backspace" },
        { key: "ArrowRight", code: "ArrowRight" },
        { key: "Enter", code: "Enter" },
      ]) key(init);
      expect(calls).toEqual([]);
      expect(notices.join(" ")).toContain("只读模式不能改卡");
      key({ key: "c", code: "KeyC", metaKey: true });
      key({ key: "a", code: "KeyA", metaKey: true });
      expect(calls).toEqual(["copy", "selectAll"]);
    } finally { h.dispose(); }
  }, 60000);

  test("same keys still mutate when not read-only", async () => {
    const { calls, props } = kbProps({ readOnly: false });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key({ key: "z", code: "KeyZ", metaKey: true });
      key({ key: "v", code: "KeyV", metaKey: true });
      key({ key: "d", code: "KeyD", metaKey: true });
      key({ key: "Delete", code: "Delete" });
      expect(calls).toEqual(["undo", "paste", "duplicate", "delete"]);
    } finally { h.dispose(); }
  }, 60000);

});

// v1.7.29 layer-order keyboard access. Audit: single-card menus
// (more/context) already had four modes via CARD_LAYER_ACTIONS +
// moveLayer, the multi-select bar only batch front/back via
// stackSelection, the command palette had no layer command, and
// Ctrl/Cmd+[/] was unbound (plain [ ] are bindable tool keys,
// PageUp/PageDown/Home/End native-only). The keyboard now mirrors
// menu semantics exactly; lock is anti-drag, so menus and keys
// both still reorder a locked card.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, FakeElement } from "./probe-harness";
import { mountHook95 } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import {
  DEFAULT_SHORTCUTS,
  layerShortcutOf,
  rebindShortcut,
  shortcutActionOf,
} from "../client/src/lib/shortcuts";
import {
  CARD_LAYER_ACTIONS,
  stackOrderOf,
  stackZOf,
} from "../client/src/lib/card-actions";
import { translateText } from "../client/src/lib/i18n";

type Fn = (...args: never[]) => unknown;
const nodes = richNodes();

function kbProps(extra: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const notices: string[] = [];
  let prevented = 0;
  const track = (name: string) => () => { calls.push(name); };
  const key = (init: Record<string, unknown>) =>
    dispatchWindowEvent("keydown", {
      preventDefault: () => { prevented += 1; },
      ...init,
    });
  return {
    calls, notices, key,
    prevented: () => prevented,
    props: {
      nodes, nodeById: new Map(nodes.map((n) => [n.id, n])),
      selectedId: 3, selectedIds: [3], selectedEdgeId: null,
      selectedNodes: [makeNode({ id: 3, kind: "image" })],
      clipboardRef: { current: null },
      spaceDownRef: { current: false },
      copySelectionToClipboard: () => false,
      cancelGesture: () => false,
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
      deleteEdge: { mutate: track("deleteEdge") },
      batchUpdateNodes: { mutate: track("move") },
      moveLayer: (n: { id: number }, mode: string) =>
        calls.push(`layer:${n.id}:${mode}`),
      stackSelection: (targets: unknown[], mode: string) =>
        calls.push(`stack:${targets.length}:${mode}`),
      showNotice: (m: string) => { notices.push(m); },
      readOnly: false, handTool: false, textToolArmed: false,
      previewId: null, contextMenu: null, openPanel: null,
      showSearch: false, showHistory: false, showAiChat: false,
      showShortcuts: false, showHelp: false, showTemplates: false,
      showLayers: false, showAssets: false, showBookmarks: false,
      showShapeMenu: false, showBoards: false, showExportMenu: false,
      showTopMore: false, showMoreTools: false, showBatchMore: false,
      showBatchAlign: false, showGuide: false,
      ...extra,
    },
  };
}

const up = { key: "]", code: "BracketRight", ctrlKey: true };
const down = { key: "[", code: "BracketLeft", ctrlKey: true };
const top = { key: "}", code: "BracketRight", ctrlKey: true, shiftKey: true };
const bottom = { key: "{", code: "BracketLeft", metaKey: true, shiftKey: true };

describe("layerShortcutOf v1.7.29", () => {
  const base = {
    altKey: false, ctrlKey: true, metaKey: false,
    shiftKey: false, code: "BracketRight",
  };
  test("Ctrl/Cmd+] up, +[ down, +Shift top/bottom (e.code, not key)", () => {
    expect(layerShortcutOf(base)).toBe("up");
    expect(layerShortcutOf({ ...base, code: "BracketLeft" })).toBe("down");
    expect(layerShortcutOf({ ...base, shiftKey: true })).toBe("top");
    expect(layerShortcutOf({
      ...base, ctrlKey: false, metaKey: true, shiftKey: true,
      code: "BracketLeft",
    })).toBe("bottom");
  });

  test("conflict matrix: no mod / Alt / composing / other keys stay unclaimed", () => {
    expect(layerShortcutOf({ ...base, ctrlKey: false })).toBeNull();
    expect(layerShortcutOf({ ...base, altKey: true })).toBeNull();
    expect(layerShortcutOf({ ...base, isComposing: true })).toBeNull();
    for (const code of ["PageUp", "PageDown", "Home", "End", "KeyK"]) {
      expect(layerShortcutOf({ ...base, code })).toBeNull();
    }
    // Plain [ ] remain bindable tool keys; the combo is distinct.
    const rebound = rebindShortcut(DEFAULT_SHORTCUTS, "select", "]");
    expect(rebound.ok).toBe(true);
    if (rebound.ok) {
      expect(shortcutActionOf(rebound.bindings, "]")).toBe("select");
    }
    expect(layerShortcutOf(base)).toBe("up");
  });

  test("menu hints name the same keys", () => {
    expect(CARD_LAYER_ACTIONS.map((a) => [a.mode, a.hint])).toEqual([
      ["top", "Ctrl+Shift+]"], ["up", "Ctrl+]"],
      ["down", "Ctrl+["], ["bottom", "Ctrl+Shift+["],
    ]);
  });

  test("stackOrderOf/stackZOf: pinned floats, id breaks ties, input untouched", () => {
    const input: { id: number; z: number; data: Record<string, string> }[] = [
      { id: 3, z: 1, data: { pinned: "1" } },
      { id: 2, z: 5, data: {} },
      { id: 1, z: 5, data: {} },
    ];
    expect(stackOrderOf(input).map((n) => n.id)).toEqual([1, 2, 3]);
    expect(input.map((n) => n.id)).toEqual([3, 2, 1]);
    expect(stackZOf({ z: 1, data: { pinned: "1" } })).toBe(100001);
    expect(stackZOf({ z: 5, data: {} })).toBe(5);
  });
});

describe("layer keys in useKeyboardShortcuts", () => {
  test("single selection: four modes reach moveLayer, key claimed", async () => {
    const { calls, key, prevented, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(up); key(down); key(top); key(bottom);
      expect(calls).toEqual([
        "layer:3:up", "layer:3:down", "layer:3:top", "layer:3:bottom",
      ]);
      expect(prevented()).toBe(4);
      // Held key repeats like arrows/undo (each press is a real step).
      key({ ...up, repeat: true });
      expect(calls).toHaveLength(5);
    } finally { h.dispose(); }
  }, 60000);

  test("locked card still reorders (menu/panel allow it; lock is anti-drag)", async () => {
    const locked = makeNode({ id: 3, data: { layerLocked: "1" } });
    const { calls, key, props } = kbProps({ selectedNodes: [locked] });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(up);
      expect(calls).toEqual(["layer:3:up"]);
    } finally { h.dispose(); }
  }, 60000);

  test("multi-selection mirrors batch menu: front/back only, one-step explains", async () => {
    const two = [makeNode({ id: 3 }), makeNode({ id: 4 })];
    const { calls, notices, key, props } = kbProps({
      selectedIds: [3, 4], selectedNodes: two,
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(top); key(bottom); key(up); key({ ...up, repeat: true });
      expect(calls).toEqual(["stack:2:front", "stack:2:back"]);
      expect(notices).toEqual([
        "多选只能移到最上/最下，上移/下移一层请单选一张卡",
      ]);
    } finally { h.dispose(); }
  }, 60000);

  test("no selection: key not swallowed (browser keeps Cmd+[/])", async () => {
    const { calls, notices, key, prevented, props } = kbProps({
      selectedId: null, selectedIds: [], selectedNodes: [],
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(up); key(bottom);
      expect(calls).toEqual([]);
      expect(notices).toEqual([]);
      expect(prevented()).toBe(0);
    } finally { h.dispose(); }
  }, 60000);

  test("read-only: claimed with honest notice, nothing moves", async () => {
    const { calls, notices, key, prevented, props } = kbProps({
      readOnly: true,
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(up); key({ ...top, repeat: true });
      expect(calls).toEqual([]);
      expect(notices).toEqual(["只读模式不能改卡，先退出只读"]);
      expect(prevented()).toBe(2);
    } finally { h.dispose(); }
  }, 60000);

  test("typing / preview / composing / dialog focus: never triggers", async () => {
    const input = new FakeElement("input");
    const dialog = new FakeElement("div");
    dialog.setAttribute("role", "dialog");
    const inDialog = new FakeElement("button");
    dialog.appendChild(inDialog);
    for (const extra of [
      {},
      { previewId: 3 },
    ]) {
      const { calls, key, prevented, props } = kbProps(extra);
      const h = await mountHook95(useKeyboardShortcuts as Fn, props);
      try {
        if (extra.previewId == null) {
          key({ ...up, target: input });
          key({ ...up, isComposing: true });
          key({ ...up, keyCode: 229 });
          key({ ...up, target: inDialog });
        } else {
          key(up);
        }
        expect(calls).toEqual([]);
        expect(prevented()).toBe(0);
      } finally { h.dispose(); }
    }
  }, 60000);
});

describe("layer feedback is bilingual", () => {
  test("success / boundary / read-only / multi notices translate fully", () => {
    for (const zh of [
      "卡片已移到最上层", "卡片已移到最下层",
      "卡片已上移一层", "卡片已下移一层",
      "这张卡已在最上层", "这张卡已在最下层",
      "只读模式不能改卡，先退出只读",
      "多选只能移到最上/最下，上移/下移一层请单选一张卡",
      "所选卡已经在最上面了", "所选卡已经在最下面了",
      "已把 3 张卡移到最上面", "已把 3 张卡移到最下面",
      "上移 / 下移一层；加 Shift 移到最上 / 最下（多选只到最上/最下）",
      "图层面板管叠放与锁定，选中卡也可键盘调层级。",
      "图层键盘：Ctrl+] 上移、Ctrl+[ 下移，加 Shift 到最上/最下",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("卡片已上移一层", "en")).toBe("Card brought forward");
  });
});

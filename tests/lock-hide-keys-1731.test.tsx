// v1.7.31 lock/hide keyboard access. Audit: position lock
// (data.layerLocked) had bar/multi-bar/layers-row entries with
// batch semantics in toggleLayerLocks; hide (data.hidden) had
// eye entries only, single-card toggleHidden. data.locked is
// the character/subject prompt lock (inspector entry; its old
// toggleLock prop chain was dead and is removed). Ctrl/Cmd+
// Shift+L/H (Figma) was unbound; Shift+H flip and plain H/L
// tool keys stay distinct. No new entry point, hints only.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, FakeElement } from "./probe-harness";
import { mountHook95, type HookFn } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useLayers } from "../client/src/hooks/useLayers";
import { useSelectionActions } from "../client/src/hooks/useSelectionActions";
import {
  DEFAULT_SHORTCUTS, lockHideShortcutOf, rebindShortcut,
  shortcutActionOf,
} from "../client/src/lib/shortcuts";
import { flipKeyAxis } from "../client/src/lib/card-flip";
import { writeShortcuts } from "../client/src/lib/prefs";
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
  const two = [makeNode({ id: 3 }), makeNode({ id: 4 })];
  return {
    calls, notices, key,
    prevented: () => prevented,
    props: {
      nodes, nodeById: new Map(nodes.map((n) => [n.id, n])),
      selectedId: 3, selectedIds: [3, 4], selectedEdgeId: null,
      selectedNodes: two,
      clipboardRef: { current: null },
      spaceDownRef: { current: false },
      copySelectionToClipboard: () => false,
      cancelGesture: () => false,
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
      deleteEdge: { mutate: track("deleteEdge") },
      batchUpdateNodes: { mutate: track("move") },
      toggleLayerLocks: (t: unknown[]) => calls.push(`lock:${t.length}`),
      toggleHidden: (t: unknown[]) => calls.push(`hide:${t.length}`),
      flipSelection: (axis: string) => calls.push(`flip:${axis}`),
      setHandTool: track("hand"), setTextToolArmed: track("textArm"),
      setConnectFromId: track("connect"),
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

const combo = (code: string, extra: Record<string, unknown> = {}) =>
  ({ key: code.slice(3), code, ctrlKey: true, shiftKey: true, ...extra });

describe("lockHideShortcutOf v1.7.31", () => {
  const base = {
    altKey: false, ctrlKey: true, metaKey: false,
    shiftKey: true, code: "KeyL",
  };
  test("Ctrl/Cmd+Shift+L/H map to lock/hide (e.code, not key)", () => {
    expect(lockHideShortcutOf(base)).toBe("lock");
    expect(lockHideShortcutOf({ ...base, code: "KeyH" })).toBe("hide");
    expect(lockHideShortcutOf({ ...base, ctrlKey: false, metaKey: true }))
      .toBe("lock");
    expect(lockHideShortcutOf({
      ...base, ctrlKey: false, metaKey: true, code: "KeyH",
    })).toBe("hide");
  });

  test("conflict matrix: missing/extra modifiers, composing, other keys", () => {
    expect(lockHideShortcutOf({ ...base, ctrlKey: false })).toBeNull();
    expect(lockHideShortcutOf({ ...base, shiftKey: false })).toBeNull();
    expect(lockHideShortcutOf({ ...base, altKey: true })).toBeNull();
    expect(lockHideShortcutOf({ ...base, isComposing: true })).toBeNull();
    for (const code of ["KeyV", "KeyM", "KeyZ", "BracketRight", "Digit1"]) {
      expect(lockHideShortcutOf({ ...base, code })).toBeNull();
    }
    // Shift+H stays flip; Ctrl+Shift+H is not flip; plain H/L
    // stay bindable tool keys.
    expect(flipKeyAxis({ ...base, ctrlKey: false, code: "KeyH" })).toBe("h");
    expect(flipKeyAxis({ ...base, code: "KeyH" })).toBeNull();
    const rebound = rebindShortcut(DEFAULT_SHORTCUTS, "hand", "l");
    expect(rebound.ok).toBe(true);
    if (rebound.ok) {
      expect(shortcutActionOf(rebound.bindings, "l")).toBe("hand");
    }
    expect(lockHideShortcutOf(base)).toBe("lock");
  });
});

describe("lock/hide keys in useKeyboardShortcuts", () => {
  test("multi-selection: both keys reach the batch toggles once", async () => {
    const { calls, key, prevented, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(combo("KeyL"));
      key(combo("KeyH", { ctrlKey: false, metaKey: true }));
      expect(calls).toEqual(["lock:2", "hide:2"]);
      expect(prevented()).toBe(2);
      // Held key: claimed but never toggles back.
      key(combo("KeyL", { repeat: true }));
      key(combo("KeyH", { repeat: true }));
      expect(calls).toHaveLength(2);
      expect(prevented()).toBe(4);
    } finally { h.dispose(); }
  }, 60000);

  test("single selection works; no selection: key not swallowed", async () => {
    const one = kbProps({
      selectedIds: [3], selectedNodes: [makeNode({ id: 3 })],
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, one.props);
    try {
      one.key(combo("KeyL")); one.key(combo("KeyH"));
      expect(one.calls).toEqual(["lock:1", "hide:1"]);
      expect(one.prevented()).toBe(2);
    } finally { h.dispose(); }
    const none = kbProps({ selectedId: null, selectedIds: [], selectedNodes: [] });
    const h2 = await mountHook95(useKeyboardShortcuts as Fn, none.props);
    try {
      none.key(combo("KeyL")); none.key(combo("KeyH"));
      expect(none.calls).toEqual([]);
      expect(none.notices).toEqual([]);
      expect(none.prevented()).toBe(0);
    } finally { h2.dispose(); }
  }, 60000);

  test("read-only: claimed with honest notice, nothing toggles", async () => {
    const { calls, notices, key, prevented, props } = kbProps({
      readOnly: true,
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(combo("KeyL")); key(combo("KeyH", { repeat: true }));
      key(combo("KeyH"));
      expect(calls).toEqual([]);
      expect(notices).toEqual([
        "只读模式不能改卡，先退出只读",
        "只读模式不能改卡，先退出只读",
      ]);
      expect(prevented()).toBe(3);
    } finally { h.dispose(); }
  }, 60000);

  test("typing / preview / composing / dialog / menu: never triggers", async () => {
    const input = new FakeElement("input");
    const dialog = new FakeElement("div");
    dialog.setAttribute("role", "dialog");
    const inDialog = new FakeElement("button");
    dialog.appendChild(inDialog);
    const menu = new FakeElement("div");
    menu.setAttribute("role", "menu");
    const inMenu = new FakeElement("button");
    menu.appendChild(inMenu);
    for (const extra of [{}, { previewId: 3 }]) {
      const { calls, key, prevented, props } = kbProps(extra);
      const h = await mountHook95(useKeyboardShortcuts as Fn, props);
      try {
        if (extra.previewId == null) {
          key(combo("KeyL", { target: input }));
          key(combo("KeyH", { isComposing: true }));
          key(combo("KeyL", { keyCode: 229 }));
          key(combo("KeyL", { target: inDialog }));
          key(combo("KeyH", { target: inMenu }));
        } else {
          key(combo("KeyL")); key(combo("KeyH"));
        }
        expect(calls).toEqual([]);
        expect(prevented()).toBe(0);
      } finally { h.dispose(); }
    }
  }, 60000);

  test("custom tool key on L: plain L is the tool, combo still locks", async () => {
    const { calls, key, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      writeShortcuts({ ...DEFAULT_SHORTCUTS, hand: "l" });
      key(combo("KeyL"));
      key({ key: "l", code: "KeyL" });
      expect(calls).toEqual(["lock:2", "hand", "textArm", "connect"]);
    } finally {
      h.dispose();
      writeShortcuts({ ...DEFAULT_SHORTCUTS });
    }
  }, 60000);
});

describe("batch toggle semantics (bars/eyes/keys share them)", () => {
  async function runLock(targets: ReturnType<typeof makeNode>[]) {
    const updates: { id: number; data: Record<string, string> }[] = [];
    const h = await mountHook95(useLayers as Fn, {
      nodes: targets,
      nodeById: new Map(targets.map((n) => [n.id, n])),
      updateNode: { mutate: (a: never) => updates.push(a) },
    });
    try {
      (h.value() as Record<string, HookFn>).toggleLayerLocks?.(targets as never);
      return { updates, notices: h.notices.flat().map(String) };
    } finally { h.dispose(); }
  }

  async function runHide(
    targets: ReturnType<typeof makeNode>[], selectedIds: number[],
  ) {
    const updates: { id: number; data: Record<string, string> }[] = [];
    const selections: number[][] = [];
    const h = await mountHook95(useSelectionActions as Fn, {
      nodes: targets, edges: [], selectedId: selectedIds[0] ?? null,
      selectedIds,
      nodeById: new Map(targets.map((n) => [n.id, n])),
      updateNode: { mutate: (a: never) => updates.push(a) },
      setSelection: (ids: number[]) => selections.push(ids),
      showBatchMore: false, showBatchAlign: false,
    });
    try {
      (h.value() as Record<string, HookFn>).toggleHidden?.(targets as never);
      return { updates, selections, notices: h.notices.flat().map(String) };
    } finally { h.dispose(); }
  }

  test("lock: mixed locks all (only unlocked saved), all-locked unlocks", async () => {
    const mixed = [
      makeNode({ id: 3, data: { layerLocked: "1" } }),
      makeNode({ id: 4 }),
    ];
    const a = await runLock(mixed);
    expect(a.updates.map((u) => [u.id, u.data.layerLocked]))
      .toEqual([[4, "1"]]);
    expect(a.notices).toEqual(["已锁定 2 张卡，不能拖动/缩放"]);
    const locked = mixed.map((n) => ({ ...n, data: { layerLocked: "1" } }));
    const b = await runLock(locked as never);
    expect(b.updates.map((u) => [u.id, u.data.layerLocked]))
      .toEqual([[3, ""], [4, ""]]);
    expect(b.notices).toEqual(["已解锁 2 张卡"]);
    const single = await runLock([makeNode({ id: 3 })]);
    expect(single.notices).toEqual(["卡片已锁定，不能拖动/缩放"]);
  }, 60000);

  test("hide: mixed hides all + clears selection, all-hidden shows", async () => {
    const mixed = [
      makeNode({ id: 3, title: "甲", data: { hidden: "1" } }),
      makeNode({ id: 4, title: "乙" }),
    ];
    const a = await runHide(mixed, [3, 4]);
    expect(a.updates.map((u) => [u.id, u.data.hidden])).toEqual([[4, "1"]]);
    expect(a.selections).toEqual([[]]);
    expect(a.notices).toEqual(["已隐藏 2 张卡，在资产管理里点眼睛恢复"]);
    const hidden = mixed.map((n) => ({ ...n, data: { hidden: "1" } }));
    const b = await runHide(hidden as never, [3, 4]);
    expect(b.updates.map((u) => [u.id, u.data.hidden]))
      .toEqual([[3, ""], [4, ""]]);
    expect(b.selections).toEqual([]);
    expect(b.notices).toEqual(["已显示 2 张卡"]);
  }, 60000);

  test("hide single keeps eye copy; unselected card keeps selection", async () => {
    const card = makeNode({ id: 3, title: "甲" });
    const a = await runHide([card], [3]);
    expect(a.selections).toEqual([[]]);
    expect(a.notices).toEqual(["已隐藏「甲」，在资产管理里点眼睛恢复"]);
    const b = await runHide([card], [9]);
    expect(b.selections).toEqual([]);
    const shown = await runHide(
      [{ ...card, data: { hidden: "1" } }] as never, [3],
    );
    expect(shown.notices).toEqual(["已显示「甲」"]);
    const empty = await runHide([], []);
    expect(empty.updates).toEqual([]);
    expect(empty.notices).toEqual([]);
  }, 60000);
});

describe("lock/hide feedback is bilingual", () => {
  test("notices / panel / help / hints translate fully", () => {
    for (const zh of [
      "卡片已锁定，不能拖动/缩放", "卡片已解锁",
      "已锁定 2 张卡，不能拖动/缩放", "已解锁 2 张卡",
      "已隐藏 2 张卡，在资产管理里点眼睛恢复", "已显示 2 张卡",
      "锁定 / 解锁、隐藏 / 显示选中卡（多选混合状态先全部锁定 / 隐藏）",
      "图层面板管叠放与锁定，选中卡也可键盘调层级、锁定与隐藏。",
      "Ctrl+] 上移 · Ctrl+[ 下移 · Ctrl+Shift+L 锁定 · Ctrl+Shift+H 隐藏",
      "位置已锁定（防误拖），点解锁（Ctrl+Shift+L）",
      "锁定位置（防误拖/缩放；提示词防改在属性面板，Ctrl+Shift+L）",
      "解锁卡片（Ctrl+Shift+L）", "锁定卡片（防误拖，Ctrl+Shift+L）",
      "显示卡片（Ctrl+Shift+H）", "隐藏卡片（Ctrl+Shift+H）",
      "所选卡片已锁定，点全部解锁（Ctrl+Shift+L）",
      "锁定所选卡片（防误拖/缩放，Ctrl+Shift+L）",
      "显示这张卡（Ctrl+Shift+H）", "隐藏这张卡（Ctrl+Shift+H）",
      "只读模式不能改卡，先退出只读",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("卡片已解锁", "en")).toBe("Card unlocked");
  });
});

// v1.7.30 align keyboard access. Audit: multi-select align menu
// existed (alignSelection + planAlign single source, locked cards
// excluded), flip already had Shift+H/V, command palette had no
// align command, Alt+A/D/W/S/H/V was unbound (only Alt+M minimap).
// Keys now mirror menu semantics; no new entry point, menu items
// only gain the key hint.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, FakeElement } from "./probe-harness";
import { mountHook95, type HookFns } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useLibraryActions } from "../client/src/hooks/useLibraryActions";
import {
  DEFAULT_SHORTCUTS, alignHintOf, alignShortcutOf, rebindShortcut,
  shortcutActionOf,
} from "../client/src/lib/shortcuts";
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
      alignSelection: (mode: string) => calls.push(`align:${mode}`),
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

const alt = (code: string, extra: Record<string, unknown> = {}) =>
  ({ key: code.slice(3).toLowerCase(), code, altKey: true, ...extra });

describe("alignShortcutOf v1.7.30", () => {
  const base = {
    altKey: true, ctrlKey: false, metaKey: false,
    shiftKey: false, code: "KeyA",
  };
  test("Alt+A/D/W/S/H/V map to the six menu modes (e.code, not key)", () => {
    const want: [string, string][] = [
      ["KeyA", "left"], ["KeyD", "right"], ["KeyW", "top"],
      ["KeyS", "bottom"], ["KeyH", "center-x"], ["KeyV", "middle-y"],
    ];
    for (const [code, mode] of want) {
      expect(alignShortcutOf({ ...base, code })).toBe(mode as never);
      expect(alignHintOf(mode as never)).toBe(`Alt+${code.slice(3)}`);
    }
    // Modes without a key show no hint in the menu.
    for (const mode of ["center-both", "distribute-x", "smart"]) {
      expect(alignHintOf(mode as never)).toBeNull();
    }
  });

  test("conflict matrix: extra modifiers / composing / other keys unclaimed", () => {
    expect(alignShortcutOf({ ...base, altKey: false })).toBeNull();
    expect(alignShortcutOf({ ...base, ctrlKey: true })).toBeNull();
    expect(alignShortcutOf({ ...base, metaKey: true })).toBeNull();
    expect(alignShortcutOf({ ...base, shiftKey: true })).toBeNull();
    expect(alignShortcutOf({ ...base, isComposing: true })).toBeNull();
    for (const code of ["KeyM", "KeyF", "KeyT", "Digit1", "BracketRight"]) {
      expect(alignShortcutOf({ ...base, code })).toBeNull();
    }
    // Plain letters stay bindable tool keys; Alt+letter is distinct.
    const rebound = rebindShortcut(DEFAULT_SHORTCUTS, "select", "a");
    expect(rebound.ok).toBe(true);
    if (rebound.ok) {
      expect(shortcutActionOf(rebound.bindings, "a")).toBe("select");
    }
    expect(alignShortcutOf(base)).toBe("left");
  });
});

describe("align keys in useKeyboardShortcuts", () => {
  test("multi-selection: six keys reach alignSelection, claimed once each", async () => {
    const { calls, key, prevented, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      for (const code of ["KeyA", "KeyD", "KeyW", "KeyS", "KeyH", "KeyV"]) {
        key(alt(code));
      }
      expect(calls).toEqual([
        "align:left", "align:right", "align:top",
        "align:bottom", "align:center-x", "align:middle-y",
      ]);
      expect(prevented()).toBe(6);
      // Held key: claimed but not re-fired (align is idempotent).
      key(alt("KeyA", { repeat: true }));
      expect(calls).toHaveLength(6);
      expect(prevented()).toBe(7);
    } finally { h.dispose(); }
  }, 60000);

  test("no selection: key not swallowed; single selection explains via alignSelection", async () => {
    const none = kbProps({ selectedId: null, selectedIds: [], selectedNodes: [] });
    const h = await mountHook95(useKeyboardShortcuts as Fn, none.props);
    try {
      none.key(alt("KeyA")); none.key(alt("KeyH"));
      expect(none.calls).toEqual([]);
      expect(none.notices).toEqual([]);
      expect(none.prevented()).toBe(0);
    } finally { h.dispose(); }
    const one = kbProps({
      selectedIds: [3], selectedNodes: [makeNode({ id: 3 })],
    });
    const h2 = await mountHook95(useKeyboardShortcuts as Fn, one.props);
    try {
      one.key(alt("KeyA"));
      expect(one.calls).toEqual(["align:left"]);
      expect(one.prevented()).toBe(1);
    } finally { h2.dispose(); }
  }, 60000);

  test("read-only: claimed with honest notice, nothing aligns", async () => {
    const { calls, notices, key, prevented, props } = kbProps({
      readOnly: true,
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(alt("KeyD")); key(alt("KeyD", { repeat: true }));
      expect(calls).toEqual([]);
      expect(notices).toEqual(["只读模式不能改卡，先退出只读"]);
      expect(prevented()).toBe(2);
    } finally { h.dispose(); }
  }, 60000);

  test("typing / preview / composing / dialog / menu focus: never triggers", async () => {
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
          key(alt("KeyA", { target: input }));
          key(alt("KeyA", { isComposing: true }));
          key(alt("KeyA", { keyCode: 229 }));
          key(alt("KeyA", { target: inDialog }));
          key(alt("KeyA", { target: inMenu }));
        } else {
          key(alt("KeyA"));
        }
        expect(calls).toEqual([]);
        expect(prevented()).toBe(0);
      } finally { h.dispose(); }
    }
  }, 60000);

  test("custom tool key on A: plain A selects, Alt+A still aligns", async () => {
    const { calls, key, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      writeShortcuts({ ...DEFAULT_SHORTCUTS, select: "a" });
      key(alt("KeyA"));
      key({ key: "a", code: "KeyA" });
      expect(calls).toEqual(["align:left", "hand", "textArm", "connect"]);
    } finally {
      h.dispose();
      writeShortcuts({ ...DEFAULT_SHORTCUTS });
    }
  }, 60000);
});

describe("alignSelection feedback (menu + keys share it)", () => {
  async function runAlign(
    selectedNodes: ReturnType<typeof makeNode>[], mode: string,
  ) {
    const batches: unknown[] = [];
    const h = await mountHook95(useLibraryActions as Fn, {
      activeBoardId: 1, readOnly: false, nodes, edges: [],
      nodeById: new Map(selectedNodes.map((n) => [n.id, n])),
      selected: null, selectedNodes,
      batchUpdateNodes: { mutate: (a: unknown) => batches.push(a) },
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
    });
    try {
      (h.value() as HookFns).alignSelection(mode as never);
      return { batches, notices: h.notices.flat().map(String) };
    } finally { h.dispose(); }
  }

  test("already aligned: honest notice, no save (no empty undo step)", async () => {
    const cards = [
      makeNode({ id: 3, x: 100, y: 0, w: 100, h: 80 }),
      makeNode({ id: 4, x: 100, y: 200, w: 100, h: 80 }),
    ];
    const { batches, notices } = await runAlign(cards, "left");
    expect(batches).toEqual([]);
    expect(notices).toEqual(["已经是这个排布了，没有移动"]);
  }, 60000);

  test("single card / frames only / locked: explains, saves nothing", async () => {
    const one = [makeNode({ id: 3, x: 0, y: 0 })];
    const single = await runAlign(one, "left");
    expect(single.batches).toEqual([]);
    expect(single.notices).toEqual(["对齐至少选 2 张卡，分组框不参与"]);
    const locked = [
      makeNode({ id: 3, x: 0, y: 0, data: { layerLocked: "1" } }),
      makeNode({ id: 4, x: 300, y: 0 }),
    ];
    const lockedRun = await runAlign(locked, "left");
    expect(lockedRun.batches).toEqual([]);
    expect(lockedRun.notices).toEqual([
      "锁定卡不参与对齐，先解锁或多选几张未锁定的卡",
    ]);
  }, 60000);

  test("real align: one batch save, locked card skipped with suffix", async () => {
    const cards = [
      makeNode({ id: 3, x: 0, y: 0, w: 100, h: 80 }),
      makeNode({ id: 4, x: 300, y: 50, w: 100, h: 80 }),
      makeNode({
        id: 5, x: 900, y: 0, w: 100, h: 80, data: { layerLocked: "1" },
      }),
    ];
    const { batches, notices } = await runAlign(cards, "left");
    expect(batches).toHaveLength(1);
    const updates = (batches[0] as { updates: { id: number; x: number }[] })
      .updates;
    expect(updates.map((u) => [u.id, u.x])).toEqual([[3, 0], [4, 0]]);
    expect(notices).toEqual(["已左对齐；1 张锁定卡没动"]);
  }, 60000);
});

describe("align feedback is bilingual", () => {
  test("success / locked / already / panel / help copy translates fully", () => {
    for (const zh of [
      "已左对齐", "已右对齐", "已顶对齐", "已底对齐",
      "已水平居中对齐", "已垂直居中对齐", "已左对齐；1 张锁定卡没动",
      "锁定卡不参与对齐，先解锁或多选几张未锁定的卡",
      "对齐至少选 2 张卡，分组框不参与",
      "已经是这个排布了，没有移动",
      "多选对齐左 / 右 / 上 / 下 / 水平居中 / 垂直居中",
      "框选批量出图导出对齐改名，多选也可键盘对齐。",
      "Alt+A 左 · Alt+D 右 · Alt+W 上 · Alt+S 下 · Alt+H 水平居中 · Alt+V 垂直居中",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("已左对齐", "en")).toBe("Aligned left");
  });
});

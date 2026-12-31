// v1.7.32 group/ungroup keyboard access. Audit: groupSelection/
// ungroupSelection had only the multi-select bar menu entry (no
// keyboard, no command-palette entry); Ctrl/Cmd+G / +Shift+G was
// unbound and plain G stays a bindable tool key. Figma keys added
// on the same single-source actions, hints only, no new entry.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent, FakeElement } from "./probe-harness";
import { mountHook95, type HookFn } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useSelectionActions } from "../client/src/hooks/useSelectionActions";
import {
  DEFAULT_SHORTCUTS, groupShortcutOf, rebindShortcut,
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
  const two = [3, 4].map((id) => makeNode({ id, data: { groupId: "" } }));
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
      groupSelection: (t: unknown[]) => calls.push(`group:${t.length}`),
      ungroupSelection: (t: unknown[]) => calls.push(`ungroup:${t.length}`),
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

const combo = (extra: Record<string, unknown> = {}) =>
  ({ key: "g", code: "KeyG", ctrlKey: true, ...extra });

describe("groupShortcutOf v1.7.32", () => {
  const base = {
    altKey: false, ctrlKey: true, metaKey: false,
    shiftKey: false, code: "KeyG",
  };
  test("Ctrl/Cmd+G groups, +Shift ungroups (e.code, not key)", () => {
    expect(groupShortcutOf(base)).toBe("group");
    expect(groupShortcutOf({ ...base, shiftKey: true })).toBe("ungroup");
    expect(groupShortcutOf({ ...base, ctrlKey: false, metaKey: true }))
      .toBe("group");
    expect(groupShortcutOf({
      ...base, ctrlKey: false, metaKey: true, shiftKey: true,
    })).toBe("ungroup");
  });

  test("conflict matrix: missing/extra modifiers, composing, other keys", () => {
    expect(groupShortcutOf({ ...base, ctrlKey: false })).toBeNull();
    expect(groupShortcutOf({ ...base, altKey: true })).toBeNull();
    expect(groupShortcutOf({ ...base, isComposing: true })).toBeNull();
    for (const code of ["KeyL", "KeyH", "KeyV", "BracketRight", "Digit1"]) {
      expect(groupShortcutOf({ ...base, code })).toBeNull();
    }
    // Plain G stays a bindable tool key, distinct from the combo.
    const rebound = rebindShortcut(DEFAULT_SHORTCUTS, "hand", "g");
    expect(rebound.ok).toBe(true);
    if (rebound.ok) {
      expect(shortcutActionOf(rebound.bindings, "g")).toBe("hand");
    }
    expect(groupShortcutOf(base)).toBe("group");
  });
});

describe("group keys in useKeyboardShortcuts", () => {
  test("multi-selection groups; grouped selection ungroups; hold does not repeat", async () => {
    const grouped = [
      makeNode({ id: 3, data: { groupId: "g1" } }),
      makeNode({ id: 4, data: { groupId: "g1" } }),
    ];
    const a = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, a.props);
    try {
      a.key(combo());
      expect(a.calls).toEqual(["group:2"]);
      expect(a.prevented()).toBe(1);
      a.key(combo({ repeat: true }));
      expect(a.calls).toHaveLength(1);
      expect(a.prevented()).toBe(2);
      // Ungroup with nothing grouped: key not swallowed.
      a.key(combo({ shiftKey: true, key: "G" }));
      expect(a.calls).toHaveLength(1);
      expect(a.prevented()).toBe(2);
      expect(a.notices).toEqual([]);
    } finally { h.dispose(); }
    const b = kbProps({ selectedNodes: grouped });
    const h2 = await mountHook95(useKeyboardShortcuts as Fn, b.props);
    try {
      b.key(combo({ shiftKey: true, key: "G", ctrlKey: false, metaKey: true }));
      b.key(combo({ shiftKey: true, key: "G", repeat: true }));
      expect(b.calls).toEqual(["ungroup:2"]);
      expect(b.prevented()).toBe(2);
    } finally { h2.dispose(); }
  }, 60000);

  test("single grouped card ungroups; single ungrouped / no selection: not swallowed", async () => {
    const one = kbProps({
      selectedIds: [3],
      selectedNodes: [makeNode({ id: 3, data: { groupId: "g1" } })],
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, one.props);
    try {
      one.key(combo({ shiftKey: true, key: "G" }));
      expect(one.calls).toEqual(["ungroup:1"]);
      expect(one.prevented()).toBe(1);
      // Grouping one card cannot act: Ctrl+G stays free.
      one.key(combo());
      expect(one.calls).toHaveLength(1);
      expect(one.prevented()).toBe(1);
    } finally { h.dispose(); }
    const none = kbProps({ selectedId: null, selectedIds: [], selectedNodes: [] });
    const h2 = await mountHook95(useKeyboardShortcuts as Fn, none.props);
    try {
      none.key(combo());
      none.key(combo({ shiftKey: true, key: "G" }));
      expect(none.calls).toEqual([]);
      expect(none.notices).toEqual([]);
      expect(none.prevented()).toBe(0);
    } finally { h2.dispose(); }
  }, 60000);

  test("read-only: claimed only when it could act, honest notice, nothing changes", async () => {
    const { calls, notices, key, prevented, props } = kbProps({
      readOnly: true,
    });
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      key(combo());
      key(combo({ repeat: true }));
      // Ungroup cannot act on an ungrouped selection: not claimed.
      key(combo({ shiftKey: true, key: "G" }));
      expect(calls).toEqual([]);
      expect(notices).toEqual(["只读模式不能改卡，先退出只读"]);
      expect(prevented()).toBe(2);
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
          key(combo({ target: input }));
          key(combo({ isComposing: true }));
          key(combo({ keyCode: 229 }));
          key(combo({ target: inDialog }));
          key(combo({ target: inMenu }));
        } else {
          key(combo());
        }
        expect(calls).toEqual([]);
        expect(prevented()).toBe(0);
      } finally { h.dispose(); }
    }
  }, 60000);

  test("custom tool key on G: plain G is the tool, combo still groups", async () => {
    const { calls, key, props } = kbProps();
    const h = await mountHook95(useKeyboardShortcuts as Fn, props);
    try {
      writeShortcuts({ ...DEFAULT_SHORTCUTS, hand: "g" });
      key(combo());
      key({ key: "g", code: "KeyG" });
      expect(calls).toEqual(["group:2", "hand", "textArm", "connect"]);
    } finally {
      h.dispose();
      writeShortcuts({ ...DEFAULT_SHORTCUTS });
    }
  }, 60000);
});

describe("group semantics (menu and keys share them)", () => {
  async function run(
    all: ReturnType<typeof makeNode>[],
    targets: ReturnType<typeof makeNode>[],
    action: string,
  ) {
    const updates: { id: number; data: Record<string, string> }[] = [];
    const h = await mountHook95(useSelectionActions as Fn, {
      nodes: all, edges: [], selectedId: targets[0]?.id ?? null,
      selectedIds: targets.map((n) => n.id),
      nodeById: new Map(all.map((n) => [n.id, n])),
      updateNode: { mutate: (a: never) => updates.push(a) },
      setSelection: () => {},
      showBatchMore: false, showBatchAlign: false,
    });
    try {
      (h.value() as Record<string, HookFn>)[action]?.(targets as never);
      return { updates, notices: h.notices.flat().map(String) };
    } finally { h.dispose(); }
  }

  test("group: shared new groupId, locked card included as in the menu", async () => {
    const a = makeNode({ id: 3, data: { layerLocked: "1" } });
    const b = makeNode({ id: 4, data: { groupId: "g7" } });
    const r = await run([a, b], [a, b], "groupSelection");
    expect(r.updates.map((u) => [u.id, u.data.groupId, u.data.layerLocked]))
      .toEqual([[3, "g8", "1"], [4, "g8", undefined]]);
    expect(r.notices).toEqual([
      "已编组 2 张卡，点任意一张整组选中、一起拖动",
    ]);
    const single = await run([a], [a], "groupSelection");
    expect(single.updates).toEqual([]);
    expect(single.notices).toEqual([]);
  }, 60000);

  test("ungroup: whole group dissolved, not just the selected member", async () => {
    const all = [
      makeNode({ id: 3, data: { groupId: "g1" } }),
      makeNode({ id: 4, data: { groupId: "g1" } }),
      makeNode({ id: 5, data: { groupId: "" } }),
    ];
    const first = all[0];
    if (!first) throw new Error("fixture");
    const r = await run(all, [first], "ungroupSelection");
    expect(r.updates.map((u) => [u.id, u.data.groupId]))
      .toEqual([[3, ""], [4, ""]]);
    expect(r.notices).toEqual(["已解组 2 张卡"]);
    const plain = all[2];
    if (!plain) throw new Error("fixture");
    const none = await run(all, [plain], "ungroupSelection");
    expect(none.updates).toEqual([]);
    expect(none.notices).toEqual([]);
  }, 60000);
});

describe("group feedback is bilingual", () => {
  test("notices / panel / help / hints translate fully", () => {
    for (const zh of [
      "已编组 2 张卡，点任意一张整组选中、一起拖动",
      "已解组 2 张卡",
      "编组 / 解组选中卡（编组至少选 2 张，解组需选中已编组卡）",
      "框组整组拖动导出；编组整组选中、一起拖动，解组整组解散。",
      "F 框成一组 · Ctrl+G 编组 · Ctrl+Shift+G 解组",
      "把所选卡片编成一组，整组选中一起拖动（Ctrl+G）",
      "解散所选卡片所在的编组（Ctrl+Shift+G）",
      "只读模式不能改卡，先退出只读",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
  });
});

// Behaviour tests (review items 17/18): interaction state
// transitions exercised for real — keyboard shortcut
// resolution/rebinding, menu arrow-key navigation, drag
// snapping geometry, and localStorage payload validation
// against corrupted samples. No DOM environment is installed
// (happy-dom/jsdom are not dependencies and CI cannot install
// file: deps), so these cover the pure logic layer the DOM
// wiring delegates to; new coverage should land here instead
// of source-string assertions (ratcheted in scripts/lint.mjs).
import { describe, expect, test } from "bun:test";
import { snapDelta } from "../client/src/lib/canvas-snap";
import { isMenuNavKey, nextMenuIndex } from "../client/src/lib/menu-nav";
import {
  isStringRecord,
  parseInspectorDraft,
  parseOfflineCache,
  stringRecordOf,
} from "../client/src/lib/prefs";
import {
  DEFAULT_SHORTCUTS,
  isMinimapToggleKey,
  normalizeShortcutKey,
  parseShortcuts,
  rebindShortcut,
  shortcutActionOf,
} from "../client/src/lib/shortcuts";

describe("keyboard shortcuts resolve and rebind", () => {
  test("plain keys map to tools, reserved/modifier keys do not", () => {
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "v")).toBe("select");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "H")).toBe("hand");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "=")).toBe("zoomIn");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "0")).toBe("fit");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "Escape")).toBeNull();
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, " ")).toBeNull();
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "q")).toBeNull();
  });

  test("rebind refuses conflicts and reserved keys without mutating", () => {
    const conflict = rebindShortcut(DEFAULT_SHORTCUTS, "text", "v");
    expect(conflict.ok).toBe(false);
    const reserved = rebindShortcut(DEFAULT_SHORTCUTS, "text", "?");
    expect(reserved.ok).toBe(false);
    const ok = rebindShortcut(DEFAULT_SHORTCUTS, "text", "g");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(shortcutActionOf(ok.bindings, "g")).toBe("text");
      expect(shortcutActionOf(ok.bindings, "t")).toBeNull();
    }
    expect(DEFAULT_SHORTCUTS.text).toBe("t");
  });

  test("corrupted persisted bindings fall back per action", () => {
    expect(parseShortcuts(null)).toEqual(DEFAULT_SHORTCUTS);
    expect(parseShortcuts("{not json")).toEqual(DEFAULT_SHORTCUTS);
    expect(parseShortcuts('"a string"')).toEqual(DEFAULT_SHORTCUTS);
    const parsed = parseShortcuts(
      JSON.stringify({ select: "a", hand: "a", text: 42, zoomIn: "=" }),
    );
    expect(parsed.select).toBe("a");
    expect(parsed.hand).toBe("h"); // duplicate key keeps default
    expect(parsed.text).toBe("t"); // non-string keeps default
    expect(parsed.zoomIn).toBe("+");
  });

  test("normalize and minimap combo guard modifiers", () => {
    expect(normalizeShortcutKey(" V ")).toBe("v");
    expect(normalizeShortcutKey("ab")).toBeNull();
    expect(normalizeShortcutKey("Enter")).toBeNull();
    const base = {
      altKey: true, ctrlKey: false, metaKey: false,
      shiftKey: false, code: "KeyM",
    };
    expect(isMinimapToggleKey(base)).toBe(true);
    expect(isMinimapToggleKey({ ...base, ctrlKey: true })).toBe(false);
    expect(isMinimapToggleKey({ ...base, isComposing: true })).toBe(false);
    expect(isMinimapToggleKey({ ...base, code: "KeyN" })).toBe(false);
  });
});

describe("menu arrow-key navigation", () => {
  test("down/up wrap, home/end jump, unfocused enters at an end", () => {
    expect(isMenuNavKey("ArrowDown")).toBe(true);
    expect(isMenuNavKey("Tab")).toBe(false);
    expect(nextMenuIndex(4, -1, "ArrowDown")).toBe(0);
    expect(nextMenuIndex(4, -1, "ArrowUp")).toBe(3);
    expect(nextMenuIndex(4, 3, "ArrowDown")).toBe(0);
    expect(nextMenuIndex(4, 0, "ArrowUp")).toBe(3);
    expect(nextMenuIndex(4, 2, "Home")).toBe(0);
    expect(nextMenuIndex(4, 1, "End")).toBe(3);
    expect(nextMenuIndex(0, -1, "ArrowDown")).toBe(-1);
  });
});

describe("drag snapping geometry", () => {
  const drag = {
    dragIds: [1],
    startPositions: { 1: { x: 0, y: 0, w: 100, h: 80 } },
    startViewport: { k: 1 },
  };
  const nodes = [
    { id: 1, x: 0, y: 0, w: 100, h: 80 },
    { id: 2, x: 200, y: 1000, w: 100, h: 80 },
  ];

  test("near-miss drag snaps the moving edge onto the neighbour", () => {
    // Raw dx 97 puts the right edge at 197, 3px short of the
    // neighbour's left edge at 200 — inside the 8px threshold.
    const snapped = snapDelta(nodes, [], drag, 97, 0);
    expect(snapped.dx).toBe(100);
    expect(snapped.guideX).toBe(200);
  });

  test("far drag is untouched and guideless", () => {
    const free = snapDelta(nodes, [], drag, 40, 30);
    expect(free.dx).toBe(40);
    expect(free.dy).toBe(30);
    expect(free.guideX).toBeNull();
  });

  test("empty drag set returns the raw delta", () => {
    const empty = snapDelta(nodes, [], { ...drag, startPositions: {} }, 5, 6);
    expect(empty.dx).toBe(5);
    expect(empty.dy).toBe(6);
  });
});

describe("localStorage payload validation (item 18)", () => {
  const goodCache = {
    boards: [
      { id: 1, name: "项目", nodeCount: 2, rev: 3, updatedAt: "2026-12-20" },
    ],
    boardId: 1,
    boardData: {
      nodes: [
        {
          id: 10, boardId: 1, kind: "note", title: "卡", x: 0, y: 0,
          w: 100, h: 80, z: 1, color: "orange",
          data: { body: "hi" }, imageUrl: null, thumbUrl: null,
          imageBlobKey: null, thumbBlobKey: null,
          updatedAt: "2026-12-20",
        },
      ],
      edges: [{ id: 5, fromId: 10, toId: 11, label: "" }],
      rev: 3,
    },
    savedAt: 123,
  };

  test("well-formed cache round-trips", () => {
    const parsed = parseOfflineCache(JSON.stringify(goodCache));
    expect(parsed?.boardId).toBe(1);
    expect(parsed?.boards[0]?.rev).toBe(3);
    expect(parsed?.boardData.nodes[0]?.data.body).toBe("hi");
    expect(parsed?.boardData.rev).toBe(3);
  });

  test("structurally corrupted cache is rejected, not crashed on", () => {
    expect(parseOfflineCache(null)).toBeNull();
    expect(parseOfflineCache("{broken")).toBeNull();
    expect(parseOfflineCache('"text"')).toBeNull();
    // boards as an object used to crash boards.find downstream.
    expect(
      parseOfflineCache(JSON.stringify({ ...goodCache, boards: {} })),
    ).toBeNull();
    expect(
      parseOfflineCache(JSON.stringify({ ...goodCache, boardId: "1" })),
    ).toBeNull();
    expect(
      parseOfflineCache(
        JSON.stringify({ ...goodCache, boardData: { nodes: {} } }),
      ),
    ).toBeNull();
  });

  test("malformed entries drop, legacy cache without rev defaults to 0", () => {
    const legacy = structuredClone(goodCache) as Record<string, unknown>;
    const boards = legacy.boards as Record<string, unknown>[];
    delete boards[0]?.rev;
    boards.push({ id: "bad" });
    const data = legacy.boardData as Record<string, unknown>;
    delete data.rev;
    (data.nodes as unknown[]).push({ id: 99, kind: "note" });
    (data.edges as unknown[]).push({ id: 6, fromId: "x", toId: 1 });
    const parsed = parseOfflineCache(JSON.stringify(legacy));
    expect(parsed?.boards).toHaveLength(1);
    expect(parsed?.boards[0]?.rev).toBe(0);
    expect(parsed?.boardData.nodes).toHaveLength(1);
    expect(parsed?.boardData.edges).toHaveLength(1);
    expect(parsed?.boardData.rev).toBe(0);
  });

  test("inspector draft drops wrong-typed fields and non-string data", () => {
    expect(parseInspectorDraft(null)).toBeNull();
    expect(parseInspectorDraft("[1,2]")).toBeNull();
    const draft = parseInspectorDraft(
      JSON.stringify({
        title: "标题",
        data: { body: "ok", count: 3, nested: { a: 1 } },
        color: 7,
        savedAt: "soon",
        baseline: "base",
      }),
    );
    expect(draft?.title).toBe("标题");
    expect(draft?.data).toEqual({ body: "ok" });
    expect(draft?.color).toBeUndefined();
    expect(draft?.savedAt).toBe(0);
    expect(draft?.baseline).toBe("base");
  });

  test("string record guards", () => {
    expect(isStringRecord({ a: "1" })).toBe(true);
    expect(isStringRecord({ a: 1 })).toBe(false);
    expect(isStringRecord(["a"])).toBe(false);
    expect(isStringRecord(null)).toBe(false);
    expect(stringRecordOf({ a: "1", b: 2 })).toEqual({ a: "1" });
    expect(stringRecordOf("nope")).toEqual({});
  });
});

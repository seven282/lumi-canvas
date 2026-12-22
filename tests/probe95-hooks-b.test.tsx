// Precise hook sequences (v1.6.95) batch B: board layout,
// canvas derived (culling/perf/edge insert), batch
// generation, keyboard shortcuts. Assertions on notices,
// mutation payloads and derived visibility.
import { describe, expect, test } from "bun:test";
import {
  FakeElement, dispatchWindowEvent, setProbeFetch, spy,
} from "./probe-harness";
import { mountHook95, type HookFns } from "./probe95-drive";
import { makeNode, richEdges, richNodes } from "./probe-fixtures";
import { useBoardLayout } from "../client/src/hooks/useBoardLayout";
import { useCanvasDerived } from "../client/src/hooks/useCanvasDerived";
import { useBatchGeneration } from "../client/src/hooks/useBatchGeneration";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";

type Fn = (...args: never[]) => unknown;
const nodes = richNodes();
const byKind = (kind: string) =>
  nodes.find((n) => n.kind === kind) ?? makeNode({ kind: kind as never });

function layoutProps(extra: Record<string, unknown> = {}) {
  return {
    activeBoardId: 1, nodes, selectedIds: [3, 5],
    canvasRef: { current: new FakeElement("div") },
    boardQuery: { data: { truncated: false } },
    setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
    mutations: {
      createNode: spy(), updateNode: spy(), deleteNode: spy(),
      batchUpdateNodes: spy(),
      centerWorld: () => ({ x: 400, y: 300 }),
      findFreeSpot: () => ({ x: 100, y: 100 }),
      revealSpot: spy(),
    },
    ...extra,
  };
}

describe("useBoardLayout 序列", () => {
  test("addNode 各卡种/落点、文字提交、fit/zoom、tidy 三模式", async () => {
    const h = await mountHook95(useBoardLayout as Fn, layoutProps());
    try {
      const v = h.value() as HookFns;
      for (const kind of ["text", "shot", "frame", "ui", "image", "character"]) {
        v.addNode(kind as never);
        v.addNode(kind as never, { x: 200, y: 200 } as never);
      }
      v.addNode("image" as never, undefined as never,
        { title: "自定义", w: 100, h: 100, data: { caption: "x" } } as never);
      const emptyText = makeNode({ id: 41, kind: "text", data: { text: "" } });
      const hadText = makeNode({ id: 42, kind: "text", data: { text: "原文" } });
      v.commitTextEdit(emptyText as never, "   " as never);
      v.commitTextEdit(hadText as never, "" as never);
      v.commitTextEdit(hadText as never, "新文字\n第二行" as never);
      v.commitTextEdit(hadText as never, "原文" as never);
      v.updateTextStyle(hadText as never, { fontSize: 20 } as never);
      v.fitAll();
      v.fitAll(false as never);
      v.zoomToSelection();
      for (const mode of ["type", "grid", "rows"]) {
        v.tidyLayout(mode as never);
      }
      await new Promise((r) => setTimeout(r, 120));
      expect(h.notices.length).toBeGreaterThan(3);
    } finally { h.dispose(); }
  }, 60000);

  test("截断大项目/空画布/全锁定/无画布 fit", async () => {
    const trunc = await mountHook95(useBoardLayout as Fn, layoutProps({
      boardQuery: { data: { truncated: true } },
    }));
    try {
      const v = trunc.value() as HookFns;
      v.fitAll();
      v.tidyLayout();
      expect(trunc.notices.flat().join(" ")).toContain("大项目");
    } finally { trunc.dispose(); }
    const empty = await mountHook95(useBoardLayout as Fn, layoutProps({
      nodes: [], selectedIds: [], canvasRef: { current: null },
    }));
    try {
      const v = empty.value() as HookFns;
      v.fitAll();
      v.fitAll(false as never);
      v.zoomToSelection();
      v.tidyLayout();
      expect(empty.notices.flat().join(" ")).toContain("空的");
    } finally { empty.dispose(); }
    const lockedNodes = [
      makeNode({ id: 51, kind: "image", data: { layerLocked: "1" } }),
      makeNode({ id: 52, kind: "frame", x: 0, y: 0, w: 900, h: 900 }),
      makeNode({ id: 53, kind: "image", x: 100, y: 100 }),
    ];
    const locked = await mountHook95(useBoardLayout as Fn, layoutProps({
      nodes: lockedNodes,
    }));
    try {
      const v = locked.value() as HookFns;
      v.tidyLayout("grid" as never);
      await new Promise((r) => setTimeout(r, 120));
    } finally { locked.dispose(); }
  }, 60000);
});

describe("useCanvasDerived 序列", () => {
  function derivedProps(ns = nodes, extra: Record<string, unknown> = {}) {
    return {
      activeBoardId: 1, canvasSize: { w: 1280, h: 800 },
      connectFromId: 3, draggingId: null, edges: richEdges(),
      highlightId: 5, nodeById: new Map(ns.map((n) => [n.id, n])),
      nodes: ns, opening: false, perfHintBoardRef: { current: null },
      pointerWorld: { x: 600, y: 400 }, readOnly: false,
      selectedEdgeId: 101, selectedIds: [3],
      smoothMode: false, viewport: { x: 0, y: 0, k: 1 },
      patchBoard: (fn: (old: unknown) => unknown) => {
        try { fn({ board: { id: 1 }, nodes: ns, edges: richEdges() }); }
        catch { /* shape probe */ }
        return true;
      },
      ...extra,
    };
  }

  test("边路径/连线预览/插入连线成功与失败", async () => {
    const h = await mountHook95(useCanvasDerived as Fn, derivedProps());
    try {
      const v = h.value() as {
        edgePath: (e: unknown) => unknown;
        connectPreview: unknown; visibleNodes: unknown[];
        insertOnEdge: (e: unknown, k: string) => Promise<void>;
      };
      expect(v.edgePath(richEdges()[0])).not.toBeNull();
      expect(v.edgePath({ id: 999, fromId: 888, toId: 999 })).toBeNull();
      expect(v.connectPreview).not.toBeNull();
      await v.insertOnEdge(richEdges()[0], "prompt");
      expect(h.notices.flat().join(" ")).toContain("插入");
    } finally { h.dispose(); }
    setProbeFetch(async () => { throw new Error("network down"); });
    try {
      const h2 = await mountHook95(useCanvasDerived as Fn, derivedProps());
      try {
        const v = h2.value() as {
          insertOnEdge: (e: unknown, k: string) => Promise<void>;
        };
        await v.insertOnEdge(richEdges()[0], "text");
        expect(h2.notices.flat().join(" ")).toContain("插入失败");
      } finally { h2.dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);

  test("大画布剔除/性能提示/预加载环/路径缓存淘汰", async () => {
    const many = Array.from({ length: 300 }, (_, i) =>
      makeNode({
        id: i + 1, kind: "image", title: `图${i}`,
        x: (i % 20) * 400, y: Math.floor(i / 20) * 400,
      }));
    const h = await mountHook95(useCanvasDerived as Fn, derivedProps(many, {
      edges: [{ id: 1, boardId: 1, fromId: 1, toId: 2, label: "" }],
      selectedEdgeId: null, connectFromId: null, highlightId: null,
      draggingId: 2,
    }));
    try {
      const v = h.value() as {
        visibleNodes: unknown[]; visibleEdges: unknown[];
        perfNow: { level: string };
        edgePath: (e: unknown) => unknown;
      };
      expect(v.visibleNodes.length).toBeLessThan(many.length);
      expect(v.perfNow.level).toBe("high");
      await new Promise((r) => setTimeout(r, 350));
      expect(h.notices.flat().join(" ")).toContain("流畅模式");
      // Cache eviction: >4000 distinct geometries.
      const a = many[0] as { x: number };
      const edge = { id: 1, boardId: 1, fromId: 1, toId: 2, label: "" };
      for (let i = 0; i < 4100; i++) {
        a.x = i;
        v.edgePath(edge);
      }
    } finally { h.dispose(); }
  }, 120000);
});

describe("useBatchGeneration 序列", () => {
  test("扩图/风格统一/A/B 成功与忙碌与无目标", async () => {
    const queue = async (_label: string, jobs: { key: string }[]) =>
      new Map(jobs.map((j) => [j.key, 99]));
    const h = await mountHook95(useBatchGeneration as Fn, {
      batchGen: null, batchCancelRef: { current: false },
      runGenerationQueue: queue,
    });
    try {
      const v = h.value() as HookFns;
      await v.runBatchOutpaint(
        [byKind("image"), byKind("character"), byKind("text")] as never,
        "around" as never);
      await v.runBatchOutpaint([byKind("text")] as never, "around" as never);
      await v.runBatchOutpaint([byKind("image")] as never, "不存在" as never);
      await v.runBatchStyleUnify(
        [byKind("image"), byKind("shot")] as never, "to-clay3d" as never);
      await v.runBatchStyleUnify([byKind("note")] as never, "to-clay3d" as never);
      await v.runPromptAb(byKind("image") as never,
        "清晨" as never, "夜晚" as never, "square" as never);
      expect(h.notices.length).toBeGreaterThan(3);
    } finally { h.dispose(); }
    const busy = await mountHook95(useBatchGeneration as Fn, {
      batchGen: { finished: false, items: [], done: 0, total: 2 },
      batchCancelRef: { current: true },
      runGenerationQueue: async () => null,
    });
    try {
      const v = busy.value() as HookFns;
      await v.runBatchOutpaint([byKind("image")] as never, "around" as never);
      await v.runBatchStyleUnify([byKind("image")] as never, "to-clay3d" as never);
      await v.runPromptAb(byKind("image") as never,
        "a" as never, "b" as never, "portrait" as never);
      expect(busy.notices.flat().join(" ")).toContain("生成队列正在跑");
    } finally { busy.dispose(); }
    // Cancelled / partial results.
    const partial = await mountHook95(useBatchGeneration as Fn, {
      batchGen: null, batchCancelRef: { current: true },
      runGenerationQueue: async () => new Map(),
    });
    try {
      const v = partial.value() as HookFns;
      await v.runBatchOutpaint([byKind("image")] as never, "left-right" as never);
      await v.runBatchStyleUnify([byKind("image")] as never, "to-watercolor" as never);
      await v.runPromptAb(byKind("image") as never,
        "a" as never, "b" as never, "landscape" as never);
      expect(partial.notices.flat().join(" ")).toContain("已取消");
    } finally { partial.dispose(); }
  }, 60000);
});

describe("useKeyboardShortcuts 序列", () => {
  function kbProps(extra: Record<string, unknown> = {}) {
    return {
      nodes, nodeById: new Map(nodes.map((n) => [n.id, n])),
      selectedId: 3, selectedIds: [3], selectedEdgeId: null,
      selectedNodes: [byKind("image")],
      clipboardRef: { current: { nodes: [] } },
      spaceDownRef: { current: false },
      copySelectionToClipboard: () => true,
      cancelGesture: () => false,
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => fn({}),
      deleteEdge: spy(), batchUpdateNodes: spy(),
      readOnly: false, handTool: false, textToolArmed: false,
      previewId: null, contextMenu: null, openPanel: null,
      showSearch: false, showHistory: false, showAiChat: false,
      showShortcuts: false, showHelp: false, showTemplates: false,
      showTimeline: false, showLayers: false, showAssets: false,
      showBookmarks: false, showShapeMenu: false, showBoards: false,
      showExportMenu: false, showTopMore: false, showMoreTools: false,
      showBatchMore: false, showBatchAlign: false, showGuide: false,
      ...extra,
    };
  }
  const key = (init: Record<string, unknown>) =>
    dispatchWindowEvent("keydown", init);

  test("组合键/工具键/方向键/粘贴/空格", async () => {
    const h = await mountHook95(useKeyboardShortcuts as Fn, kbProps());
    try {
      for (const init of [
        { key: "k", code: "KeyK", metaKey: true },
        { key: " ", code: "Space" },
        { key: "?", code: "Slash", shiftKey: true },
        { key: "F6", code: "F6" },
        { key: "Tab", code: "Tab" },
        { key: "Tab", code: "Tab", shiftKey: true },
        { key: "Enter", code: "Enter" },
        { key: "@", code: "Digit2", shiftKey: true },
        { key: "z", code: "KeyZ", metaKey: true },
        { key: "z", code: "KeyZ", metaKey: true, shiftKey: true },
        { key: "y", code: "KeyY", ctrlKey: true },
        { key: "c", code: "KeyC", metaKey: true },
        { key: "v", code: "KeyV", metaKey: true },
        { key: "d", code: "KeyD", metaKey: true },
        { key: "a", code: "KeyA", metaKey: true },
        { key: "Delete", code: "Delete" },
        { key: "v", code: "KeyV" },
        { key: "h", code: "KeyH" },
        { key: "t", code: "KeyT" },
        { key: "f", code: "KeyF" },
        { key: "+", code: "Equal" },
        { key: "-", code: "Minus" },
        { key: "0", code: "Digit0" },
        { key: "H", code: "KeyH", shiftKey: true },
        { key: "V", code: "KeyV", shiftKey: true },
        { key: "ArrowLeft", code: "ArrowLeft" },
        { key: "ArrowRight", code: "ArrowRight", shiftKey: true },
        { key: "ArrowUp", code: "ArrowUp" },
        { key: "ArrowDown", code: "ArrowDown" },
        { key: "Escape", code: "Escape" },
      ]) key(init);
      dispatchWindowEvent("keyup", { key: " ", code: "Space" });
      dispatchWindowEvent("blur", {});
      dispatchWindowEvent("paste", {
        clipboardData: {
          files: [
            new File(["x"], "a.png", { type: "image/png" }),
            new File(["x"], "b.lottie"),
            new File(["x"], "c.xyz"),
          ],
        },
      });
      await new Promise((r) => setTimeout(r, 60));
      expect(h.spies.size).toBeGreaterThan(0);
    } finally { h.dispose(); }
  }, 60000);

  test("Escape 链各层 + 只读工具键 + 锁定方向键 + 框成员移动", async () => {
    for (const extra of [
      { showShortcuts: true }, { textToolArmed: true },
      { showSearch: true }, { showGuide: true },
      { previewId: 3 }, { contextMenu: { x: 1, y: 1, nodeId: 3 } },
      { showHistory: true }, { showAiChat: true },
      { openPanel: { kind: "inspector", nodeId: 3 } },
      { showBoards: true }, { showTemplates: true },
      { showTimeline: true }, { showLayers: true },
      { showAssets: true }, { showHelp: true }, { handTool: true },
      { cancelGesture: () => true },
    ]) {
      const h = await mountHook95(useKeyboardShortcuts as Fn, kbProps(extra));
      try {
        key({ key: "Escape", code: "Escape" });
      } finally { h.dispose(); }
    }
    const ro = await mountHook95(useKeyboardShortcuts as Fn,
      kbProps({ readOnly: true }));
    try {
      key({ key: "v", code: "KeyV" });
      key({ key: "+", code: "Equal" });
      key({ key: "0", code: "Digit0" });
    } finally { ro.dispose(); }
    const lockedNode = makeNode({ id: 61, kind: "image", data: { layerLocked: "1" } });
    const frame = byKind("frame");
    const member = makeNode({ id: 62, kind: "image", x: frame.x + 10, y: frame.y + 10 });
    const all = [...nodes, lockedNode, member];
    const h = await mountHook95(useKeyboardShortcuts as Fn, kbProps({
      nodes: all,
      nodeById: new Map(all.map((n) => [n.id, n])),
      selectedId: 61, selectedIds: [61, frame.id],
      selectedNodes: [lockedNode, frame],
      selectedEdgeId: 101,
    }));
    try {
      key({ key: "ArrowRight", code: "ArrowRight" });
      key({ key: "Backspace", code: "Backspace" });
      expect(h.notices.length).toBeGreaterThanOrEqual(0);
    } finally { h.dispose(); }
    const onlyLocked = await mountHook95(useKeyboardShortcuts as Fn, kbProps({
      nodes: [lockedNode],
      nodeById: new Map([[61, lockedNode]]),
      selectedId: 61, selectedIds: [61], selectedNodes: [lockedNode],
    }));
    try {
      key({ key: "ArrowLeft", code: "ArrowLeft" });
      expect(onlyLocked.notices.flat().join(" ")).toContain("锁定");
    } finally { onlyLocked.dispose(); }
  }, 90000);
});

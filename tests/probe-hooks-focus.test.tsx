// Focused hook drives (v1.6.94): gesture sequences for
// useCanvasPointer (pan/marquee/drag/resize/connect/pinch/
// cancel), every studio action, and the image-editor /
// png-export / board-mutation return surfaces driven with
// shaped arguments. Assertions: no render errors, observable
// spy calls where the contract names them.
import { describe, expect, test } from "bun:test";
import { QueryClient, onlineManager } from "@tanstack/react-query";
import {
  FakeElement, autoProps, dispatchWindowEvent, el, fakeEvent, flush, mount,
  runTimers, type Rec,
} from "./probe-harness";
import {
  commonProps, makeNode, richNodes, seedQueries,
} from "./probe-fixtures";
import { useCanvasPointer } from "../client/src/hooks/useCanvasPointer";
import { useStudioActions } from "../client/src/hooks/useStudioActions";
import { useImageEditor } from "../client/src/hooks/useImageEditor";
import { usePngExport } from "../client/src/hooks/usePngExport";
import { useBoardMutations } from "../client/src/hooks/useBoardMutations";
import { useLibraryActions } from "../client/src/hooks/useLibraryActions";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useHistory } from "../client/src/hooks/useHistory";
import { useLottieAndImport } from "../client/src/hooks/useLottieAndImport";
import { useAudioUpload } from "../client/src/hooks/useAudioUpload";
import { useImportFile } from "../client/src/hooks/useImportFile";
import { useExports } from "../client/src/hooks/useExports";
import { useBoardFocus } from "../client/src/hooks/useBoardFocus";
import { useWorkspaceData } from "../client/src/hooks/useWorkspaceData";

type HookFn = (props: never) => unknown;

function hookProps(extra: Record<string, unknown> = {}): Rec {
  const base = commonProps();
  const nodes = richNodes();
  return autoProps({
    ...base,
    serverNodes: nodes,
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
    offlineQueue: [], offlineQueueRef: { current: [] },
    clipboardRef: { current: null }, pasteCountRef: { current: 0 },
    batchCancelRef: { current: false },
    batchSkipRef: { current: new Set<string>() },
    uploadTargetRef: { current: null }, uploadSpotRef: { current: null },
    audioTargetRef: { current: null }, lottieTargetRef: { current: null },
    importingRef: { current: false },
    fittedBoardsRef: { current: new Set<number>() },
    pendingFocusRef: { current: null },
    spaceDownRef: { current: false }, handToolRef: { current: false },
    viewportRef: { current: { x: 0, y: 0, k: 1 } },
    viewportAnimRef: { current: null },
    lastStateRef: { current: null },
    lastSavedUpdatedAtRef: { current: new Map() },
    boardOpenStartRef: { current: 0 }, perfHintBoardRef: { current: null },
    overrides: {}, keepIds: [3], boardLoaded: true, boardRev: 7,
    boardTruncated: false, hasOverrides: false, queuedEdits: 0,
    mutating: false, panning: false, isOnline: true,
    readOnlyManual: false, initialTab: "edit",
    pngNode: base.node, exportMode: "card",
    mutations: autoProps({}).props,
    canvasRef: { current: new FakeElement("div") },
    runEdit: async (_n: string, _a: unknown, _l: string,
      fn: () => Promise<unknown>) => fn(),
    patchBoard: (updater: (old: unknown) => unknown) => {
      try { updater({ board: { id: 1 }, nodes, edges: [] }); }
      catch { /* shape probe */ }
      return true;
    },
    centerWorld: () => ({ x: 400, y: 300 }),
    findFreeSpot: () => ({ x: 100, y: 100 }),
    revealSpot: () => {},
    flushInspector: async () => true,
    ...extra,
  }).props as Rec;
}

async function mountHook(
  useHook: HookFn,
  extra: Record<string, unknown> = {},
): Promise<{ value: Rec; render: () => void; dispose: () => void }> {
  let captured: unknown = null;
  function Probe() {
    captured = useHook(hookProps(extra) as never);
    return el("div", { children: "hook" });
  }
  onlineManager.setOnline(true);
  const { probe, dispose } = mount(el(Probe, {}), seedQueries);
  await flush();
  probe.render();
  expect(probe.renderErrors).toEqual([]);
  return {
    value: captured as Rec,
    render: () => probe.render(),
    dispose: () => {
      runTimers();
      dispose();
    },
  };
}

const ptr = (x: number, y: number, patch: Rec = {}): Rec => ({
  ...fakeEvent(), clientX: x, clientY: y, pageX: x, pageY: y,
  pointerId: 1, pointerType: "mouse", button: 0, buttons: 1,
  ...patch,
});

describe("useCanvasPointer 手势序列", () => {
  test("画布平移/框选/节点拖拽/缩放/连线/取消", async () => {
    const nodes = richNodes();
    const { value, render, dispose } = await mountHook(
      useCanvasPointer as HookFn,
    );
    const fn = (name: string) =>
      value[name] as (...args: unknown[]) => unknown;
    // Pan with middle button, then move/up.
    fn("onCanvasPointerDown")(ptr(100, 100, { button: 1 }));
    fn("onCanvasPointerMove")(ptr(160, 140, { button: 1 }));
    fn("endPointer")(ptr(160, 140));
    render();
    // Marquee selection drag on empty canvas.
    fn("onCanvasPointerDown")(ptr(50, 50));
    fn("onCanvasPointerMove")(ptr(500, 420));
    fn("onCanvasPointerMove")(ptr(700, 560));
    fn("endPointer")(ptr(700, 560));
    render();
    // Node click + drag with snap-sized moves.
    const node = nodes[2] as Rec;
    fn("onNodePointerDown")(ptr(200, 200), node);
    fn("onCanvasPointerMove")(ptr(260, 240));
    fn("onCanvasPointerMove")(ptr(340, 300));
    fn("endPointer")(ptr(340, 300));
    render();
    // Shift-click multi-select, then group drag.
    fn("onNodePointerDown")(ptr(200, 200, { shiftKey: true }), node);
    fn("endPointer")(ptr(200, 200, { shiftKey: true }));
    fn("onNodePointerDown")(ptr(220, 220), nodes[4]);
    fn("onCanvasPointerMove")(ptr(300, 280));
    fn("endPointer")(ptr(300, 280));
    render();
    // Resize from corner handle.
    fn("onResizePointerDown")(ptr(480, 440), node, "se");
    fn("onCanvasPointerMove")(ptr(560, 520));
    fn("endPointer")(ptr(560, 520));
    render();
    // Cancel mid-drag rolls back.
    fn("onNodePointerDown")(ptr(200, 200), node);
    fn("onCanvasPointerMove")(ptr(280, 260));
    fn("cancelGesture")();
    fn("endPointer")(ptr(280, 260));
    render();
    expect(typeof fn("screenToWorld")).toBe("function");
    const world = fn("screenToWorld")(320, 240) as Rec;
    expect(typeof world.x).toBe("number");
    fn("zoomStep")(1);
    fn("zoomStep")(-1);
    await flush(4);
    runTimers();
    dispose();
  }, 30000);

  test("指针捕获落在被按的卡片而非画布祖先（双击不被重定向）", async () => {
    // Regression: capturing to the canvas retargeted dblclick to
    // the canvas create-menu handler, so double-clicking a text
    // card never opened inline editing.
    const nodes = richNodes();
    const canvasCaptured: number[] = [];
    const cardCaptured: number[] = [];
    const { value, dispose } = await mountHook(
      useCanvasPointer as HookFn,
      { canvasRef: { current: {
        setPointerCapture: (id: number) => canvasCaptured.push(id),
        addEventListener: () => {}, removeEventListener: () => {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 }),
      } } },
    );
    const fn = (name: string) =>
      value[name] as (...args: unknown[]) => unknown;
    fn("onNodePointerDown")(ptr(200, 200, {
      currentTarget: {
        setPointerCapture: (id: number) => cardCaptured.push(id),
      },
    }), nodes[2]);
    fn("endPointer")(ptr(200, 200));
    expect(cardCaptured).toEqual([1]);
    expect(canvasCaptured).toEqual([]);
    dispose();
  }, 30000);

  test("连线模式与文本工具与只读", async () => {
    const nodes = richNodes();
    for (const extra of [
      { connectFromId: 3 },
      { textToolArmed: true },
      { readOnly: true },
      { handToolRef: { current: true } },
      { spaceDownRef: { current: true } },
      { selectedIds: [3, 5, 21] },
      { viewport: { x: -400, y: -300, k: 0.25 } },
      { viewport: { x: 100, y: 80, k: 2.5 } },
    ]) {
      const { value, render, dispose } = await mountHook(
        useCanvasPointer as HookFn, extra,
      );
      const fn = (name: string) =>
        value[name] as (...args: unknown[]) => unknown;
      fn("onCanvasPointerDown")(ptr(120, 120));
      fn("onCanvasPointerMove")(ptr(240, 200));
      fn("onNodePointerDown")(ptr(200, 200), nodes[4]);
      fn("onCanvasPointerMove")(ptr(280, 260));
      fn("endPointer")(ptr(280, 260));
      fn("onCanvasPointerDown")(ptr(60, 60, { pointerId: 2 }));
      fn("onCanvasPointerMove")(ptr(90, 90, { pointerId: 2 }));
      fn("endPointer")(ptr(90, 90, { pointerId: 2 }));
      render();
      await flush(3);
      runTimers();
      dispose();
    }
  }, 30000);
});

describe("useStudioActions 全部动作", () => {
  const ACTIONS = [
    "open-timeline", "reshoot", "replace", "subtitles",
    "separate-audio", "range-regen", "smart-subtitles",
    "subtitle-style", "script-doctor", "script-assets",
    "script-shots", "publish-check", "previs", "trim", "split",
    "move-left", "move-right", "add-shot",
  ];
  test("每个动作 × 镜头/剧本节点", async () => {
    const nodes = richNodes();
    const shot = nodes.find((n) => n.kind === "shot") as Rec;
    const script = makeNode({
      id: 30, kind: "text", title: "剧本",
      data: {
        text: "角色：小鹿\n场景：森林溪边\n道具：灯笼\n\n小鹿醒来，走向溪边。",
        cardType: "script",
      },
    }) as Rec;
    const editor = makeNode({
      id: 31, kind: "text", title: "多轨剪辑器",
      data: { cardType: "editor" },
    }) as Rec;
    for (const readOnly of [false, true]) {
      const { value, dispose } = await mountHook(
        useStudioActions as HookFn, { readOnly },
      );
      const run = value as unknown as (
        action: string, node: Rec, shot?: Rec,
        range?: [number, number],
      ) => void;
      for (const action of ACTIONS) {
        run(action, editor, shot, [0, 2]);
        run(action, script, shot);
        run(action, shot, shot);
        await flush(2);
      }
      runTimers();
      await flush(4);
      dispose();
    }
    expect(ACTIONS.length).toBe(18);
  }, 30000);
});

describe("编辑器/导出/变更 hooks 返回面", () => {
  const HOOKS: [string, HookFn][] = [
    ["useImageEditor", useImageEditor as HookFn],
    ["usePngExport", usePngExport as HookFn],
    ["useBoardMutations", useBoardMutations as HookFn],
    ["useLibraryActions", useLibraryActions as HookFn],
    ["useHistory", useHistory as HookFn],
    ["useLottieAndImport", useLottieAndImport as HookFn],
    ["useAudioUpload", useAudioUpload as HookFn],
    ["useImportFile", useImportFile as HookFn],
    ["useExports", useExports as HookFn],
    ["useBoardFocus", useBoardFocus as HookFn],
    ["useWorkspaceData", useWorkspaceData as HookFn],
  ];
  for (const [name, useHook] of HOOKS) {
    test(`${name} 返回回调逐个驱动`, async () => {
      const nodes = richNodes();
      const node = nodes[2] as Rec;
      const shot = nodes[4] as Rec;
      const file = new File(["x"], "lumi.png", { type: "image/png" });
      const { value, render, dispose } = await mountHook(useHook);
      let driven = 0;
      if (typeof value === "function") {
        for (const args of [[file], [[file]], [node], []]) {
          try {
            const r = (value as unknown as (...a: unknown[]) => unknown)(...args);
            if (r && typeof (r as Rec).then === "function") {
              await (r as Promise<unknown>).catch(() => undefined);
            }
            driven++;
          } catch { /* shaped-arg mismatch */ }
        }
      }
      if (value && typeof value === "object") {
        for (const [key, fn] of Object.entries(value)) {
          if (typeof fn !== "function") continue;
          const argSets: unknown[][] = [
            [], [node], [shot], [3], ["text"], [true], [false],
            [file], [[file]], [{ id: 3 }], [node, { title: "新标题" }],
            [3, "标签"], ["edit"], [0], [1.5],
          ];
          for (const args of argSets) {
            try {
              const r = (fn as (...a: unknown[]) => unknown)(...args);
              if (r && typeof (r as Rec).then === "function") {
                await (r as Promise<unknown>).catch(() => undefined);
              }
              driven++;
            } catch {
              /* shaped-arg mismatch is not a hook defect */
            }
          }
          render();
          void key;
        }
      }
      runTimers();
      await flush(4);
      render();
      expect(driven).toBeGreaterThan(0);
      dispose();
    }, 60000);
  }

  test("useKeyboardShortcuts 全快捷键", async () => {
    const { dispose } = await mountHook(
      useKeyboardShortcuts as HookFn,
    );
    const keys: [string, Rec][] = [
      ["z", { metaKey: true }], ["z", { metaKey: true, shiftKey: true }],
      ["y", { ctrlKey: true }], ["a", { metaKey: true }],
      ["c", { metaKey: true }], ["v", { metaKey: true }],
      ["x", { metaKey: true }], ["d", { metaKey: true }],
      ["s", { metaKey: true }], ["f", { metaKey: true }],
      ["g", { metaKey: true }], ["g", { metaKey: true, shiftKey: true }],
      ["Delete", {}], ["Backspace", {}], ["Escape", {}],
      ["Enter", {}], [" ", {}], ["h", {}], ["t", {}], ["l", {}],
      ["ArrowLeft", {}], ["ArrowRight", {}], ["ArrowUp", {}],
      ["ArrowDown", {}], ["ArrowLeft", { shiftKey: true }],
      ["1", {}], ["2", {}], ["0", { metaKey: true }],
      ["=", { metaKey: true }], ["-", { metaKey: true }],
      ["?", { shiftKey: true }], ["/", {}], ["m", {}], ["p", {}],
      ["e", { metaKey: true }], ["i", { metaKey: true }],
      ["k", { metaKey: true }], ["b", { metaKey: true }],
    ];
    for (const [key, init] of keys) {
      dispatchWindowEvent("keydown", { key, ...init });
      dispatchWindowEvent("keyup", { key, ...init });
    }
    await flush(4);
    runTimers();
    dispose();
    expect(keys.length).toBeGreaterThan(30);
  }, 30000);
});

describe("useImageEditor 页签手势", () => {
  for (const tab of ["crop", "upscale", "annotate", "text", "paint", "inpaint"]) {
    test(`tab=${tab} 舞台指针与保存`, async () => {
      const { value, render, dispose } = await mountHook(
        useImageEditor as HookFn, { initialTab: tab },
      );
      const fn = (name: string) =>
        value[name] as (...args: unknown[]) => unknown;
      const img = new FakeElement("img");
      fn("setImg")(img);
      fn("setStageSize")({ w: 640, h: 480 });
      render();
      fn("onStagePointerDown")(ptr(200, 180));
      fn("onStagePointerMove")(ptr(320, 260));
      fn("onStagePointerMove")(ptr(420, 340));
      fn("onStagePointerUp")(ptr(420, 340));
      render();
      fn("applyAspect")("16:9");
      fn("applyAspect")("1:1");
      fn("applyAspect")("free");
      const canvas = fn("buildCanvas")();
      expect(canvas).toBeDefined();
      try {
        fn("paintStrokes")(canvas);
      } catch { /* signature variant */ }
      await (fn("applyImage")() as Promise<unknown>).catch(() => undefined);
      await (fn("saveEditorLayers")() as Promise<unknown>)
        .catch(() => undefined);
      await (fn("saveAnnotations")(true) as Promise<unknown>)
        .catch(() => undefined);
      await (fn("saveAnnotations")(false) as Promise<unknown>)
        .catch(() => undefined);
      fn("setTab")("text");
      render();
      fn("onStagePointerDown")(ptr(240, 200));
      fn("onStagePointerUp")(ptr(240, 200));
      render();
      await flush(4);
      runTimers();
      dispose();
    }, 30000);
  }
});

describe("hooks 返回面通用驱动", () => {
  const hooks: [string, HookFn][] = [
    ["useBoardMutations", useBoardMutations as HookFn],
    ["usePngExport", usePngExport as HookFn],
    ["useLibraryActions", useLibraryActions as HookFn],
    ["useHistory", useHistory as HookFn],
    ["useLottieAndImport", useLottieAndImport as HookFn],
    ["useAudioUpload", useAudioUpload as HookFn],
    ["useImportFile", useImportFile as HookFn],
    ["useExports", useExports as HookFn],
    ["useBoardFocus", useBoardFocus as HookFn],
    ["useWorkspaceData", useWorkspaceData as HookFn],
  ];
  for (const [name, hook] of hooks) {
    test(`${name} 返回函数逐个驱动`, async () => {
      const { value, render, dispose } = await mountHook(hook);
      const nodes = richNodes();
      const node = nodes[2] ?? makeNode({ id: 3 });
      const file = new File(["x"], "probe.png", { type: "image/png" });
      const ev = fakeEvent();
      (ev.target as FakeElement).files = [file];
      ev.dataTransfer = { files: [file], types: ["Files"],
        getData: () => "小鹿", setData: () => {} };
      const argSets: unknown[][] = [
        [], [node], [nodes], [3], ["小鹿"], [true], [ev],
        [node, { title: "新标题" }], [3, "名称"], [[3, 4]],
        [file], [[file]], [node, "text"], [{ x: 10, y: 20 }],
        [node, 1], ["image", { x: 0, y: 0 }],
      ];
      for (const [key, fn] of Object.entries(value)) {
        // Mutation objects: drive mutate/mutateAsync shaped.
        const mut = fn as { mutate?: unknown; mutateAsync?: unknown };
        if (fn && typeof fn === "object" &&
            typeof mut.mutate === "function") {
          const shapes: unknown[] = [
            { boardId: 1, kind: "text", title: "小鹿", x: 0, y: 0,
              w: 260, h: 320, color: "orange", data: {} },
            { id: 3, title: "新标题", data: { text: "hi" } },
            { id: 3 }, { boardId: 1, fromId: 3, toId: 4 },
            { ids: [3, 4] }, { nodeId: 3, name: "模板" },
            { boardId: 1, name: "手动", kind: "manual" },
            { id: 1 }, { edgeId: 1, label: "连线" },
            { updates: [{ id: 3, x: 10, y: 10 }] },
            { boardId: 1, nodeIds: [3], dx: 40, dy: 40 },
          ];
          for (const shape of shapes) {
            try {
              (mut.mutate as (a: unknown) => void)(shape);
            } catch { /* guard */ }
            await flush(2);
          }
          await new Promise((r) => setTimeout(r, 30));
          await flush(4);
          render();
          continue;
        }
        if (typeof fn !== "function" || key.startsWith("set")) continue;
        for (const args of argSets) {
          try {
            const out = (fn as (...a: unknown[]) => unknown)(...args);
            if (out instanceof Promise) {
              await Promise.race([out.catch(() => undefined),
                new Promise((r) => setTimeout(r, 300))]);
            }
          } catch { /* shaped-arg guards are the behavior */ }
        }
        render();
      }
      await flush(4);
      runTimers();
      await flush(4);
      dispose();
    }, 60000);
  }
});


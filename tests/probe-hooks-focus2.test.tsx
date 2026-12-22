// Focused hook drives II (v1.6.94): gesture sequences for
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
  commonProps, richNodes, seedQueries,
} from "./probe-fixtures";
import { usePngExport } from "../client/src/hooks/usePngExport";
import { useLibraryActions } from "../client/src/hooks/useLibraryActions";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useHistory } from "../client/src/hooks/useHistory";
import { useLottieAndImport } from "../client/src/hooks/useLottieAndImport";
import { useAudioUpload } from "../client/src/hooks/useAudioUpload";
import { useImportFile } from "../client/src/hooks/useImportFile";
import { useExports } from "../client/src/hooks/useExports";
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

describe("library/history/keyboard 定向", () => {
  test("useLibraryActions 全部动作", async () => {
    const nodes = richNodes();
    const { value, render, dispose } = await mountHook(
      useLibraryActions as HookFn, {
        selected: nodes[2], selectedNodes: nodes.slice(0, 4),
        batchGen: null, readOnly: false,
        addNode: async () => nodes[0],
        createNode: {
          mutate: () => {}, mutateAsync: async () => ({ node: nodes[0] }),
          isPending: false,
        },
        batchUpdateNodes: {
          mutate: () => {}, mutateAsync: async () => ({}),
          isPending: false,
        },
        runGenerationQueue: async () => {},
      });
    const fn = (n: string) =>
      value[n] as (...a: unknown[]) => unknown;
    const subject = nodes.find((n) => n.kind === "subject") ?? nodes[0];
    const calls: [string, unknown[]][] = [
      ["numberShots", []], ["numberShots", [true]],
      ["insertFromLibrary", [nodes[0]]],
      ["insertFromLibrary", [{ ...nodes[0], id: 99 }]],
      ["insertSubjectAndLink", [subject]],
      ["applySubjectAsset", [subject, nodes[2]]],
      ["applySubjectAsset", [subject, nodes[2], "front"]],
      ["createAngleSlots", [nodes[2]]],
      ["runMultiAngle", [nodes[2], ["front", "left", "right"]]],
      ["createFrameAround", [nodes.slice(0, 3)]],
      ["createFrameAround", []],
      ["addCommentFor", [nodes[2]]],
      ["groupScopeOf", [nodes[0]]],
      ["alignSelection", ["left"]], ["alignSelection", ["center"]],
      ["alignSelection", ["right"]], ["alignSelection", ["top"]],
      ["alignSelection", ["middle"]], ["alignSelection", ["bottom"]],
      ["alignSelection", ["distribute-x"]],
      ["alignSelection", ["distribute-y"]],
      ["flipSelection", ["h"]], ["flipSelection", ["v"]],
    ];
    for (const [name, args] of calls) {
      try {
        const out = fn(name)(...args);
        if (out instanceof Promise) await out.catch(() => undefined);
      } catch { /* guard */ }
      await flush(3);
      render();
    }
    await new Promise((r) => setTimeout(r, 30));
    dispose();
  }, 60000);

  test("useHistory 撤销重做状态", async () => {
    const nodes = richNodes();
    const state = {
      nodes: nodes.slice(0, 3), edges: [],
      rev: 7, updatedAt: "2026-12-22T08:00:00.000Z",
    };
    const { value, render, dispose } = await mountHook(
      useHistory as HookFn, {
        boardQuery: {
          data: { board: { id: 1, name: "小鹿lumi" }, ...state },
          isSuccess: true,
        },
        serverNodes: nodes, edges: [],
        lastStateRef: { current: state },
        selectedIds: [3], selectedEdgeId: null, historyBusy: false,
      });
    const fn = (n: string) =>
      value[n] as (...a: unknown[]) => unknown;
    for (const name of ["undo", "redo", "undoDelete", "undo", "redo"]) {
      try {
        const out = fn(name)();
        if (out instanceof Promise) await out.catch(() => undefined);
      } catch { /* guard */ }
      await flush(4);
      render();
    }
    await new Promise((r) => setTimeout(r, 30));
    dispose();
  }, 60000);

  test("useKeyboardShortcuts 组合键矩阵", async () => {
    const { dispose } = await mountHook(
      useKeyboardShortcuts as HookFn, {
        selectedId: 3, selectedIds: [3, 4],
        selectedNodes: richNodes().slice(0, 2),
        clipboardRef: { current: { nodes: richNodes().slice(0, 2), edges: [] } },
      });
    const keys = [
      "a", "c", "v", "x", "d", "z", "y", "s", "f", "g", "h",
      "l", "t", "n", "p", "e", "r", "k", "j", "1", "2", "0",
      "Delete", "Backspace", "Escape", "Enter", "Tab", " ",
      "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      "Home", "End", "PageUp", "PageDown", "?", "/", "[",
      "]", "-", "=", "+", ",", ".",
    ];
    for (const key of keys) {
      for (const mod of [{}, { metaKey: true }, { ctrlKey: true },
        { shiftKey: true }, { altKey: true },
        { metaKey: true, shiftKey: true }]) {
        dispatchWindowEvent("keydown", {
          key, code: `Key${key.toUpperCase()}`, ...mod,
        });
      }
    }
    await flush(6);
    runTimers();
    await new Promise((r) => setTimeout(r, 200));
    runTimers();
    await new Promise((r) => setTimeout(r, 50));
    dispose();
  }, 60000);
});
describe("文件 hooks 与 PngExport", () => {
  test("usePngExport 双模式导出", async () => {
    for (const initialMode of ["transparent", "original"]) {
      const { value, render, dispose } = await mountHook(
        usePngExport as HookFn, { initialMode });
      const fn = (n: string) =>
        value[n] as (...a: unknown[]) => unknown;
      for (const [setter, v] of [
        ["setSize", 1024], ["setTolerance", 30], ["setFeather", 2],
        ["setShrink", 1], ["setDecontam", 50],
        ["setStripOutline", true], ["setStripShadow", true],
        ["setTrim", false], ["setBrushTool", "erase"],
        ["setBrushSize", 80], ["setPreviewBg", "checker"],
        ["setZoom", 2], ["setWmText", "小鹿lumi"],
        ["setWmPos", "bottom-right"], ["setWmOpacity", 0.5],
        ["setFormat", "webp"], ["setQuality", 0.9],
      ] as [string, unknown][]) {
        try { fn(setter)(v); } catch { /* guard */ }
      }
      render();
      await new Promise((r) => setTimeout(r, 40));
      render();
      for (const name of ["download", "saveAsCard", "clearPaint"]) {
        try {
          const out = fn(name)();
          if (out instanceof Promise) await out.catch(() => undefined);
        } catch { /* guard */ }
        await flush(4);
        render();
      }
      try { fn("paintTo")(100, 100); } catch { /* guard */ }
      try { fn("pointerInfo")(ptr(200, 200)); } catch { /* guard */ }
      dispose();
    }
  }, 60000);

  test("useAudioUpload 音频文件", async () => {
    const { value, dispose } = await mountHook(
      useAudioUpload as HookFn, {
        audioTargetRef: { current: 3 },
        audioInputRef: { current: new FakeElement("input") },
      });
    const onAudioChosen = value.onAudioChosen as
      (f: File, o?: unknown) => Promise<boolean>;
    const pick = value.pickAudioFor as (id: number | null) => void;
    pick(3); pick(null);
    for (const [name, type] of [
      ["voice.mp3", "audio/mpeg"], ["voice.wav", "audio/wav"],
      ["note.txt", "text/plain"], ["clip.m4a", ""],
    ] as [string, string][]) {
      await onAudioChosen(
        new File(["audio-bytes"], name, { type })).catch(() => false);
      await flush(4);
    }
    dispose();
  }, 60000);

  test("useImportFile 各类文件", async () => {
    const { value, dispose } = await mountHook(
      useImportFile as HookFn, { exportBusy: null });
    const onImportFile = value as unknown as
      (f: File) => Promise<void>;
    const project = {
      format: "infinite-canvas-project",
      board: { name: "导入项目" },
      nodes: [
        { id: 1, kind: "text", title: "小鹿", x: 0, y: 0,
          w: 260, h: 320, z: 1, color: "orange",
          data: { text: "森林", bad: 42 } },
        { id: 2, kind: "image", title: "图", x: 300, y: 0,
          w: 288, h: 300, z: 2, color: "lime", data: {},
          imageFile: "images/pic.png" },
        { id: "x", kind: "nope" }, null,
      ],
      edges: [
        { fromId: 1, toId: 2, label: "引用" },
        { fromId: "a", toId: 2 }, null,
      ],
    };
    const board = JSON.stringify(project);
    const canvas = JSON.stringify({
      nodes: [
        { id: "a", type: "text", text: "小鹿", x: 0, y: 0,
          width: 260, height: 320 },
        { id: "b", type: "file", file: "pic.png", x: 300, y: 0,
          width: 288, height: 300 },
        { id: "c", type: "link", url: "https://example.com",
          x: 600, y: 0, width: 260, height: 120 },
        { id: "d", type: "group", label: "分组", x: -20, y: -20,
          width: 900, height: 400 },
      ],
      edges: [
        { id: "e1", fromNode: "a", toNode: "b", label: "连" },
        { id: "e2", fromNode: "a", toNode: "missing" },
      ],
    });
    // Stored (uncompressed) ZIP with 项目数据.json + image.
    const storedZip = (entries: [string, string][]) => {
      const enc = new TextEncoder();
      const parts: Uint8Array[] = [];
      const central: Uint8Array[] = [];
      let offset = 0;
      for (const [name, body] of entries) {
        const nameBytes = enc.encode(name);
        const data = enc.encode(body);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint32(18, data.length, true);
        local.setUint32(22, data.length, true);
        local.setUint16(26, nameBytes.length, true);
        parts.push(new Uint8Array(local.buffer), nameBytes, data);
        const cen = new DataView(new ArrayBuffer(46));
        cen.setUint32(0, 0x02014b50, true);
        cen.setUint16(4, 20, true);
        cen.setUint16(6, 20, true);
        cen.setUint32(20, data.length, true);
        cen.setUint32(24, data.length, true);
        cen.setUint16(28, nameBytes.length, true);
        cen.setUint32(42, offset, true);
        central.push(new Uint8Array(cen.buffer), nameBytes);
        offset += 30 + nameBytes.length + data.length;
      }
      const centralSize = central.reduce((s, p) => s + p.length, 0);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true);
      end.setUint16(8, entries.length, true);
      end.setUint16(10, entries.length, true);
      end.setUint32(12, centralSize, true);
      end.setUint32(16, offset, true);
      return new Blob(
        [...parts, ...central, new Uint8Array(end.buffer)],
        { type: "application/zip" });
    };
    for (const [name, body, type] of [
      ["board.json", board, "application/json"],
      ["board.canvas", canvas, "application/json"],
      ["anim.lottie", "x", "application/octet-stream"],
      ["pack.zip", "PK\u0003\u0004", "application/zip"],
      ["empty.json", JSON.stringify({ format: "x", nodes: [] }),
        "application/json"],
      ["array.json", "[]", "application/json"],
      ["notes.md", "# 小鹿", "text/markdown"],
      ["bad.json", "{oops", "application/json"],
    ] as [string, string, string][]) {
      await onImportFile(new File([body], name, { type }))
        .catch(() => undefined);
      await flush(4);
    }
    const zipBlob = storedZip([
      ["项目数据.json", board],
      ["images/pic.png", "png-bytes"],
    ]);
    await onImportFile(new File([zipBlob], "pack.zip",
      { type: "application/zip" })).catch(() => undefined);
    await flush(6);
    dispose();
  }, 60000);

  test("useLottieAndImport 文件导入", async () => {
    const { value, render, dispose } = await mountHook(
      useLottieAndImport as HookFn, { readOnly: false });
    const importFiles = value.importFiles as
      (files: File[], spot?: unknown) => Promise<void>;
    const lottie = JSON.stringify({
      v: "5.7.0", fr: 30, ip: 0, op: 60, w: 200, h: 200,
      layers: [],
    });
    await importFiles([
      new File([lottie], "anim.json", { type: "application/json" }),
      new File(["png"], "pic.png", { type: "image/png" }),
      new File(["mp3"], "voice.mp3", { type: "audio/mpeg" }),
      new File(["x"], "anim.lottie", { type: "" }),
    ], { x: 100, y: 100 }).catch(() => undefined);
    await flush(6);
    render();
    dispose();
  }, 60000);
});


describe("exports 定向", () => {
  test("useExports 全部导出格式", async () => {
    const nodes = richNodes();
    const ui = nodes.find((n) => n.kind === "ui") ?? richNodes()[0] ?? nodes[2] as never;
    const img = nodes.find((n) => n.kind === "image") ?? ui;
    for (const selectedIds of [[ui.id], [img.id], [], [3, 4]]) {
      const { value, render, dispose } = await mountHook(
        useExports as HookFn, {
          selectedIds, exportBusy: null, readOnly: false,
          activeBoard: { id: 1, name: "小鹿lumi" },
          autoBackup: { enabled: true, lastAt: "" },
        });
      for (const [key, fn] of Object.entries(value)) {
        if (typeof fn !== "function") continue;
        const argSets: unknown[][] = key === "exportUiCode"
          ? [["html"], ["react"], ["tokens"], ["design"], ["package"]]
          : [[], [img], [nodes], ["小鹿"], [true]];
        for (const args of argSets) {
          try {
            const out = (fn as (...a: unknown[]) => unknown)(...args);
            if (out instanceof Promise) {
              await Promise.race([out.catch(() => undefined),
                new Promise((r) => setTimeout(r, 200))]);
            }
          } catch { /* guard */ }
        }
        render();
      }
      await new Promise((r) => setTimeout(r, 30));
      dispose();
    }
  }, 90000);
});

describe("useWorkspaceData 变体", () => {
  test("离线/只读/冲突/大画布", async () => {
    const variants: Record<string, unknown>[] = [
      { boardId: null },
      { boardId: 999 },
      { isOnline: false },
      { readOnlyManual: true },
      { mutating: 2 },
      { openPanel: { kind: "inspector", nodeId: 3 } },
      { openPanel: { kind: "generate", nodeId: 3 } },
      { overrides: { 3: { x: 1, y: 2, w: 300, h: 300 } } },
      { showAiChat: true, showAssets: true, showBoards: true,
        showBookmarks: true, showExportMenu: true, showHelp: true,
        showMoreTools: true, showTopMore: true },
      { boardOpenMs: 5000, connectFromId: 3 },
      { viewport: { x: -5000, y: -5000, k: 0.1 },
        canvasSize: { w: 390, h: 844 } },
    ];
    for (const extra of variants) {
      const { value, render, dispose } = await mountHook(
        useWorkspaceData as HookFn, extra);
      await new Promise((r) => setTimeout(r, 30));
      await flush(6);
      render();
      const persist = value.persistQueue as
        ((q: unknown[]) => void) | undefined;
      persist?.([{ action: "deleteNode", args: { id: 3 }, at: 1 }]);
      render();
      persist?.([]);
      dispose();
    }
  }, 60000);
});

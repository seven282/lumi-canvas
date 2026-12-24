// Hooks probe batch (v1.6.94): every hook mounted through
// the dispatcher probe with rich fixture props, returned
// callbacks driven with realistic argument shapes, window
// events dispatched (keyboard/online/resize/visibility),
// timers run, and render-functions expanded. Assertions:
// hook renders without error, returns a usable shape, and
// driving it does not throw uncaught.
import { describe, expect, test } from "bun:test";
import {
  autoProps, dispatchWindowEvent, el, fakeEvent, flush, mount,
  runTimers, setProbeFetch, type Rec,
} from "./probe-harness";
import {
  commonProps, makeNode, richNodes, seedQueries,
} from "./probe-fixtures";
import { altProps, emptyProps } from "./probe-variants";
import { useAiSheet } from "../client/src/hooks/useAiSheet";
import { useAnimatedViewport } from "../client/src/hooks/useAnimatedViewport";
import { useAppReminders } from "../client/src/hooks/useAppReminders";
import { useAtMention } from "../client/src/hooks/useAtMention";
import { useAudioUpload } from "../client/src/hooks/useAudioUpload";
import { useAutoBackup } from "../client/src/hooks/useAutoBackup";
import { useAutoSnapshots } from "../client/src/hooks/useAutoSnapshots";
import { useBatchGeneration } from "../client/src/hooks/useBatchGeneration";
import { useBoardActions } from "../client/src/hooks/useBoardActions";
import { useBoardFocus } from "../client/src/hooks/useBoardFocus";
import { useBoardLayout } from "../client/src/hooks/useBoardLayout";
import { useBoardMutations } from "../client/src/hooks/useBoardMutations";
import { useCanvasDerived } from "../client/src/hooks/useCanvasDerived";
import { useCanvasPointer } from "../client/src/hooks/useCanvasPointer";
import { useEdgeAutoScroll, useLongPressMenu } from "../client/src/hooks/useCanvasPointerAux";
import { useEditorAi } from "../client/src/hooks/useEditorAi";
import { useCanvasUiState } from "../client/src/hooks/useCanvasUiState";
import { useCanvasZoom } from "../client/src/hooks/useCanvasZoom";
import { useCoalescedDragMove } from "../client/src/hooks/useCoalescedDragMove";
import { useDebouncedValue } from "../client/src/hooks/useDebouncedValue";
import { useExportCode } from "../client/src/hooks/useExportCode";
import { useExportDocs } from "../client/src/hooks/useExportDocs";
import { useExports } from "../client/src/hooks/useExports";
import { useFilmExport } from "../client/src/hooks/useFilmExport";
import { useGenPresets } from "../client/src/hooks/useGenPresets";
import { useGenerationQueue } from "../client/src/hooks/useGenerationQueue";
import { useHistory } from "../client/src/hooks/useHistory";
import { useImageEditor } from "../client/src/hooks/useImageEditor";
import { useImageUpload } from "../client/src/hooks/useImageUpload";
import { useImportFile } from "../client/src/hooks/useImportFile";
import { useKeyboardShortcuts } from "../client/src/hooks/useKeyboardShortcuts";
import { useLayers } from "../client/src/hooks/useLayers";
import { useLibraryActions } from "../client/src/hooks/useLibraryActions";
import { useLocale } from "../client/src/hooks/useLocale";
import { useLottieAndImport } from "../client/src/hooks/useLottieAndImport";
import { useLottiePlayback } from "../client/src/hooks/useLottiePlayback";
import { useMenuArrowKeys } from "../client/src/hooks/useMenuArrowKeys";
import { usePlayback } from "../client/src/hooks/usePlayback";
import { usePngExport } from "../client/src/hooks/usePngExport";
import { usePresence } from "../client/src/hooks/usePresence";
import { usePresentation } from "../client/src/hooks/usePresentation";
import { useReliability } from "../client/src/hooks/useReliability";
import { useRightPanelRenderers } from "../client/src/hooks/useRightPanelRenderers";
import { useSelectAllWhole } from "../client/src/hooks/useSelectAllWhole";
import { useSelectionActions } from "../client/src/hooks/useSelectionActions";
import { useSnapshotMutations } from "../client/src/hooks/useSnapshotMutations";
import { useStudioActions } from "../client/src/hooks/useStudioActions";
import { useTimelineActions } from "../client/src/hooks/useTimelineActions";
import { useUiDesignEditor } from "../client/src/hooks/useUiDesignEditor";
import { useViewportSync } from "../client/src/hooks/useViewportSync";
import { useWholeBoard } from "../client/src/hooks/useWholeBoard";
import { useWorkspaceData } from "../client/src/hooks/useWorkspaceData";
import { editorClips } from "../client/src/lib/studio";
import { QueryClient } from "@tanstack/react-query";

type HookFn = (props: never) => unknown;

function hookProps(make: () => Record<string, unknown>): Rec {
  const base = make();
  const nodes = richNodes();
  const extra: Record<string, unknown> = {
    mutations: undefined,
    serverNodes: nodes,
    boardQuery: base.boardQuery,
    syncQuery: base.syncQuery,
    snapshotsQuery: base.snapshotsQuery,
    queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    offlineQueue: [],
    offlineQueueRef: { current: [] },
    clipboardRef: { current: null },
    pasteCountRef: { current: 0 },
    batchCancelRef: { current: false },
    batchSkipRef: { current: new Set<string>() },
    batchBarRef: base.batchBarRef,
    canvasRef: base.canvasRef,
    fileInputRef: base.fileInputRef,
    audioInputRef: base.audioInputRef,
    lottieInputRef: base.lottieInputRef,
    importInputRef: base.importInputRef,
    batchInputRef: base.batchInputRef,
    folderInputRef: base.folderInputRef,
    uploadTargetRef: { current: null },
    uploadSpotRef: { current: null },
    audioTargetRef: { current: null },
    lottieTargetRef: { current: null },
    importingRef: { current: false },
    fittedBoardsRef: { current: new Set<number>() },
    pendingFocusRef: { current: null },
    spaceDownRef: { current: false },
    handToolRef: { current: false },
    viewportRef: { current: { x: 0, y: 0, k: 1 } },
    viewportAnimRef: { current: null },
    lastStateRef: { current: null },
    lastSavedUpdatedAtRef: { current: "" },
    boardOpenStartRef: { current: 0 },
    perfHintBoardRef: { current: null },
    overrides: {},
    keepIds: [3],
    boardLoaded: true,
    boardRev: 7,
    boardTruncated: false,
    hasOverrides: false,
    queuedEdits: 0,
    mutating: false,
    panning: false,
    isOnline: true,
    readOnlyManual: false,
    initialTab: "edit",
    pngNode: base.node,
    exportMode: "card",
  };
  return autoProps({ ...base, ...extra }).props as Rec;
}

async function driveValue(
  value: unknown,
  name: string,
  depth: number,
): Promise<number> {
  const nodes = richNodes();
  const node = nodes[2] as Rec;
  const file = new File(["x"], "lumi.png", { type: "image/png" });
  const short = name.split(".").pop() ?? name;
  const argSets: unknown[][] = /^set/.test(short)
    ? /(Layers|Nodes|Edges|Items|Ids|Groups|Tags|List|Queue|Stack|History|Favorites|Presets|Models|Skills|Tools|Commands|Snapshots|Templates|Generations|Entries|Assets|Subjects|Characters|Prompts|Shots|Frames|Options|Variants|Elements|Screens|Pages|Tabs|Modes|Styles|Colors|Files|Refs|Fields|Rows|Sections|Categories|Kinds|Types|Roles|Voices|Tracks|Clips|Markers|Guides|Results|Matches|Findings|Issues|Steps|Actions|Links|Comments|Versions|Recent|Library|Trash|Activity|Ops|Stats|Counts|Totals|Uploads|Mentioned|Suggestions|Vars|Log|Chips|Candidates|Missing|Bookmarks|Collections|Albums|Fonts|Icons|Images|Keys|Values|Columns)$/.test(short)
      ? [[[]], [(prev: unknown) => prev]]
      : /(Id|Index|Step|Count|Total|Width|Height|Scale|Zoom|Volume|Opacity|Progress|Page|Gap|Radius|Time|Duration)$/.test(short)
        ? [[3], [(prev: unknown) => prev]]
        : /(Tab|Mode|Status|View|Theme|Locale|Language|Format|Orientation|Category|Filter|Query|Search|Text|Title|Name|Label|Instruction|Prompt|Draft|Input|Message|Note|Comment|Description|Color|Kind|Type|Role|Speaker|Scene|Dialogue|Negative|Action|Camera|Lighting|Sound|Transition|ShotSize|Seq|Due|Collection|Alias|FileName|Caption|Transcript)$/.test(short)
          ? [["文本"], [(prev: unknown) => prev]]
          : /^set(Show|Is|Has|Can|Open|Active|Selected|Disabled|Loading|Busy|ReadOnly|Locked|Hidden|Pinned|Favorite|Checked|Expanded|Collapsed|Presenting|Playing|Muted|Loop|Autoplay|Visible|Enable|Allow|HandTool|SpaceDown|Panning|TextToolArmed|LayoutAnimating|SmoothMode|QueueExpanded|ExportBusy|HistoryBusy|Mutating|Online|Offline|Sync|Backup|Guide|Story|Templates|Shortcuts|Help|Search|Boards|Assets|Layers|Timeline|Minimap|Bookmarks|AiChat|UiGenerate|History|TopMore|MoreTools|ShapeMenu|BatchMore|BatchAlign|ZoomMenu|ExportMenu|ExportMore|TidyMenu)/.test(short)
            ? [[true], [false], [(prev: unknown) => prev]]
            : [[(prev: unknown) => prev]]
    : /^(save|update|patch|commit|apply|edit|rename|move|reorder|resize|rotate|flip|align|stack|group|ungroup|lock|unlock|pin|favorite|hide|show|archive|restore|duplicate|clone|copy|paste|detach|attach|link|unlink)/.test(short)
      ? [[node, { title: "新标题", x: 140, y: 160 }], [node]]
      : /^(delete|remove|clear|dismiss|cancel|close|open|toggle|select|focus|jump|locate|preview|pick|choose|activate|switch|step|seek|play|pause|stop|start|finish|submit|confirm|retry|refresh|reset|undo|redo|fit|zoom|tidy|detect|merge|number|reveal|center|scroll)/.test(short)
        ? [[3], [node], [], [true], ["left"]]
        : /^(add|create|insert|new|make|build|generate|run|import|upload|export|download|share|print|send|write|record|log|register|flush|invalidate|replay|validate|check|parse|format|convert|render|draw|paint|measure|compute|get|find|search|filter|sort)/.test(short)
          ? [[], ["shot"], [node, "换成清晨"], [file], [nodes]]
          : [[], [node], [3], ["文本"], [fakeEvent()], [nodes]];
  let ok = 0;
  if (typeof value === "function") {
    for (const args of argSets) {
      try {
        const result = (value as (...a: unknown[]) => unknown)(...args);
        if (result && typeof (result as Rec).then === "function") {
          // Fire-and-forget: async branches run during the
          // flush/render between keys; awaiting each would
          // serialize on network-shaped promises.
          await Promise.race([
            (result as Promise<unknown>).catch(() => undefined),
            new Promise((r) => setTimeout(r, 20)),
          ]);
        }
        ok++;
      } catch {
        /* wrong arg shape for this callback; try the next */
      }
    }
    return ok;
  }
  if (value && typeof value === "object" && depth < 1) {
    for (const [key, inner] of Object.entries(value as Rec)) {
      if (key === "current") continue;
      ok += await driveValue(inner, `${name}.${key}`, depth + 1);
    }
  }
  return ok;
}

async function exerciseHook(
  name: string,
  useHook: HookFn,
  make: () => Record<string, unknown>,
  argOverride?: (props: Rec) => unknown,
) {
  let captured: unknown;
  const props = hookProps(make);
  function Probe() {
    captured = argOverride
      ? useHook(argOverride(props) as never)
      : useHook(props as never);
    const renders: unknown[] = [];
    if (captured && typeof captured === "object") {
      for (const [key, value] of Object.entries(captured as Rec)) {
        if (/^render/.test(key) && typeof value === "function") {
          try {
            renders.push((value as () => unknown)());
          } catch {
            /* render fn needs state the fixture lacks */
          }
        }
      }
    }
    return el("div", { children: renders });
  }
  const { probe, dispose } = mount(el(Probe, {}), seedQueries);
  try {
    expect(probe.renderErrors).toEqual([]);
    await flush();
    probe.render();
    runTimers();
    await flush();
    probe.render();
    for (const [type, init] of [
      ["keydown", { key: "z", metaKey: true }],
      ["keydown", { key: "Delete" }],
      ["keydown", { key: "Escape" }],
      ["keydown", { key: "a", metaKey: true }],
      ["keydown", { key: "c", metaKey: true }],
      ["keydown", { key: "v", metaKey: true }],
      ["keydown", { key: "s", metaKey: true }],
      ["keydown", { key: "f", metaKey: true }],
      ["keydown", { key: "ArrowDown" }],
      ["keydown", { key: "ArrowUp" }],
      ["keydown", { key: "Enter" }],
      ["keyup", { key: " " }],
      ["resize", {}],
      ["online", {}],
      ["offline", {}],
      ["visibilitychange", {}],
      ["beforeunload", {}],
      ["pointermove", { clientX: 200, clientY: 160 }],
      ["pointerup", { clientX: 200, clientY: 160 }],
      ["mousemove", { clientX: 200, clientY: 160 }],
      ["mouseup", {}],
      ["paste", {}],
      ["focus", {}],
      ["blur", {}],
      ["storage", { key: "lumi", newValue: "1" }],
    ] as [string, Rec][]) {
      dispatchWindowEvent(type, init);
    }
    await flush();
    probe.render();
    let driven = 0;
    if (captured && typeof captured === "object") {
      let i = 0;
      for (const [key, value] of Object.entries(captured as Rec)) {
        driven += await driveValue(value, key, 0);
        if (++i % 8 === 0) probe.render();
      }
      probe.render();
    } else if (typeof captured === "function") {
      driven += await driveValue(captured, name, 0);
      probe.render();
    }
    runTimers();
    await flush();
    probe.render();
    expect(probe.renderErrors).toEqual([]);
    return { captured, driven, probe };
  } finally {
    // Settle fire-and-forget async work so it cannot land
    // in the next test as an unhandled error.
    await flush(5);
    runTimers();
    await flush(5);
    dispose();
  }
}

const HOOKS: [string, HookFn][] = [
  ["useAnimatedViewport", useAnimatedViewport as HookFn],
  ["useAppReminders", useAppReminders as HookFn],
  ["useAtMention", useAtMention as HookFn],
  ["useAudioUpload", useAudioUpload as HookFn],
  ["useAutoBackup", useAutoBackup as HookFn],
  ["useAutoSnapshots", useAutoSnapshots as HookFn],
  ["useBatchGeneration", useBatchGeneration as HookFn],
  ["useBoardActions", useBoardActions as HookFn],
  ["useBoardMutations", useBoardMutations as HookFn],
  ["useCanvasDerived", useCanvasDerived as HookFn],
  ["useCanvasPointer", useCanvasPointer as HookFn],
  ["useCanvasUiState", (() => useCanvasUiState()) as HookFn],
  ["useCanvasZoom", useCanvasZoom as HookFn],
  ["useEditorAi", useEditorAi as HookFn],
  ["useExportCode", useExportCode as HookFn],
  ["useExportDocs", useExportDocs as HookFn],
  ["useExports", useExports as HookFn],
  ["useFilmExport", useFilmExport as HookFn],
  ["useGenPresets", useGenPresets as HookFn],
  ["useGenerationQueue", useGenerationQueue as HookFn],
  ["useHistory", useHistory as HookFn],
  ["useImageEditor", useImageEditor as HookFn],
  ["useImageUpload", useImageUpload as HookFn],
  ["useImportFile", useImportFile as HookFn],
  ["useKeyboardShortcuts", useKeyboardShortcuts as HookFn],
  ["useLayers", useLayers as HookFn],
  ["useLibraryActions", useLibraryActions as HookFn],
  ["useLottieAndImport", useLottieAndImport as HookFn],
  ["usePngExport", usePngExport as HookFn],
  ["usePresentation", usePresentation as HookFn],
  ["useReliability", useReliability as HookFn],
  ["useRightPanelRenderers", useRightPanelRenderers as HookFn],
  ["useSelectAllWhole", useSelectAllWhole as HookFn],
  ["useSelectionActions", useSelectionActions as HookFn],
  ["useSnapshotMutations", useSnapshotMutations as HookFn],
  ["useStudioActions", useStudioActions as HookFn],
  ["useTimelineActions", useTimelineActions as HookFn],
  ["useUiDesignEditor", useUiDesignEditor as HookFn],
  ["useViewportSync", useViewportSync as HookFn],
  ["useWholeBoard", useWholeBoard as HookFn],
  ["useWorkspaceData", useWorkspaceData as HookFn],
];

describe("hooks 探针（富状态）", () => {
  // Effect-only hooks return undefined; their behaviour is
  // the dispatched window events + timers inside exerciseHook.
  const EFFECT_ONLY = new Set([
    "useAutoBackup", "useAutoSnapshots",
    "useKeyboardShortcuts", "useViewportSync",
  ]);
  for (const [name, useHook] of HOOKS) {
    test(`${name} 挂载并驱动返回回调`, async () => {
      const { driven } = await exerciseHook(name, useHook, commonProps);
      if (!EFFECT_ONLY.has(name)) expect(driven).toBeGreaterThan(0);
    }, 30000);
  }
});

describe("hooks 探针（alt/空状态）", () => {
  for (const [name, useHook] of HOOKS) {
    test(`${name} alt 状态`, async () => {
      await exerciseHook(name, useHook, altProps);
    }, 30000);
  }
  for (const [name, useHook] of HOOKS.slice(0, 20)) {
    test(`${name} 空状态`, async () => {
      await exerciseHook(name, useHook, emptyProps);
    }, 30000);
  }
});

describe("hooks 探针（失败 fetch）", () => {
  for (const [name, useHook] of HOOKS) {
    test(`${name} 网络失败`, async () => {
      setProbeFetch(async () => {
        throw new Error("network down");
      });
      try {
        await exerciseHook(name, useHook, commonProps);
      } finally {
        setProbeFetch(null);
      }
    }, 30000);
  }
});

describe("hooks 探针（特殊签名）", () => {
  test("useBoardLayout/useBoardFocus 接真实 mutations", async () => {
    let mutations: unknown;
    let layout: unknown;
    function Probe() {
      const props = hookProps(commonProps);
      mutations = useBoardMutations(props as never);
      layout = useBoardLayout({ ...props, mutations } as never);
      const focus = useBoardFocus({
        ...props, mutations,
        fitAll: (layout as Rec).fitAll,
      } as never);
      return el("div", {
        children: [String(Object.keys(focus as Rec).length)],
      });
    }
    const { probe, dispose } = mount(el(Probe, {}), seedQueries);
    try {
      expect(probe.renderErrors).toEqual([]);
      await driveValue(layout, "layout", 0);
      probe.render();
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  });

  test("useAiSheet/useDebouncedValue/useLocale/usePresence", async () => {
    const sheet = await exerciseHook(
      "useAiSheet",
      ((onClose: () => void) => useAiSheet(onClose)) as HookFn,
      commonProps,
      () => () => {},
    );
    expect(sheet.captured).toBeDefined();
    const debounced = await exerciseHook(
      "useDebouncedValue",
      ((v: string) => useDebouncedValue(v, 10)) as HookFn,
      commonProps,
      () => "小鹿",
    );
    expect(debounced.captured).toBe("小鹿");
    const locale = await exerciseHook(
      "useLocale",
      (() => useLocale()) as HookFn,
      commonProps,
    );
    expect(["zh", "en"]).toContain(locale.captured as string);
    const presence = await exerciseHook(
      "usePresence",
      ((open: boolean) => usePresence(open)) as HookFn,
      commonProps,
      () => true,
    );
    expect(presence.captured).toBeDefined();
  });

  test("useCoalescedDragMove/useLottiePlayback/useMenuArrowKeys", async () => {
    const drag = await exerciseHook(
      "useCoalescedDragMove",
      ((fn: (x: number, y: number) => void) =>
        useCoalescedDragMove(fn)) as HookFn,
      commonProps,
      () => () => {},
    );
    expect(drag.captured).toBeDefined();
    await exerciseHook(
      "useLottiePlayback",
      (() => useLottiePlayback()) as HookFn,
      commonProps,
    );
    await exerciseHook(
      "useMenuArrowKeys",
      (() => useMenuArrowKeys()) as HookFn,
      commonProps,
    );
  });

  test("useLongPressMenu/useEdgeAutoScroll/usePlayback", async () => {
    await exerciseHook(
      "useLongPressMenu",
      useLongPressMenu as HookFn,
      commonProps,
    );
    await exerciseHook(
      "useEdgeAutoScroll",
      useEdgeAutoScroll as HookFn,
      commonProps,
    );
    const nodes = richNodes();
    const shots = nodes.filter((n) => n.kind === "shot");
    const playback = await exerciseHook(
      "usePlayback",
      ((clips: unknown) =>
        usePlayback(clips as never, 12, () => {})) as HookFn,
      commonProps,
      () => editorClips(
        [makeNode({ id: 21, kind: "shot" }), ...shots],
        nodes,
      ),
    );
    expect(playback.captured).toBeDefined();
  });

  test("useCanvasUiState 状态往返", async () => {
    const { captured } = await exerciseHook(
      "useCanvasUiState",
      (() => useCanvasUiState()) as HookFn,
      commonProps,
    );
    const state = captured as Rec;
    expect(typeof state.setBoardId).toBe("function");
    expect(state.viewport).toBeDefined();
    expect(Array.isArray(state.selectedIds)).toBe(true);
  });
});

import { makeEditorPatchers, saveEditorAnnotations } from
  "../client/src/hooks/useImageEditorSave";
import { setProbeFetch as setFetch177 } from "./probe-harness";

describe("图片编辑落卡补丁", () => {
  test("link/patchCreated/patchSelf/annotations", async () => {
    const nodes = richNodes();
    const node = nodes.find((n) => n.kind === "image") ?? nodes[0]!;
    const patches: unknown[] = [];
    const props = {
      node, locked: false,
      onClose: () => {}, showNotice: () => {},
      invalidate: () => {},
      patchBoard: ((fn: (old: unknown) => unknown) => {
        patches.push(fn({
          nodes, edges: [], rev: 1, totalNodes: nodes.length,
          totalEdges: 0, truncated: false,
        }));
        return true;
      }) as never,
      onSelectNode: () => {},
    };
    setFetch177(async () => ({ data: {
      edge: { id: 9, boardId: 1, fromId: 1, toId: 2, label: "源" },
      created: true,
    } }));
    const p = makeEditorPatchers(props);
    const link = await p.linkNewCard(1, 2, "源");
    p.patchCreatedCard(node, null, link);
    p.patchSelfUpload({
      imageUrl: "./blobs/x", thumbUrl: null,
      imageBlobKey: "k", thumbBlobKey: null, updatedAt: "",
    } as never);
    await saveEditorAnnotations({
      props, annotations: [], busy: false,
      setBusy: () => {}, linkNewCard: p.linkNewCard,
      makeComment: false,
    });
    expect(patches.length).toBe(2);
    setFetch177(null);
  });
});


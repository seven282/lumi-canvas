import { type CardSearchNav } from "../components/panels/AssetPanels";
import { type ToastNotice } from "../components/ui/Feedback";
import { type ContextMenuState, type BoardStateSnapshot, type BatchGenState } from "../lib/app-shared";
import { clamp } from "../lib/primitives";
import { prefersReducedMotion } from "../lib/motion";
import { noticeKindOf, noticeStayMs } from "../lib/polish";
import { readCanvasBg, writeCanvasBg, readGridDensity, readLockedGuides, readSavedBoardId, readSavedInspectorWidth, INSPECTOR_MIN_W, INSPECTOR_MAX_W, writeGridDensity, writeLockedGuides, writeSavedInspectorWidth, readTheme, writeTheme, readMinimap, writeMinimap, readSmoothMode, writeSmoothMode, readAutoBackup, writeAutoBackup, type AutoBackupPrefs } from "../lib/prefs";
import { type GridDensity } from "../lib/shortcuts";
import type { BoardView } from "../components/chrome/BoardDialogs";
import { guidesFromRect, mergeGuides, type LockedGuide } from "../lib/canvas-groups";
import { EMPTY_SNAP_GUIDES, type BatchDialogMode, type SnapGuides, type Viewport, type Kind, type CanvasNode, type DuplicateGroup } from "../lib/types";
import { useQueryClient, useIsMutating } from "@tanstack/react-query";
import { useState, useCallback, useRef, useEffect } from "react";

/** Transient menus that must never stack (review item 92). */
export type MenuKey =
  | "boards"
  | "export"
  | "topMore"
  | "moreTools"
  | "shape"
  | "bookmarks"
  | "zoom"
  | "batch";

export function useCanvasUiState() {
  const queryClient = useQueryClient();
  const mutating = useIsMutating();
  const [boardId, setBoardId] = useState<number | null>(readSavedBoardId);
  const [viewport, setViewport] = useState<Viewport>({ x: 40, y: 30, k: 1 });
  const [selectedId, setSelectedIdState] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const setSelectedId = useCallback((id: number | null) => {
    setSelectedIdState(id);
    setSelectedIds(id != null ? [id] : []);
  }, []);
  const setSelection = useCallback((ids: number[], primary?: number | null) => {
    const unique = [...new Set(ids)];
    setSelectedIds(unique);
    setSelectedIdState(
      primary !== undefined ? primary : (unique[unique.length - 1] ?? null),
    );
  }, []);
  const [selectedEdgeId, setSelectedEdgeId] = useState<number | null>(null);
  // On-demand panels: selecting a card shows only outline +
  // top bar; a panel opens only when the user picks that
  // function, one at a time; deselect closes it.
  const [openPanel, setOpenPanel] = useState<{
    kind: "inspector" | "generate";
    nodeId: number;
  } | null>(null);
  const [inspectorWidth, setInspectorWidthState] = useState(
    readSavedInspectorWidth,
  );
  const setInspectorWidth = useCallback((w: number) => {
    const next = clamp(w, INSPECTOR_MIN_W, INSPECTOR_MAX_W);
    setInspectorWidthState(next);
    writeSavedInspectorWidth(next);
  }, []);
  // Inspector auto-save flush, so toolbar actions save
  // just-typed edits before reading the card server-side.
  const inspectorFlushRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerInspectorFlush = useCallback(
    (fn: (() => Promise<boolean>) | null) => {
      inspectorFlushRef.current = fn;
    },
    [],
  );
  const flushInspector = useCallback(
    (): Promise<boolean> =>
      inspectorFlushRef.current?.() ?? Promise.resolve(true),
    [],
  );
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const spaceDownRef = useRef(false);
  // Hand tool: persistent pan mode (H toggles, V select).
  // Pressing anywhere drags the canvas; a plain click changes
  // nothing. Space-hold / middle-button stay temporary hand.
  const [handTool, setHandToolState] = useState(false);
  const handToolRef = useRef(false);
  const setHandTool = useCallback((v: boolean) => {
    handToolRef.current = v;
    setHandToolState(v);
  }, []);
  // True while a pan drag is in flight: cursor turns to a closed fist.
  const [panning, setPanning] = useState(false);
  const [marquee, setMarquee] = useState<{
    x1: number; y1: number; x2: number; y2: number;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuides>(EMPTY_SNAP_GUIDES);
  // Locked reference guides （参考线锁定）, restored per board.
  const [lockedGuides, setLockedGuides] = useState<LockedGuide[]>([]);
  useEffect(() => {
    setLockedGuides(readLockedGuides(boardId));
  }, [boardId]);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [, setHistoryVersion] = useState(0);
  const clipboardRef = useRef<BoardStateSnapshot | null>(null);
  const pasteCountRef = useRef(0);
  const [connectFromId, setConnectFromId] = useState<number | null>(null);
  // Text tool: armed from the rail, next tap places text and
  // opens inline editing (editingTextId; double-click reopens).
  const [textToolArmed, setTextToolArmed] = useState(false);
  const [editingTextId, setEditingTextId] = useState<number | null>(null);
  // Typed toast: success / error / info + optional action
  // button （撤销 after delete, 重试 after failure).
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  // Motion state: just-landed card, dragged card, tidy-up
  // glide, first-open stagger window.
  const [freshNodeId, setFreshNodeId] = useState<number | null>(null);
  const [freshEdgeId, setFreshEdgeId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [layoutAnimating, setLayoutAnimating] = useState(false);
  const [staggerBoardId, setStaggerBoardId] = useState<number | null>(null);
  // 资产管理 drawer tabs, closed by default (full-screen canvas).
  const [showAssets, setShowAssets] = useState(false);
  const [assetsTab, setAssetsTab] = useState<"list" | "library" | "subjects">("list");
  // Card-search navigation: ordered hit ids + current hit,
  // owned here so the prev/next capsule survives panel close.
  const [cardSearchNav, setCardSearchNav] = useState<CardSearchNav | null>(null);
  const [showLayers, setShowLayers] = useState(false);
  // Active card-internal layer （图层面板 / 卡上点选覆盖层共用）.
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelinePreview, setTimelinePreview] = useState(false);
  const [showMinimap, setShowMinimap] = useState(readMinimap);
  const toggleMinimap = useCallback(() => {
    setShowMinimap((v) => {
      writeMinimap(!v);
      return !v;
    });
  }, []);
  // Immersive canvas, dark by default, light switchable
  // (per device). Class on <html> so every token follows.
  const [theme, setTheme] = useState<"dark" | "light">(readTheme);
  useEffect(() => {
    document.documentElement.classList.toggle("theme-dark", theme === "dark");
    document.documentElement.classList.toggle("theme-light", theme === "light");
    writeTheme(theme);
  }, [theme]);
  // Canvas grid density: dot spacing, remembered per device.
  const [gridDensity, setGridDensityState] = useState<GridDensity>(readGridDensity);
  const setGridDensity = useCallback((density: GridDensity) => {
    setGridDensityState(density);
    writeGridDensity(density);
  }, []);
  // Canvas background colour preset, remembered per device.
  const [canvasBg, setCanvasBgState] = useState<string>(readCanvasBg);
  const setCanvasBg = useCallback((key: string) => {
    setCanvasBgState(key);
    writeCanvasBg(key);
  }, []);
  const [edgeInsertId, setEdgeInsertId] = useState<number | null>(null);
  const [showTopMore, setShowTopMore] = useState(false);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [showBatchMore, setShowBatchMore] = useState(false);
  const [showBatchAlign, setShowBatchAlign] = useState(false);
  const batchBarRef = useRef<HTMLDivElement>(null);
  const [showHelp, setShowHelp] = useState(false);
  // Onboarding (once, skippable), search palette, recent cards.
  const [showGuide, setShowGuide] = useState(false);
  const [guideStep, setGuideStep] = useState(0);
  const [showSearch, setShowSearch] = useState(false);
  const [recentCards, setRecentCards] = useState<
    { boardId: number; nodeId: number; title: string; kind: Kind; ts: number }[]
  >(() => {
    try {
      const raw = window.localStorage.getItem("canvas-recent-cards");
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const pendingFocusRef = useRef<{ boardId: number; nodeId: number } | null>(
    null,
  );
  const finishGuide = useCallback(() => {
    setShowGuide(false);
    setGuideStep(0);
    try {
      window.localStorage.setItem("canvas-guide-v1", "done");
    } catch {
      /* best-effort */
    }
  }, []);
  // Board view （看板/日历/甘特） + stable top-bar callbacks
  // (inline arrows would defeat TopBar memo per pan frame).
  const [boardView, setBoardView] = useState<BoardView>(null);
  const onOpenKanban = useCallback(() => setBoardView("kanban"), []);
  const onOpenCalendar = useCallback(() => setBoardView("calendar"), []);
  const onOpenGantt = useCallback(() => setBoardView("gantt"), []);
  const onToggleTheme = useCallback(
    () => setTheme((t) => (t === "dark" ? "light" : "dark")),
    [],
  );
  const onOpenHistory = useCallback(() => setShowHistory(true), []);
  const onOpenHelp = useCallback(() => setShowHelp(true), []);
  const onOpenShortcuts = useCallback(() => setShowShortcuts(true), []);
  const [showBoards, setShowBoards] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  // Export menu: low-frequency formats fold under 更多格式.
  const [showExportMore, setShowExportMore] = useState(false);
  // Running export ("zip"|"png"|"import"): spinner + no double-tap.
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [showTidyMenu, setShowTidyMenu] = useState(false); // 整理 section inside 更多
  // Read-only presentation: pan/zoom/preview/export only;
  // effective readOnly also turns on offline / cache.
  const [readOnlyManual, setReadOnly] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  // One dismissal spec for transient menus: tap outside, Esc,
  // or tap the trigger again; opening one closes the rest.
  // Roots/triggers carry data-popup for inside detection.
  // Every menu registers once under a MenuKey so closeMenus'
  // exception is type-checked; adding a menu = one line.
  const closeMenus = useCallback((except?: MenuKey) => {
    const closers: Record<MenuKey, () => void> = {
      boards: () => setShowBoards(false),
      export: () => setShowExportMenu(false),
      topMore: () => setShowTopMore(false),
      moreTools: () => setShowMoreTools(false),
      shape: () => setShowShapeMenu(false),
      bookmarks: () => setShowBookmarks(false),
      zoom: () => setShowZoomMenu(false),
      batch: () => {
        setShowBatchMore(false);
        setShowBatchAlign(false);
      },
    };
    for (const key of Object.keys(closers) as MenuKey[]) {
      if (key !== except) closers[key]();
    }
  }, []);
  // Docked panels never stack with menus (either opening
  // folds the other away).
  const closePanels = useCallback(() => {
    setShowAssets(false);
    setShowLayers(false);
    setShowTimeline(false);
  }, []);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && typeof t.closest === "function" && t.closest("[data-popup]"))
        return;
      closeMenus();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [closeMenus]);
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  // AI story project, variants, image editor, data panel,
  // batch generation queue.
  const [showStory, setShowStory] = useState(false);
  const [variantNodeId, setVariantNodeId] = useState<number | null>(null);
  const [angleNodeId, setAngleNodeId] = useState<number | null>(null);
  // 图片精修 dialog target (v1.4.2): 反推/宫格/三视图/拆图层.
  const [refineNodeId, setRefineNodeId] = useState<number | null>(null);
  const [batchDialog, setBatchDialog] = useState<BatchDialogMode | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [variantInstruction, setVariantInstruction] = useState("");
  const [imageEditId, setImageEditId] = useState<number | null>(null);
  // Edit dialog: 裁剪 / 圈注 only; 超清 is its own entry,
  // 抠图 lives in the PNG export dialog.
  const [imageEditTab, setImageEditTab] = useState<
    "crop" | "upscale" | "annotate" | "text"
  >("crop");
  const [pngExportId, setPngExportId] = useState<number | null>(null);
  const [pngExportMode, setPngExportMode] = useState<
    "transparent" | "original"
  >("transparent");
  // 与 AI 对话 composer: selected pictures ride along as
  // reference chips automatically, no confirm dialog.
  const [showAiChat, setShowAiChat] = useState(false);
  // Presentation mode （演示模式， v1.2.9): chrome hides, bottom bar walks cards.
  const [presenting, setPresenting] = useState(false);
  const [presentIndex, setPresentIndex] = useState(0);
  // Card top bar 首尾帧 opens the inspector at that group.
  const [inspectorFocus, setInspectorFocus] = useState<{
    nodeId: number;
    section: "frames" | "anim";
    nonce: number;
  } | null>(null);
  const openImageEditor = useCallback(
    (id: number, tab: "crop" | "upscale" | "annotate" | "text" = "crop") => {
      setImageEditTab(tab);
      setImageEditId(id);
    },
    [],
  );
  const openPngExport = useCallback(
    (id: number, mode: "transparent" | "original" = "transparent") => {
      setPngExportMode(mode);
      setPngExportId(id);
    },
    [],
  );
  const [dataPanel, setDataPanel] = useState<
    null | "trash" | "activity" | "backup" | "ops"
  >(null);
  // 数据与备份 row reopens the last tab used.
  const [lastDataTab, setLastDataTab] = useState<
    "trash" | "activity" | "backup" | "ops"
  >("trash");
  useEffect(() => {
    if (dataPanel) setLastDataTab(dataPanel);
  }, [dataPanel]);
  // Card templates live in 更多工具 → 卡片模板.
  const [showTemplates, setShowTemplates] = useState(false);
  // UI design mode: editor dialog for one ui card + AI generate dialog.
  const [uiEditorId, setUiEditorId] = useState<number | null>(null);
  const [prototypeStartId, setPrototypeStartId] = useState<number | null>(null);
  const [showUiGenerate, setShowUiGenerate] = useState(false);
  const [batchGen, setBatchGen] = useState<BatchGenState | null>(null);
  const batchCancelRef = useRef(false);
  const batchSkipRef = useRef<Set<string>>(new Set());
  const [queueExpanded, setQueueExpanded] = useState(true);
  const [queueNow, setQueueNow] = useState(() => Date.now());
  useEffect(() => {
    if (!batchGen || batchGen.finished) return;
    const t = window.setInterval(() => setQueueNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [batchGen?.finished, batchGen == null]);
  // Automatic backup ZIP; storage in prefs. lastAt/lastKey
  // move only on success; attempt/error carry retry state.
  const [autoBackup, setAutoBackup] = useState<AutoBackupPrefs>(readAutoBackup);
  const saveAutoBackup = useCallback((next: AutoBackupPrefs) => {
    setAutoBackup(next);
    writeAutoBackup(next);
  }, []);
  const [duplicateGroups, setDuplicateGroups] = useState<
    DuplicateGroup[] | null
  >(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const [duplicateKeeper, setDuplicateKeeper] = useState<Record<number, number>>({});
  const [duplicateMerging, setDuplicateMerging] = useState(false);
  // 流畅模式： earlier culling + thumbnail-first images,
  // remembered per device.
  const [smoothMode, setSmoothMode] = useState<boolean>(readSmoothMode);
  const toggleSmoothMode = useCallback((on: boolean) => {
    setSmoothMode(on);
    writeSmoothMode(on);
  }, []);
  // Mirror to <html data-smooth> so CSS drops blur/masks.
  useEffect(() => {
    document.documentElement.dataset.smooth = smoothMode ? "1" : "0";
  }, [smoothMode]);
  const [boardOpenMs, setBoardOpenMs] = useState<number | null>(null);
  const boardOpenStartRef = useRef<{ boardId: number | null; at: number }>({ boardId: null, at: performance.now() });
  const perfHintBoardRef = useRef<number | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 1200, h: 800 });
  const [overrides, setOverrides] = useState<
    Record<number, { x: number; y: number; w: number; h: number }>
  >({});
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(
    null,
  );
  useEffect(() => {
    if (connectFromId == null) setPointerWorld(null);
  }, [connectFromId]);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () =>
      setCanvasSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const lottieInputRef = useRef<HTMLInputElement | null>(null);
  const lottieTargetRef = useRef<number | null>(null);
  const audioTargetRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const importingRef = useRef(false);
  const uploadTargetRef = useRef<number | null>(null);
  const uploadSpotRef = useRef<{ x: number; y: number } | null>(null);
  const fittedBoardsRef = useRef<Set<number>>(new Set());
  const noticeTimer = useRef<number | undefined>(undefined);

  const dismissNotice = useCallback(() => {
    window.clearTimeout(noticeTimer.current);
    if (prefersReducedMotion()) {
      setNotice(null);
      setNoticeLeaving(false);
      return;
    }
    setNoticeLeaving(true);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(null);
      setNoticeLeaving(false);
    }, 190);
  }, []);
  const showNotice = useCallback(
    (
      text: string,
      opts?: {
        kind?: "success" | "error" | "info";
        actionLabel?: string;
        onAction?: () => void;
      },
    ) => {
      // Failure copy is an error toast even if kind was
      // forgotten (lib/polish noticeKindOf).
      const kind = noticeKindOf(text, opts?.kind);
      setNotice({
        text,
        kind,
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
      setNoticeLeaving(false);
      window.clearTimeout(noticeTimer.current);
      const stay = noticeStayMs(kind, opts?.onAction != null);
      noticeTimer.current = window.setTimeout(dismissNotice, stay);
    },
    [dismissNotice],
  );
  // Shorthand for failure toasts with a working retry.
  const showError = useCallback(
    (text: string, retry?: () => void) =>
      showNotice(text, {
        kind: "error",
        actionLabel: retry ? "重试" : undefined,
        onAction: retry,
      }),
    [showNotice],
  );

  /** Pin a card's edges as locked reference guides （参考线锁定）. */
  const lockGuidesFor = useCallback(
    (node: CanvasNode) => {
      setLockedGuides((prev) => {
        const next = mergeGuides(prev, guidesFromRect(node));
        writeLockedGuides(boardId, next);
        return next;
      });
      showNotice("已锁定参考线：拖卡片会吸附到这张卡的四边，右键空白可清除");
    },
    [boardId, showNotice],
  );
  const clearLockedGuides = useCallback(() => {
    setLockedGuides([]);
    writeLockedGuides(boardId, []);
    showNotice("已清除全部锁定参考线");
  }, [boardId, showNotice]);

  return { queryClient, mutating, boardId, setBoardId, viewport, setViewport, selectedId, setSelectedIdState, selectedIds, setSelectedId, setSelection, selectedEdgeId, setSelectedEdgeId, openPanel, setOpenPanel, inspectorWidth, setInspectorWidth, registerInspectorFlush, flushInspector, highlightId, setHighlightId, spaceDown, setSpaceDown, spaceDownRef, handTool, handToolRef, setHandTool, panning, setPanning, marquee, setMarquee, snapGuides, setSnapGuides, lockedGuides, lockGuidesFor, clearLockedGuides, contextMenu, setContextMenu, previewId, setPreviewId, showHistory, setShowHistory, edgeLabelDraft, setEdgeLabelDraft, historyBusy, setHistoryBusy, setHistoryVersion, clipboardRef, pasteCountRef, connectFromId, setConnectFromId, textToolArmed, setTextToolArmed, editingTextId, setEditingTextId, notice, noticeLeaving, freshNodeId, setFreshNodeId, freshEdgeId, setFreshEdgeId, draggingId, setDraggingId, layoutAnimating, setLayoutAnimating, staggerBoardId, setStaggerBoardId, showAssets, setShowAssets, assetsTab, setAssetsTab, cardSearchNav, setCardSearchNav, showLayers, setShowLayers, activeLayerId, setActiveLayerId, showTimeline, setShowTimeline, timelinePreview, setTimelinePreview, showMinimap, setShowMinimap, toggleMinimap, theme, setTheme, gridDensity, setGridDensity, canvasBg, setCanvasBg, edgeInsertId, setEdgeInsertId, showTopMore, setShowTopMore, showMoreTools, setShowMoreTools, showShapeMenu, setShowShapeMenu, showBatchMore, setShowBatchMore, showBatchAlign, setShowBatchAlign, batchBarRef, showHelp, setShowHelp, showGuide, setShowGuide, guideStep, setGuideStep, showSearch, setShowSearch, recentCards, setRecentCards, pendingFocusRef, finishGuide, showBoards, setShowBoards, showExportMenu, setShowExportMenu, showExportMore, setShowExportMore, exportBusy, setExportBusy, showTidyMenu, setShowTidyMenu, readOnlyManual, setReadOnly, showBookmarks, setShowBookmarks, showZoomMenu, setShowZoomMenu, closeMenus, closePanels, boardView, setBoardView, onOpenKanban, onOpenCalendar, onOpenGantt, onToggleTheme, onOpenHistory, onOpenHelp, onOpenShortcuts, isOnline, generatingId, setGeneratingId, showStory, setShowStory, variantNodeId, setVariantNodeId, angleNodeId, setAngleNodeId, refineNodeId, setRefineNodeId, batchDialog, setBatchDialog, showShortcuts, setShowShortcuts, variantInstruction, setVariantInstruction, imageEditId, setImageEditId, imageEditTab, pngExportId, setPngExportId, pngExportMode, showAiChat, setShowAiChat, presenting, setPresenting, presentIndex, setPresentIndex, inspectorFocus, setInspectorFocus, openImageEditor, openPngExport, dataPanel, setDataPanel, lastDataTab, showTemplates, setShowTemplates, uiEditorId, setUiEditorId, prototypeStartId, setPrototypeStartId, showUiGenerate, setShowUiGenerate, batchGen, setBatchGen, batchCancelRef, batchSkipRef, queueExpanded, setQueueExpanded, queueNow, setQueueNow, autoBackup, saveAutoBackup, duplicateGroups, setDuplicateGroups, duplicateBusy, setDuplicateBusy, duplicateKeeper, setDuplicateKeeper, duplicateMerging, setDuplicateMerging, smoothMode, toggleSmoothMode, boardOpenMs, setBoardOpenMs, boardOpenStartRef, perfHintBoardRef, canvasSize, overrides, setOverrides, pointerWorld, setPointerWorld, canvasRef, fileInputRef, audioInputRef, lottieInputRef, lottieTargetRef, audioTargetRef, importInputRef, batchInputRef, folderInputRef, importingRef, uploadTargetRef, uploadSpotRef, fittedBoardsRef, dismissNotice, showNotice, showError };
}

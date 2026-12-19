import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
useIsMutating,
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import { fileToBase64, setFailureNoticeText } from "@hatch/space-sdk/client";
import { Activity, AlertTriangle, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Columns3, Rows3, AlignStartHorizontal, AlignStartVertical, Archive, Clock, Keyboard, MousePointerClick, Bot, Play, RefreshCw, ShieldCheck, Square, Blend, Check, ChevronDown, ChevronUp, CirclePlay, Clapperboard, Copy, Download, FileJson, Frame, History, FileText, HelpCircle, Image as ImageIcon, ImagePlus, Layers, LayoutGrid, LayoutTemplate, Link2, Eye, MousePointer2, Moon, Sun, MessageSquarePlus, Bookmark, CopyCheck, Film, Group, Lock, LockOpen, Pin, WifiOff, Map as MapIcon, Maximize, Minus, MoreHorizontal, PersonStanding, Redo2, Plus, ScanFace, SquarePen, Search, Sparkles, Star, StickyNote, Table2, Trash2, Type, Undo2, Upload, Workflow, X, Shapes, Circle, AudioLines, Hand, Fingerprint, Triangle, Diamond, MoveUpRight, LayoutDashboard, FolderUp, Files, Info, FileCode2, Braces, Palette } from "lucide-react";

import { api } from "./api";
import { blankUiDesign, parseDesign, serializeDesign, PrototypePreview, UiDesignEditor, UiGenerateDialog } from "./components/panels/UiDesign";
import { codeExportFiles, exportHtml as exportUiHtml, exportReact as exportUiReact, exportTokens as exportUiTokens, toSkillDesignJson } from "./lib/ui-design";
import { alignCards, ANGLE_DEFS, cardLayersOf, clamp, buildImagePageHtml, resolveCodeExportTarget, CUTOUT_DEFAULTS, hasCardImage, makeZipBlob, MAX_OVERLAY_LAYERS, newOverlayLayer, parseLayerState, parseDurationSeconds, parseOverlayLayers, sanitizeFileBase, serializeOverlayLayers, SHAPE_TYPES, shapeStyleData, shapeStyleOf, stripLeadingTitle, type BuiltinLayerState, type OverlayLayer, type ShapeStyle, type ZipEntry, APP_VERSION, APP_RELEASE_NOTE, cardLockBatchTarget, withoutCardLock, classifyImportFile, generationCostHint, importGridSpot, planImportBatch, shouldAutoRetryGeneration, appendOpsLog, enqueueOffline, isRetryableFailure, MAX_AUTO_RETRIES, parseOfflineQueue, parseOpsLog, nextSearchHitId, retryDelayMs, searchHitCountLabel, SLOW_OP_MS, duplicateKeeperScore, edgeScrollSpeed, formatDurationMs, mergeDuplicateData, perfAssessment, queueEtaMs, SNAP_GAPS, smoothVelocity, stableDataHash, type AlignMode, type OfflineAction, type OfflineQueueEntry, type OpsLogEntry } from "./lib/core";
import { buildEditList, buildQcReport, buildSrt, qcSummary, shotTimeRanges, videoModelOf } from "./lib/video";
import { STICKER_SETTINGS, animPresetOf, animSettingsOf } from "./lib/animation";
import { buildLottieHtmlPage, lottieSettingsOf, parseLottieJson } from "./lib/lottie";
// Component engineering (v0.8.0): UI primitives, canvas/panel
// components, hooks and tokens live in their own modules — see
// docs/COMPONENTS.md. App.tsx is composition + canvas logic only.
import { Button, ContextMenuItem, DarkBarButton, DialogShell, HelpSection, IconButton, MenuDivider, MenuGroup, MenuItem, Spinner, Toast, type ToastNotice } from "./components/ui";

import { ExportMenuItem } from "./components/panels/ExportMenuItem";
import { OnboardingGuide } from "./components/panels/OnboardingGuide";
import { usePresence } from "./hooks/usePresence";
import { easeStandard, prefersReducedMotion } from "./lib/motion";
import { INSPECTOR_MAX_W, INSPECTOR_MIN_W, readSavedBoardId, readSavedInspectorWidth, writeSavedBoardId, writeSavedInspectorWidth } from "./lib/prefs";
import type { Board, BoardData, CanvasEdge, CanvasNode, Kind, Viewport } from "./lib/types";
// Component engineering round 2 (v0.9.0): card registry, node/text/
// prompt/export/save logic, canvas SVG, minimap and global search live
// in their own modules — see docs/COMPONENTS.md.
import { KIND_META } from "./lib/kind-meta";
import { collectDroppedFiles } from "./lib/drop-files";
import { isFavorite, isPinned, isHidden, isLocked, isLayerLocked, formatDuration, SLOT_DEFS, slotFilledCount, sortedShots, frameMembers, nodeW, edgeDisplayLabel, summaryLines, linkedOfKind, audioLabel } from "./lib/node-utils";
import { type TextStyle, textStyleOf, textStyleData, measureTextHeight } from "./lib/text-style";
import { adapterPack, characterPack, shotVideoPrompt, editShotsOf, frameTitlesOf } from "./lib/prompt-pack";
import { buildComfyWorkflow } from "./lib/comfy-workflow";
import { type SaveTarget, requestSaveTarget, saveBlob, saveTextFile, saveNoticeText, exportStamp, exportFileName } from "./lib/save-file";
import { buildMarkdownPack, buildPromptsText, buildProjectData, buildCsv, buildStoryboardCsv, buildShotPromptPack } from "./lib/export-pack";
import { imageExt } from "./lib/image-canvas";
import { Minimap } from "./components/panels/Minimap";
import { GlobalSearch } from "./components/panels/GlobalSearch";
import { NodeCard } from "./components/canvas/NodeCard";
import { AiChatComposer, GeneratePanel } from "./components/panels/AiPanels";
import { fetchLottieText } from "./components/panels/AnimSections";
import { AssetList, BookmarkMenu, type CardSearchNav, LibraryPanel } from "./components/panels/AssetPanels";
import { BoardMenu, CardTemplatesPanel } from "./components/panels/BoardMenu";
import { DataPanel } from "./components/panels/DataPanel";
import { BatchEditDialog, MultiAngleDialog, StoryProjectDialog, VariantPicker } from "./components/panels/GenerateDialogs";
import { HistoryPanel, ImagePreview } from "./components/panels/HistoryPanel";
import { ImageEditor } from "./components/panels/ImageEditor";
import { Inspector } from "./components/panels/Inspector";
import { LayersPanel } from "./components/panels/LayersPanel";
import { PngExportDialog } from "./components/panels/PngExportDialog";
import { SubjectPanel, TimelinePanel, TimelinePreview } from "./components/panels/TimelinePanel";
import { renderAnimatedBlob } from "./lib/anim-export";
import { type BoardStateSnapshot, type ContextMenuState, type ExportScope, GENERATABLE_KINDS, boardStateKey, copyText, nodeToFull } from "./lib/app-shared";
import { renderCanvasPng } from "./lib/canvas-png";
import { FIELDS } from "./lib/fields";
import { blobToBase64, canvasToPngBlob, computeCutout, cropCanvas, cutoutBBox, cutoutToCanvas, hashDistance, imageAverageHash, loadImageElement, processImageFile, referenceNodeFor, referencePayloadFor } from "./lib/image-tools";

// Component engineering round 3 (v0.11.0): NodeCard, Inspector,
// panels, dialogs and image/anim helpers live in components/ and
// lib/ — App.tsx is the composition layer only (docs/COMPONENTS.md).

setFailureNoticeText(
() => "刚才的操作没成功，内容还在，请再试一次。",
);

export function App() {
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
  // On-demand panels: selecting a card shows only its outline + top
  // bar — no popup. A panel appears only when the user picks that
  // function （属性 in the top bar / 生成 / the AI capsule), one at a
  // time; clicking blank canvas (deselect) closes it.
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
  // The inspector registers its auto-save flush here so card-toolbar
  // actions (generate / export / duplicate / template) can save any
  // just-typed property edits before reading the card server-side.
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
  // Hand tool (Figma/Jimeng): persistent pan mode from the left rail
  // (H toggles, V back to select). While on, pressing anywhere on the
  // canvas — blank, card, edge, resize handle — drags the canvas
  // instead of selecting/moving; a plain click changes nothing.
  // Space-hold and middle-button stay as temporary hand in select mode.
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
  const [snapGuides, setSnapGuides] = useState<{
    x: number | null; y: number | null;
    labelX: string | null; labelY: string | null;
    atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  }>({ x: null, y: null, labelX: null, labelY: null, atX: 0, atY: 0, measures: [] });
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [, setHistoryVersion] = useState(0);
  const clipboardRef = useRef<BoardStateSnapshot | null>(null);
  const pasteCountRef = useRef(0);
  const [connectFromId, setConnectFromId] = useState<number | null>(null);
  // Text tool: armed from the rail, next canvas tap places the text
  // there and opens inline editing. editingTextId is the text card
  // currently being typed in (double-click reopens it).
  const [textToolArmed, setTextToolArmed] = useState(false);
  const [editingTextId, setEditingTextId] = useState<number | null>(null);
  // Typed toast (round 5): success / error / info, with an optional
  // action button — 撤销 after a delete, 重试 after a failure.
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  // Motion state: which card just landed (entrance pop), which is
  // being dragged (lift), whether tidy-up is gliding cards, and
  // which board is still in its first-open stagger window.
  const [freshNodeId, setFreshNodeId] = useState<number | null>(null);
  const [freshEdgeId, setFreshEdgeId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [layoutAnimating, setLayoutAnimating] = useState(false);
  const [staggerBoardId, setStaggerBoardId] = useState<number | null>(null);
  // Jimeng 资产管理 drawer: 画布资产 / 全部资产 tabs, closed by
  // default so the canvas is full-screen.
  const [showAssets, setShowAssets] = useState(false);
  const [assetsTab, setAssetsTab] = useState<"list" | "library" | "subjects">("list");
  // Card-search result navigation （资产列表「搜索卡片」): ordered hit
  // ids + current hit, owned here so the floating prev/next capsule
  // survives the asset panel closing on phones after a jump.
  const [cardSearchNav, setCardSearchNav] = useState<CardSearchNav | null>(null);
  const [showLayers, setShowLayers] = useState(false);
  // Active card-internal layer （图层面板 / 卡上点选覆盖层共用）.
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelinePreview, setTimelinePreview] = useState(false);
  const [showMinimap, setShowMinimap] = useState(() => {
    try {
      return window.localStorage.getItem("canvas-minimap") !== "off";
    } catch {
      return true;
    }
  });
  const toggleMinimap = useCallback(() => {
    setShowMinimap((v) => {
      try {
        window.localStorage.setItem("canvas-minimap", v ? "off" : "on");
      } catch {
        /* best-effort */
      }
      return !v;
    });
  }, []);
  // Jimeng layout: immersive full-screen canvas, dark by default,
  // light switchable (remembered per device). The class goes on
  // <html> so every token (incl. canvas PNG export) follows.
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return window.localStorage.getItem("canvas-theme") === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });
  useEffect(() => {
    document.documentElement.classList.toggle("theme-dark", theme === "dark");
    document.documentElement.classList.toggle("theme-light", theme === "light");
    try {
      window.localStorage.setItem("canvas-theme", theme);
    } catch {
      /* best-effort */
    }
  }, [theme]);
  const [edgeInsertId, setEdgeInsertId] = useState<number | null>(null);
  const [showTopMore, setShowTopMore] = useState(false);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [showBatchMore, setShowBatchMore] = useState(false);
  const [showBatchAlign, setShowBatchAlign] = useState(false);
  const batchBarRef = useRef<HTMLDivElement>(null);
  const [showHelp, setShowHelp] = useState(false);
  // Round 5: three-step onboarding (once, skippable, reopenable from
  // help), global search palette (Ctrl/Cmd+K), recent cards.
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
  const [showBoards, setShowBoards] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  // Export menu: low-frequency formats fold under 更多格式 so the
  // common exports fit one screen (Figma/Jimeng export spec).
  const [showExportMore, setShowExportMore] = useState(false);
  // Which export is running ("zip" | "png" | "import"), for the
  // button spinner and to stop double-taps starting a second pack.
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [showTidyMenu, setShowTidyMenu] = useState(false); // 整理 section inside 更多
  // Read-only presentation mode: pan/zoom/preview/export only.
  // Effective readOnly (below) also turns on offline / on cache.
  const [readOnlyManual, setReadOnly] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  // One dismissal spec for every transient menu （项目 / 导出 / 更多 /
  // 更多工具 / 图形 / 书签 / 批量）: tap outside, press Esc, or tap
  // the trigger again to close; opening one closes the rest so menus
  // never stack. Menu roots and their triggers carry data-popup so
  // the outside-tap handler can tell inside from outside. Docked
  // panels （资产 / 图层 / 时间线） keep their X + toggle + Esc.
  const closeMenus = useCallback((except?: string) => {
    if (except !== "boards") setShowBoards(false);
    if (except !== "export") setShowExportMenu(false);
    if (except !== "topMore") setShowTopMore(false);
    if (except !== "moreTools") setShowMoreTools(false);
    if (except !== "shape") setShowShapeMenu(false);
    if (except !== "bookmarks") setShowBookmarks(false);
    if (except !== "batch") {
      setShowBatchMore(false);
      setShowBatchAlign(false);
    }
  }, []);
  // Docked panels （资产 / 图层 / 时间线） never stack with a menu:
  // opening any menu folds them away, opening a panel closes menus.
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
  // Round 4: AI story project, variant picker, image editor,
  // trash/activity/backup panel, batch generation queue.
  const [showStory, setShowStory] = useState(false);
  const [variantNodeId, setVariantNodeId] = useState<number | null>(null);
  const [angleNodeId, setAngleNodeId] = useState<number | null>(null);
  const [batchDialog, setBatchDialog] = useState<"rename" | "tags" | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [variantInstruction, setVariantInstruction] = useState("");
  const [imageEditId, setImageEditId] = useState<number | null>(null);
  // Edit dialog holds only 裁剪 / 圈注; 超清 is its own top-bar entry
  // (same dialog, no tab row), 抠图 lives in the PNG export dialog.
  const [imageEditTab, setImageEditTab] = useState<
    "crop" | "upscale" | "annotate" | "text"
  >("crop");
  const [pngExportId, setPngExportId] = useState<number | null>(null);
  const [pngExportMode, setPngExportMode] = useState<
    "transparent" | "original"
  >("transparent");
  // 与 AI 对话 composer (Jimeng-style): selected pictures ride along
  // as reference chips automatically — no confirm dialog in between.
  const [showAiChat, setShowAiChat] = useState(false);
  // Card top bar 「首尾帧」 asks the inspector to open + scroll to its
  // first/last-frame group.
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
  // Saved card templates live in 更多工具 → 卡片模板 (not the
  // project popup, which is just switch + 新建画布).
  const [showTemplates, setShowTemplates] = useState(false);
  // UI design mode: editor dialog for one ui card + AI generate dialog.
  const [uiEditorId, setUiEditorId] = useState<number | null>(null);
  const [prototypeStartId, setPrototypeStartId] = useState<number | null>(null);
  const [showUiGenerate, setShowUiGenerate] = useState(false);
  const [batchGen, setBatchGen] = useState<{
    label: string;
    total: number;
    done: number;
    current: string;
    failed: { id: number; title: string }[];
    finished: boolean;
    cancelled: boolean;
    startedAt: number;
    items: {
      key: string;
      nodeId: number;
      title: string;
      status: "waiting" | "running" | "done" | "failed" | "cancelled";
      instruction: string;
      orientation?: "square" | "landscape" | "portrait";
      titleOverride?: string;
      attempts: number;
    }[];
  } | null>(null);
  const batchCancelRef = useRef(false);
  const batchSkipRef = useRef<Set<string>>(new Set());
  const [queueExpanded, setQueueExpanded] = useState(true);
  const [queueNow, setQueueNow] = useState(() => Date.now());
  useEffect(() => {
    if (!batchGen || batchGen.finished) return;
    const t = window.setInterval(() => setQueueNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [batchGen?.finished, batchGen == null]);
  // Automatic backup to an export ZIP on the user's device.
  const [autoBackup, setAutoBackup] = useState<{
    enabled: boolean;
    intervalMin: number;
    lastAt: number;
    lastKey: string;
  }>(() => {
    try {
      const raw = window.localStorage.getItem("canvas-auto-backup");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          enabled: boolean;
          intervalMin: number;
          lastAt: number;
          lastKey: string;
        }>;
        return {
          enabled: parsed.enabled ?? true,
          intervalMin: parsed.intervalMin ?? 30,
          lastAt: parsed.lastAt ?? Date.now(),
          lastKey: parsed.lastKey ?? "",
        };
      }
    } catch {
      /* fall through */
    }
    return { enabled: true, intervalMin: 30, lastAt: Date.now(), lastKey: "" };
  });
  const saveAutoBackup = useCallback(
    (next: {
      enabled: boolean;
      intervalMin: number;
      lastAt: number;
      lastKey: string;
    }) => {
      setAutoBackup(next);
      try {
        window.localStorage.setItem("canvas-auto-backup", JSON.stringify(next));
      } catch {
        /* best-effort */
      }
    },
    [],
  );
  const [duplicateGroups, setDuplicateGroups] = useState<
    CanvasNode[][] | null
  >(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const [duplicateKeeper, setDuplicateKeeper] = useState<Record<number, number>>({});
  const [duplicateMerging, setDuplicateMerging] = useState(false);
  // 流畅模式: earlier viewport culling + thumbnail-first images for
  // big boards / low-memory phones. Remembered per device.
  const [smoothMode, setSmoothMode] = useState<boolean>(() => {
    try { return window.localStorage.getItem("canvas-smooth-mode") === "1"; }
    catch { return false; }
  });
  const toggleSmoothMode = useCallback((on: boolean) => {
    setSmoothMode(on);
    try { window.localStorage.setItem("canvas-smooth-mode", on ? "1" : "0"); } catch { /* best-effort */ }
  }, []);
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
      setNotice({
        text,
        kind: opts?.kind ?? "success",
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
      setNoticeLeaving(false);
      window.clearTimeout(noticeTimer.current);
      // Action toasts stay long enough to reach the button; errors
      // linger a little longer than confirmations.
      const stay = opts?.onAction ? 6500 : opts?.kind === "error" ? 4600 : 2600;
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

  // ---- Animated viewport ----
  // Fit / tidy / focus / zoom buttons / minimap glide instead of
  // teleporting, so the eye can track where cards went. Duration
  // scales with travel distance (skill: 100px base, longer = slower,
  // capped). Any direct manipulation cancels the glide instantly.
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  // Interval-driven, not rAF: progress is computed from timestamps,
  // so if the WebView throttles timers/rAF the next tick still lands
  // the glide instead of leaving the viewport stranded mid-move.
  const viewportAnimRef = useRef<number | null>(null);
  const cancelViewportAnim = useCallback(() => {
    if (viewportAnimRef.current != null) {
      window.clearInterval(viewportAnimRef.current);
      viewportAnimRef.current = null;
    }
  }, []);
  const animateViewport = useCallback(
    (target: Viewport, baseMs = 420) => {
      cancelViewportAnim();
      const from = viewportRef.current;
      const dist = Math.hypot(target.x - from.x, target.y - from.y);
      const zoomDist = Math.abs(Math.log(target.k / from.k)) * 320;
      if (prefersReducedMotion() || (dist < 2 && zoomDist < 2)) {
        setViewport(target);
        return;
      }
      const duration = clamp(baseMs * (0.65 + Math.max(dist, zoomDist) / 900), 240, 640);
      const start = performance.now();
      const step = () => {
        const t = clamp((performance.now() - start) / duration, 0, 1);
        const e = easeStandard(t);
        // Interpolate zoom in log space so it feels even.
        const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
        setViewport({
          k,
          x: from.x + (target.x - from.x) * e,
          y: from.y + (target.y - from.y) * e,
        });
        if (t >= 1) cancelViewportAnim();
      };
      step();
      viewportAnimRef.current = window.setInterval(step, 16);
    },
    [cancelViewportAnim],
  );
  useEffect(() => cancelViewportAnim, [cancelViewportAnim]);

  // Offline edit queue (persisted): edits made without network are
  // replayed on reconnect; queued deletes hide their cards locally.
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueEntry[]>(() => {
    try {
      return parseOfflineQueue(
        window.localStorage.getItem("canvas-offline-queue-v1"),
      );
    } catch {
      return [];
    }
  });
  const offlineQueueRef = useRef(offlineQueue);
  offlineQueueRef.current = offlineQueue;
  const persistQueue = useCallback((next: OfflineQueueEntry[]) => {
    offlineQueueRef.current = next;
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(
        "canvas-offline-queue-v1",
        JSON.stringify(next),
      );
    } catch {
      /* quota: queue stays in memory for this session */
    }
  }, []);
  const pendingDeleteIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteNode" && typeof e.args.id === "number")
        ids.add(e.args.id);
      if (e.action === "deleteNodes" && Array.isArray(e.args.ids))
        for (const id of e.args.ids)
          if (typeof id === "number") ids.add(id);
    }
    return ids;
  }, [offlineQueue]);
  const pendingDeleteEdgeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteEdge" && typeof e.args.id === "number")
        ids.add(e.args.id);
    }
    return ids;
  }, [offlineQueue]);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: () => api.getWorkspace({}),
    // Fail into the retry UI quickly instead of spinning through long
    // backoff retries, which reads as "打不开".
    retry: 1,
  });
  // Offline cache: the last successfully loaded workspace + board are
  // kept in localStorage, so a network drop still shows the canvas
  // (read-only) instead of an error screen.
  const [offlineCache] = useState<{
    boards: Board[];
    boardId: number;
    boardData: BoardData;
    savedAt: number;
  } | null>(() => {
    try {
      const raw = window.localStorage.getItem("canvas-offline-cache");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        boards?: Board[];
        boardId?: number;
        boardData?: BoardData;
        savedAt?: number;
      };
      if (!parsed.boards || !parsed.boardData || parsed.boardId == null) {
        return null;
      }
      return {
        boards: parsed.boards,
        boardId: parsed.boardId,
        boardData: parsed.boardData,
        savedAt: parsed.savedAt ?? 0,
      };
    } catch {
      return null;
    }
  });
  const cacheUsable =
    offlineCache != null && (workspace.isError || !isOnline);
  const boards: Board[] =
    workspace.data?.boards ?? (cacheUsable ? offlineCache.boards : []);
  const activeBoard =
    boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const activeBoardId = activeBoard?.id ?? null;

  useEffect(() => {
    if (activeBoardId != null) {
      writeSavedBoardId(activeBoardId);
      if (boardId !== activeBoardId) setBoardId(activeBoardId);
    }
  }, [activeBoardId, boardId]);

  const boardQuery = useQuery({
    queryKey: ["board", activeBoardId],
    queryFn: () => api.getBoard({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null,
    retry: 1,
  });
  // Board open timing (real measured ms, shown in 运行状态）.
  useEffect(() => {
    if (boardOpenStartRef.current.boardId !== activeBoardId) {
      boardOpenStartRef.current = { boardId: activeBoardId, at: performance.now() };
      setBoardOpenMs(null);
    }
  }, [activeBoardId]);
  useEffect(() => {
    if (activeBoardId != null && boardQuery.data && boardOpenMs == null) {
      setBoardOpenMs(Math.round(performance.now() - boardOpenStartRef.current.at));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.data]);
  // Opening covers both requests: if the workspace list fails, the board
  // query never runs, so its own flags alone would spin forever with no
  // way out. Surface either failure (and a slow-open hint) instead.
  const syncQuery = useQuery({
    queryKey: ["sync", activeBoardId],
    queryFn: () => api.getSyncStatus({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null && isOnline,
    refetchInterval: 20000,
    retry: 0,
  });
  const [syncDismissedAt, setSyncDismissedAt] = useState("");
  const localNewestMs = (boardQuery.data?.nodes ?? []).reduce(
    (m, n) => Math.max(m, Date.parse(n.updatedAt) || 0),
    0,
  );
  const serverNewestMs = syncQuery.data ? Date.parse(syncQuery.data.updatedAt) || 0 : 0;
  const syncConflict =
    !!syncQuery.data &&
    mutating === 0 &&
    !!boardQuery.data &&
    serverNewestMs > localNewestMs + 3000 &&
    syncQuery.data.updatedAt !== syncDismissedAt;
  const rawOpenError = workspace.isError || boardQuery.isError;
  const usingCache =
    offlineCache != null &&
    !boardQuery.data &&
    offlineCache.boardId === activeBoardId &&
    (rawOpenError || !isOnline);
  const opening =
    !usingCache &&
    (workspace.isPending || (activeBoardId != null && boardQuery.isPending));
  const openError = rawOpenError && !usingCache;
  const readOnly = readOnlyManual || usingCache;
  const [slowOpen, setSlowOpen] = useState(false);
  useEffect(() => {
    if (!opening) {
      setSlowOpen(false);
      return;
    }
    const t = window.setTimeout(() => setSlowOpen(true), 6000);
    return () => window.clearTimeout(t);
  }, [opening]);
  // First open ever: three-step guide. Skipping or finishing marks
  // it done forever; help can reopen it any time.
  const guideCheckedRef = useRef(false);
  useEffect(() => {
    if (opening || openError || guideCheckedRef.current) return;
    guideCheckedRef.current = true;
    try {
      if (window.localStorage.getItem("canvas-guide-v1") !== "done") {
        setShowGuide(true);
      }
    } catch {
      /* storage unavailable: no guide, no nagging */
    }
  }, [opening, openError]);
  const retryOpen = useCallback(() => {
    void workspace.refetch();
    if (activeBoardId != null) void boardQuery.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId]);
  const effectiveBoardData =
    boardQuery.data ?? (usingCache ? offlineCache.boardData : undefined);
  const serverNodes = useMemo(
    () => effectiveBoardData?.nodes ?? [],
    [effectiveBoardData],
  );
  const edges: CanvasEdge[] = (effectiveBoardData?.edges ?? []).filter(
    (e) =>
      !pendingDeleteEdgeIds.has(e.id) &&
      !pendingDeleteIds.has(e.fromId) &&
      !pendingDeleteIds.has(e.toId),
  );

  // Keep the offline cache fresh whenever real data lands.
  useEffect(() => {
    if (!workspace.data || !boardQuery.data || activeBoardId == null) return;
    try {
      window.localStorage.setItem(
        "canvas-offline-cache",
        JSON.stringify({
          boards: workspace.data.boards,
          boardId: activeBoardId,
          boardData: boardQuery.data,
          savedAt: Date.now(),
        }),
      );
    } catch {
      /* quota: cache is best-effort */
    }
  }, [workspace.data, boardQuery.data, activeBoardId]);

  // Back online: refresh everything so cache mode lifts itself.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !wasOnlineRef.current) {
      void workspace.refetch();
      if (activeBoardId != null) void boardQuery.refetch();
      showNotice("网络恢复了，画布已同步，可以继续编辑");
    }
    wasOnlineRef.current = isOnline;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const nodes = useMemo(
    () =>
      serverNodes
        .filter((n) => !pendingDeleteIds.has(n.id))
        .map((n) => {
          const o = overrides[n.id];
          return o ? { ...n, ...o } : n;
        }),
    [serverNodes, overrides, pendingDeleteIds],
  );
  const nodeById = useMemo(() => {
    const m = new Map<number, CanvasNode>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);
  const selected = selectedId != null ? (nodeById.get(selectedId) ?? null) : null;

  // Panels stay mounted ~190ms after closing so they can exit toward
  // where they came from instead of vanishing. The inspector and
  // connect banner keep their last content during that window.
  const boardsPresence = usePresence(showBoards);
  const exportPresence = usePresence(showExportMenu);
  const topMorePresence = usePresence(showTopMore);
  const moreToolsPresence = usePresence(showMoreTools);
  const bookmarksPresence = usePresence(showBookmarks);
  const assetsPresence = usePresence(showAssets, 200);
  const helpPresence = usePresence(showHelp, 210);
  const inspectorPresence = usePresence(
    openPanel?.kind === "inspector" &&
      selected != null &&
      selectedIds.length <= 1 &&
      !readOnly,
    200,
  );
  const generatePresence = usePresence(
    openPanel?.kind === "generate" && selected != null && !readOnly,
    200,
  );
  const aiPresence = usePresence(showAiChat, 200);
  // Panel lifetime follows the selection: deselect / multi-select
  // closes it; the property panel retargets to the newly clicked
  // card (it was opened by choice), generate/AI close (task panels
  // for one card — a landed result selects the new card).
  useEffect(() => {
    setOpenPanel((panel) => {
      if (!panel) return panel;
      if (selectedId == null || selectedIds.length > 1) return null;
      if (panel.nodeId === selectedId) return panel;
      return panel.kind === "inspector"
        ? { kind: "inspector", nodeId: selectedId }
        : null;
    });
  }, [selectedId, selectedIds.length]);
  const bannerPresence = usePresence(connectFromId != null);
  const lastSelectedRef = useRef<CanvasNode | null>(null);
  if (selected) lastSelectedRef.current = selected;
  const inspectorNode = selected ?? lastSelectedRef.current;
  const connectFromNode =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const lastConnectRef = useRef<CanvasNode | null>(null);
  if (connectFromNode) lastConnectRef.current = connectFromNode;
  const bannerNode = connectFromNode ?? lastConnectRef.current;

  // Prune drag overrides once the server copy matches them.
  useEffect(() => {
    setOverrides((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const idStr of ids) {
        const id = Number(idStr);
        const o = prev[id];
        const s = serverNodes.find((n) => n.id === id);
        if (!o || !s || (s.x === o.x && s.y === o.y && s.w === o.w && s.h === o.h)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [serverNodes]);

  const invalidateBoard = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    void queryClient.invalidateQueries({ queryKey: ["workspace"] });
  }, [queryClient, activeBoardId]);

  /* ---- Reliability: offline queue + auto-retry + ops log ----
     Editing existing cards/edges never loses work to a network drop:
     transient failures retry with backoff; if still unreachable the
     edit is persisted to a local queue and replayed on reconnect.
     Creates/generation/uploads need a live round-trip (new ids /
     megabytes) and keep their explicit retry toast instead. */
  const recordOpsLocal = useCallback(
    (
      kind: OpsLogEntry["kind"],
      action: string,
      message: string,
      durationMs = 0,
    ) => {
      try {
        const log = parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
        window.localStorage.setItem(
          "canvas-ops-log-v1",
          JSON.stringify(
            appendOpsLog(log, {
              kind,
              action,
              message,
              durationMs,
              at: Date.now(),
            }),
          ),
        );
      } catch {
        /* best-effort */
      }
      if ((kind === "error" || kind === "slow") && navigator.onLine) {
        void api
          .reportOps({
            kind,
            action,
            message: message.slice(0, 200),
            durationMs: Math.round(durationMs),
            boardId: activeBoardId,
          })
          .catch(() => undefined);
      }
    },
    [activeBoardId],
  );
  const queueEdit = useCallback(
    (action: OfflineAction, args: Record<string, unknown>, label: string) => {
      const entry: OfflineQueueEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        action,
        args,
        queuedAt: Date.now(),
        label,
      };
      persistQueue(enqueueOffline(offlineQueueRef.current, entry));
      recordOpsLocal("offline", action, `${label}已排队待同步`);
    },
    [persistQueue, recordOpsLocal],
  );
  /** Run an edit with backoff retry; on unreachable network, queue it
   *  and resolve with `queuedResult` (marked queued) instead of
   *  throwing the user's work away. */
  const runEdit = useCallback(
    async <T,>(
      action: OfflineAction,
      args: Record<string, unknown>,
      label: string,
      fn: () => Promise<T>,
      queuedResult: T,
    ): Promise<T> => {
      const started = performance.now();
      let lastError: unknown = null;
      for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
        try {
          const result = await fn();
          const duration = performance.now() - started;
          if (duration > SLOW_OP_MS) {
            recordOpsLocal("slow", action, `${label}耗时较长`, duration);
          }
          return result;
        } catch (e) {
          lastError = e;
          const message = e instanceof Error ? e.message : "";
          if (
            attempt < MAX_AUTO_RETRIES &&
            isRetryableFailure(message, navigator.onLine)
          ) {
            await new Promise((r) =>
              window.setTimeout(r, retryDelayMs(attempt)),
            );
            continue;
          }
          break;
        }
      }
      const message =
        lastError instanceof Error ? lastError.message : "操作失败";
      const unreachable =
        !navigator.onLine || isRetryableFailure(message, true);
      if (unreachable && !/已在其他|锁定|太频繁/.test(message)) {
        queueEdit(action, args, label);
        showNotice(`网络不稳，「${label}」已保存在本机，联网后自动同步`, {
          kind: "info",
        });
        return queuedResult;
      }
      if (/已在其他/.test(message)) {
        recordOpsLocal("conflict", action, message);
      } else {
        recordOpsLocal(
          "error",
          action,
          message,
          performance.now() - started,
        );
      }
      throw lastError instanceof Error ? lastError : new Error(message);
    },
    [queueEdit, recordOpsLocal, showNotice],
  );
  const replayingRef = useRef(false);
  const replayQueue = useCallback(async () => {
    if (replayingRef.current || !navigator.onLine) return;
    if (offlineQueueRef.current.length === 0) return;
    replayingRef.current = true;
    let synced = 0;
    try {
      while (offlineQueueRef.current.length > 0 && navigator.onLine) {
        const entry = offlineQueueRef.current[0];
        if (!entry) break;
        try {
          const a = entry.args;
          if (entry.action === "updateNode")
            await api.updateNode(a as Parameters<typeof api.updateNode>[0]);
          else if (entry.action === "batchUpdateNodes")
            await api.batchUpdateNodes(
              a as Parameters<typeof api.batchUpdateNodes>[0],
            );
          else if (entry.action === "deleteNode")
            await api.deleteNode(a as Parameters<typeof api.deleteNode>[0]);
          else if (entry.action === "deleteNodes")
            await api.deleteNodes(a as Parameters<typeof api.deleteNodes>[0]);
          else if (entry.action === "createEdge")
            await api.createEdge(a as Parameters<typeof api.createEdge>[0]);
          else if (entry.action === "deleteEdge")
            await api.deleteEdge(a as Parameters<typeof api.deleteEdge>[0]);
          else if (entry.action === "updateEdgeLabel")
            await api.updateEdgeLabel(
              a as Parameters<typeof api.updateEdgeLabel>[0],
            );
          persistQueue(
            offlineQueueRef.current.filter((e) => e.id !== entry.id),
          );
          synced += 1;
        } catch (e) {
          const message = e instanceof Error ? e.message : "";
          if (!navigator.onLine || isRetryableFailure(message, true)) {
            break; // still unreachable: keep the rest queued
          }
          // Permanent failure (conflict / card gone / validation):
          // drop it, tell the user, keep syncing the rest.
          persistQueue(
            offlineQueueRef.current.filter((x) => x.id !== entry.id),
          );
          recordOpsLocal(
            /已在其他/.test(message) ? "conflict" : "error",
            entry.action,
            `离线「${entry.label}」同步失败：${message}`,
          );
          showNotice(`离线「${entry.label}」没同步上：${message}`, {
            kind: "error",
          });
        }
      }
    } finally {
      replayingRef.current = false;
    }
    if (synced > 0) {
      invalidateBoard();
      showNotice(`已同步 ${synced} 项离线编辑`);
    }
  }, [invalidateBoard, persistQueue, recordOpsLocal, showNotice]);
  // Replay on reconnect and once on open (crash/close with a queue).
  useEffect(() => {
    if (isOnline) void replayQueue();
  }, [isOnline, replayQueue]);

  // Newest updatedAt we know per card (own saves included), so the
  // optimistic-lock token never goes stale between autosave bursts.
  const lastSavedUpdatedAtRef = useRef(new Map<number, string>());
  const markFreshNode = useCallback((id: number) => {
    setFreshNodeId(id);
    window.setTimeout(
      () => setFreshNodeId((cur) => (cur === id ? null : cur)),
      460,
    );
  }, []);

  // ---- Undo / redo -------------------------------------------------
  // Every observed board change pushes the previous state (bursts
  // within ~900ms coalesce into one step, so tidy-up / batch moves
  // undo as one). Undo restores the exact state server-side, ids and
  // images included.
  const pastRef = useRef<BoardStateSnapshot[]>([]);
  const futureRef = useRef<BoardStateSnapshot[]>([]);
  const lastStateRef = useRef<{
    boardId: number;
    key: string;
    state: BoardStateSnapshot;
  } | null>(null);
  const coalesceUntilRef = useRef(0);
  const applyingRef = useRef<{ key: string; until: number } | null>(null);
  const bumpHistory = useCallback(
    () => setHistoryVersion((v) => v + 1),
    [],
  );

  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) {
      return;
    }
    const state: BoardStateSnapshot = { nodes: serverNodes, edges };
    const key = boardStateKey(state);
    const last = lastStateRef.current;
    if (!last || last.boardId !== activeBoardId) {
      pastRef.current = [];
      futureRef.current = [];
      applyingRef.current = null;
      lastStateRef.current = { boardId: activeBoardId, key, state };
      bumpHistory();
      return;
    }
    if (applyingRef.current) {
      if (key === applyingRef.current.key || Date.now() > applyingRef.current.until) {
        applyingRef.current = null;
        lastStateRef.current = { boardId: activeBoardId, key, state };
      }
      return;
    }
    if (key === last.key) {
      lastStateRef.current = { boardId: activeBoardId, key, state };
      return;
    }
    const now = Date.now();
    if (now >= coalesceUntilRef.current) {
      pastRef.current = [...pastRef.current.slice(-59), last.state];
      futureRef.current = [];
      bumpHistory();
    }
    coalesceUntilRef.current = now + 900;
    lastStateRef.current = { boardId: activeBoardId, key, state };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, serverNodes, edges]);

  const applyHistoryState = useCallback(
    async (target: BoardStateSnapshot, direction: "undo" | "redo") => {
      if (activeBoardId == null || historyBusy) return;
      const last = lastStateRef.current;
      if (!last) return;
      setHistoryBusy(true);
      applyingRef.current = {
        key: boardStateKey(target),
        until: Date.now() + 8000,
      };
      try {
        await api.replaceBoardState({
          boardId: activeBoardId,
          nodes: target.nodes.map(nodeToFull),
          edges: target.edges.map((e) => ({
            id: e.id,
            fromId: e.fromId,
            toId: e.toId,
            label: e.label ?? "",
          })),
        });
        const targetIds = new Set(target.nodes.map((n) => n.id));
        setSelection(selectedIds.filter((id) => targetIds.has(id)));
        if (selectedEdgeId != null && !target.edges.some((e) => e.id === selectedEdgeId)) {
          setSelectedEdgeId(null);
        }
        invalidateBoard();
        showNotice(direction === "undo" ? "已撤销" : "已重做");
      } catch {
        applyingRef.current = null;
        // Put the stacks back the way they were.
        if (direction === "undo") {
          futureRef.current = futureRef.current.slice(0, -1);
          pastRef.current = [...pastRef.current, target];
        } else {
          pastRef.current = pastRef.current.slice(0, -1);
          futureRef.current = [...futureRef.current, target];
        }
        bumpHistory();
        showNotice("撤销失败，请再试一次", { kind: "error" });
      } finally {
        setHistoryBusy(false);
      }
    },
    [activeBoardId, historyBusy, invalidateBoard, selectedIds, selectedEdgeId, setSelection, showNotice, bumpHistory],
  );

  const undo = useCallback(() => {
    const target = pastRef.current[pastRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, last.state];
    bumpHistory();
    void applyHistoryState(target, "undo");
  }, [applyHistoryState, bumpHistory, historyBusy]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, last.state];
    bumpHistory();
    void applyHistoryState(target, "redo");
  }, [applyHistoryState, bumpHistory, historyBusy]);

  // Toast 撤销 after a delete: the history stack only learns about
  // the deletion once the refetched board lands, so wait until the
  // observed state no longer contains the deleted ids, then undo.
  const undoDelete = useCallback(
    (ids: number[]) => {
      const started = Date.now();
      const tick = () => {
        const last = lastStateRef.current;
        const gone =
          last != null && !last.state.nodes.some((n) => ids.includes(n.id));
        if (gone || Date.now() - started > 3500) {
          undo();
          return;
        }
        window.setTimeout(tick, 150);
      };
      tick();
    },
    [undo],
  );

  // ---- Automatic version snapshots --------------------------------
  // On open (throttled to hourly server-side) and every 5 minutes
  // while the board keeps changing. Manual versions live in the
  // history panel.
  const autoSnapBoardRef = useRef<number | null>(null);
  const autoSnapKeyRef = useRef("");
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) return;
    if (autoSnapBoardRef.current !== activeBoardId) {
      autoSnapBoardRef.current = activeBoardId;
      autoSnapKeyRef.current = boardStateKey({ nodes: serverNodes, edges });
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 60,
        })
        .catch(() => undefined);
    }
    const timer = window.setInterval(() => {
      const last = lastStateRef.current;
      if (!last || last.boardId !== activeBoardId) return;
      if (last.key === autoSnapKeyRef.current) return;
      autoSnapKeyRef.current = last.key;
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 5,
        })
        .then(() =>
          queryClient.invalidateQueries({
            queryKey: ["snapshots", activeBoardId],
          }),
        )
        .catch(() => undefined);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

  const snapshotsQuery = useQuery({
    queryKey: ["snapshots", activeBoardId],
    queryFn: () => api.listSnapshots({ boardId: activeBoardId ?? 0 }),
    enabled: showHistory && activeBoardId != null,
    retry: 1,
  });

  const createNode = useMutation({
    mutationFn: (args: Parameters<typeof api.createNode>[0]) => api.createNode(args),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      if (node.kind === "text") setEditingTextId(node.id);
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("新建卡片失败，内容没丢", () => createNode.mutate(args)),
  });
  const updateNode = useMutation({
    mutationFn: (args: Parameters<typeof api.updateNode>[0]) =>
      runEdit(
        "updateNode",
        args as Record<string, unknown>,
        "保存卡片",
        () => api.updateNode(args),
        { ok: true as const, updatedAt: args.expectedUpdatedAt ?? "" },
      ),
    onSuccess: (result, args) => {
      if (result.updatedAt) {
        lastSavedUpdatedAtRef.current.set(args.id, result.updatedAt);
      }
      invalidateBoard();
    },
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => {
            void boardQuery.refetch();
            void syncQuery.refetch();
          },
        });
        return;
      }
      showError(message || "保存失败，内容还在", () =>
        updateNode.mutate(args),
      );
    },
  });
  const deleteNode = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteNode", { id }, "删除卡片", () => api.deleteNode({ id }), {
        ok: true as const,
      }),
    onSuccess: (_d, id) => {
      if (selectedId === id) setSelectedId(null);
      if (connectFromId === id) setConnectFromId(null);
      showNotice("已移入回收站", {
        actionLabel: "撤销",
        onAction: () => undoDelete([id]),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除失败", () => deleteNode.mutate(id)),
  });
  const duplicateNode = useMutation({
    mutationFn: (id: number) => api.duplicateNode({ id }),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      markFreshNode(node.id);
      showNotice("已复制一张");
      invalidateBoard();
    },
    onError: (_e, id) => showError("复制失败", () => duplicateNode.mutate(id)),
  });
  const removeNodeImage = useMutation({
    mutationFn: (id: number) => api.clearImage({ nodeId: id }),
    onSuccess: () => {
      showNotice("图片已移除");
      invalidateBoard();
    },
    onError: () => showNotice("移除失败，请再试一次"),
  });
  const saveNodeTemplate = useCallback(
    async (node: CanvasNode) => {
      await flushInspector();
      try {
        await api.saveTemplate({ nodeId: node.id, name: node.title.trim() });
        showNotice("已存为模板，在左侧「更多工具 → 卡片模板」里可跨项目复用");
      } catch {
        showNotice("存为模板失败，请再试一次");
      }
    },
    [flushInspector, showNotice],
  );
  const createEdge = useMutation({
    mutationFn: (args: Parameters<typeof api.createEdge>[0]) =>
      runEdit(
        "createEdge",
        args as Record<string, unknown>,
        "连线",
        () => api.createEdge(args),
        { id: -1 },
      ),
    onSuccess: ({ id }) => {
      // The new edge draws itself from source to target, then the
      // draw class comes off so selection dashes work normally.
      setFreshEdgeId(id);
      window.setTimeout(
        () => setFreshEdgeId((cur) => (cur === id ? null : cur)),
        520,
      );
      if (id > 0) showNotice("连上了");
      invalidateBoard();
    },
    onError: (_e, args) => showError("连线失败", () => createEdge.mutate(args)),
  });
  const deleteEdge = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteEdge", { id }, "删除连线", () => api.deleteEdge({ id }), {
        ok: true as const,
      }),
    onSuccess: () => {
      setSelectedEdgeId(null);
      showNotice("连线已删除", {
        actionLabel: "撤销",
        onAction: () => undo(),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除连线失败", () => deleteEdge.mutate(id)),
  });
  const uploadImage = useMutation({
    mutationFn: (args: Parameters<typeof api.uploadImage>[0]) => api.uploadImage(args),
    onSuccess: () => {
      showNotice("参考图已放上卡片");
      invalidateBoard();
    },
    onError: (e, args) =>
      showError(e instanceof Error ? e.message : "上传失败", () =>
        uploadImage.mutate(args),
      ),
  });

  const generateFromCard = useMutation({
    mutationFn: (args: Parameters<typeof api.generateFromCard>[0]) =>
      api.generateFromCard(args),
    onMutate: (args) => setGeneratingId(args.sourceNodeId),
    onSuccess: ({ node, referenceUsed }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      showNotice(`生成好了，新卡「${node.title}」已落到画布上${referenceUsed ? "（已带参考图）" : ""}`);
      invalidateBoard();
      window.setTimeout(
        () => revealSpot(node.x, node.y, node.w, node.h),
        60,
      );
    },
    onError: (e, args) =>
      showError(
        e instanceof Error ? e.message : "生成失败，请换个描述再试",
        () => generateFromCard.mutate(args),
      ),
    onSettled: () => setGeneratingId(null),
  });

  const batchUpdateNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.batchUpdateNodes>[0]) =>
      runEdit(
        "batchUpdateNodes",
        args as Record<string, unknown>,
        "批量保存",
        () => api.batchUpdateNodes(args),
        { ok: true as const },
      ),
    onSuccess: invalidateBoard,
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => void boardQuery.refetch(),
        });
        return;
      }
      showError("批量移动保存失败", () => batchUpdateNodes.mutate(args));
    },
  });
  const deleteNodes = useMutation({
    mutationFn: (ids: number[]) =>
      runEdit(
        "deleteNodes",
        { ids },
        "批量删除",
        () => api.deleteNodes({ ids }),
        { deleted: ids.length },
      ),
    onSuccess: (_d, ids) => {
      setSelection(selectedIds.filter((id) => !ids.includes(id)));
      if (connectFromId != null && ids.includes(connectFromId)) {
        setConnectFromId(null);
      }
      showNotice(`已把 ${ids.length} 张卡移入回收站`, {
        actionLabel: "撤销",
        onAction: () => undoDelete(ids),
      });
      invalidateBoard();
    },
    onError: (_e, ids) =>
      showError("批量删除失败", () => deleteNodes.mutate(ids)),
  });
  const cloneNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.cloneNodes>[0]) =>
      api.cloneNodes(args),
    onSuccess: ({ nodes: created }) => {
      setSelection(created.map((n) => n.id));
      setSelectedEdgeId(null);
      showNotice(`已复制 ${created.length} 张卡`);
      invalidateBoard();
    },
    onError: (_e, args) => showError("复制失败", () => cloneNodes.mutate(args)),
  });
  const updateEdgeLabel = useMutation({
    mutationFn: (args: Parameters<typeof api.updateEdgeLabel>[0]) =>
      runEdit(
        "updateEdgeLabel",
        args as Record<string, unknown>,
        "连线标签",
        () => api.updateEdgeLabel(args),
        { ok: true as const },
      ),
    onSuccess: () => {
      showNotice("连线标签已保存");
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("标签保存失败", () => updateEdgeLabel.mutate(args)),
  });
  const createSnapshot = useMutation({
    mutationFn: (name: string) =>
      api.createSnapshot({
        boardId: activeBoardId ?? 0,
        name,
        kind: "manual",
        minIntervalMinutes: 0,
      }),
    onSuccess: () => {
      showNotice("版本已保存");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, name) =>
      showError("保存版本失败", () => createSnapshot.mutate(name)),
  });
  const restoreSnapshot = useMutation({
    mutationFn: (id: number) => api.restoreSnapshot({ id }),
    onSuccess: ({ nodeCount }) => {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
      showNotice(`已恢复到这个版本（${nodeCount} 张卡），恢复前的状态也自动备份了`);
      invalidateBoard();
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (e, id) =>
      showError(e instanceof Error ? e.message : "恢复失败", () =>
        restoreSnapshot.mutate(id),
      ),
  });
  const deleteSnapshot = useMutation({
    mutationFn: (id: number) => api.deleteSnapshot({ id }),
    onSuccess: () => {
      showNotice("版本已删除");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, id) =>
      showError("删除版本失败", () => deleteSnapshot.mutate(id)),
  });

  const centerWorld = useCallback((): { x: number; y: number } => {
    const el = canvasRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = (rect?.width ?? 800) / 2;
    const cy = (rect?.height ?? 600) / 2;
    return {
      x: (cx - viewport.x) / viewport.k,
      y: (cy - viewport.y) / viewport.k,
    };
  }, [viewport]);

  // New cards used to land within 30px of each other at the viewport
  // centre, so a few taps on the dock buried every card under the next.
  // Find the nearest spot to the centre that overlaps nothing.
  const findFreeSpot = useCallback(
    (w: number, h: number, center: { x: number; y: number }) => {
      const gap = 28;
      const overlaps = (x: number, y: number) =>
        nodes.some(
          (n) =>
            n.kind !== "frame" &&
            x < n.x + n.w + gap &&
            x + w + gap > n.x &&
            y < n.y + n.h + gap &&
            y + h + gap > n.y,
        );
      const baseX = center.x - w / 2;
      const baseY = center.y - h / 2;
      if (!overlaps(baseX, baseY)) return { x: baseX, y: baseY };
      const step = 64;
      for (let ring = 1; ring <= 28; ring++) {
        const offsets: { dx: number; dy: number }[] = [];
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) === ring) {
              offsets.push({ dx: i * step, dy: j * step });
            }
          }
        }
        offsets.sort(
          (a, b) => a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy),
        );
        for (const o of offsets) {
          if (!overlaps(baseX + o.dx, baseY + o.dy)) {
            return { x: baseX + o.dx, y: baseY + o.dy };
          }
        }
      }
      return { x: baseX, y: baseY };
    },
    [nodes],
  );

  // If the free spot fell outside the visible area (behind the header
  // or the bottom dock counts as outside), pan so the new card is seen.
  const revealSpot = useCallback(
    (x: number, y: number, w: number, h: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const sx = x * viewport.k + viewport.x;
      const sy = y * viewport.k + viewport.y;
      const bottomInset = rect.width < 640 ? 150 : 24;
      if (
        sx < 16 ||
        sy < 84 ||
        sx + w * viewport.k > rect.width - 16 ||
        sy + h * viewport.k > rect.height - bottomInset
      ) {
        // Glide to the new card so the user sees where it landed.
        animateViewport({
          k: viewport.k,
          x: rect.width / 2 - (x + w / 2) * viewport.k,
          y: rect.height / 2 - (y + h / 2) * viewport.k,
        });
      }
    },
    [viewport, animateViewport],
  );

  const addNode = useCallback(
    (
      kind: Kind,
      at?: { x: number; y: number },
      opts?: { data?: Record<string, string>; w?: number; h?: number; title?: string },
    ) => {
      if (activeBoardId == null) return;
      const meta = KIND_META[kind];
      const w = opts?.w ?? meta.w;
      const h = opts?.h ?? meta.h;
      const spot = at
        ? kind === "text"
          ? { x: at.x, y: at.y }
          : { x: at.x - w / 2, y: at.y - h / 2 }
        : findFreeSpot(w, h, centerWorld());
      if (!at) revealSpot(spot.x, spot.y, w, h);
      const shotCount = nodes.filter((n) => n.kind === "shot").length;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      const title =
        opts?.title ??
        (kind === "shot"
          ? `镜头 ${String(shotCount + 1).padStart(2, "0")}`
          : kind === "frame"
            ? `分组 ${frameCount + 1}`
            : meta.defaultTitle);
      createNode.mutate({
        boardId: activeBoardId,
        kind,
        title,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
        w,
        h,
        color: meta.color,
        data: {
          ...(meta.defaultData ?? {}),
          ...(kind === "ui" && !opts?.data?.uiDesign
            ? { uiDesign: serializeDesign(blankUiDesign()) }
            : {}),
          ...(opts?.data ?? {}),
        },
        ...(kind === "frame" ? { z: 0 } : {}),
      });
    },
    [activeBoardId, centerWorld, createNode, findFreeSpot, nodes, revealSpot],
  );

  // Inline text editing commit: empty new text removes itself
  // (Figma behaviour); title follows the first line so asset list /
  // search stay meaningful; height re-derives from content.
  const commitTextEdit = useCallback(
    (node: CanvasNode, raw: string) => {
      setEditingTextId((cur) => (cur === node.id ? null : cur));
      const text = raw.replace(/\s+$/, "");
      const hadText = (node.data.text ?? "").trim().length > 0;
      if (text.trim().length === 0 && !hadText) {
        deleteNode.mutate(node.id);
        showNotice("文字为空，已移除");
      } else if (text.trim().length === 0) {
        showNotice("文字不能为空，已保留原文");
      } else if (text !== (node.data.text ?? "")) {
        const style = textStyleOf(node.data);
        updateNode.mutate({
          id: node.id,
          title: (text.split("\n")[0] ?? "文字").slice(0, 80) || "文字",
          data: { ...node.data, text },
          h: measureTextHeight(text, node.w, style),
        });
      }
    },
    [deleteNode, updateNode, showNotice],
  );

  const updateTextStyle = useCallback(
    (node: CanvasNode, patch: Partial<TextStyle>) => {
      const style = { ...textStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...textStyleData(style) },
        h: measureTextHeight(node.data.text ?? "", node.w, style),
      });
    },
    [updateNode],
  );

  const fitAll = useCallback(
    (animate = true) => {
    const el = canvasRef.current;
    if (!el || nodes.length === 0) {
      if (animate) animateViewport({ x: 40, y: 30, k: 1 });
      else setViewport({ x: 40, y: 30, k: 1 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) return;
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...nodes.map((n) => n.y + n.h));
    // Frame inside the chrome: header pills on top, dock + zoom below.
    const narrow = rect.width < 640;
    const sideInset = narrow ? 76 : 88;
    const topInset = 84;
    const bottomInset = narrow ? 96 : 72;
    const k = clamp(
      Math.min(
        (rect.width - sideInset * 2) / (maxX - minX),
        (rect.height - topInset - bottomInset) / (maxY - minY),
      ),
      0.12,
      1.4,
    );
    const target = {
      k,
      x: rect.width / 2 - ((minX + maxX) / 2) * k,
      y:
        topInset +
        (rect.height - topInset - bottomInset) / 2 -
        ((minY + maxY) / 2) * k,
    };
    if (animate) animateViewport(target);
    else setViewport(target);
    },
    [nodes, animateViewport],
  );

  const tidyLayout = useCallback(
    (mode: "type" | "grid" | "rows" = "type") => {
    const framedIds = new Set<number>();
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      for (const m of frameMembers(f, nodes)) framedIds.add(m.id);
    }
    const lockedCount = nodes.filter(
      (n) => n.kind !== "frame" && isLayerLocked(n),
    ).length;
    const tidyNodes = nodes.filter(
      (n) =>
        n.kind !== "frame" &&
        n.kind !== "shape" &&
        !framedIds.has(n.id) &&
        !isLayerLocked(n),
    );
    if (tidyNodes.length === 0) {
      showNotice(
        nodes.length === 0
          ? "画布还是空的，先建一张卡"
          : lockedCount > 0
            ? "卡片都锁定了，先解锁再排齐"
            : "卡片都在分组框里，分组内不参与排齐",
      );
      return;
    }
    if (nodes.length === 0) {
      showNotice("画布还是空的，先建一张卡");
      return;
    }
    const order: Kind[] = [
      "text",
      "ui",
      "subject",
      "character",
      "audio",
      "lottie",
      "image",
      "ipadapter",
      "instantid",
      "prompt",
      "shot",
      "comment",
      "note",
    ];
    const byKindThenTitle = [...tidyNodes].sort(
      (a, b) =>
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
    );
    const planned = new Map<number, { x: number; y: number }>();
    if (mode === "grid") {
      // Even grid, reading order by type then title (镜头 01, 02, 03…).
      const cols = Math.max(1, Math.ceil(Math.sqrt(byKindThenTitle.length)));
      const cellW = Math.max(...byKindThenTitle.map((n) => n.w)) + 48;
      const cellH = Math.max(...byKindThenTitle.map((n) => n.h)) + 48;
      byKindThenTitle.forEach((n, i) => {
        planned.set(n.id, {
          x: (i % cols) * cellW,
          y: Math.floor(i / cols) * cellH,
        });
      });
    } else if (mode === "rows") {
      // One row per type: 人物一排、表情/参考图一排、镜头一排…
      let y = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let x = 0;
        const rowH = Math.max(...group.map((n) => n.h));
        for (const n of group) {
          planned.set(n.id, { x, y });
          x += n.w + 48;
        }
        y += rowH + 72;
      }
    } else {
      let x = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let y = 0;
        const colW = Math.max(...group.map((n) => n.w));
        for (const n of group) {
          planned.set(n.id, { x, y });
          y += n.h + 44;
        }
        x += colW + 84;
      }
    }
    // Cards glide to their slots (overrides + left/top transition)
    // while the server saves the same positions; the eye can follow
    // each card instead of the whole board teleporting.
    const moved = tidyNodes.filter((n) => {
      const pos = planned.get(n.id);
      return pos && (pos.x !== n.x || pos.y !== n.y);
    });
    const applyTidy = () => {
      setOverrides((prev) => {
        const next = { ...prev };
        for (const n of moved) {
          const pos = planned.get(n.id);
          if (pos) next[n.id] = { x: pos.x, y: pos.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({
        updates: moved.flatMap((n) => {
          const pos = planned.get(n.id);
          return pos ? [{ id: n.id, x: pos.x, y: pos.y }] : [];
        }),
      });
    };
    if (moved.length > 0 && !prefersReducedMotion()) {
      setLayoutAnimating(true);
      window.setTimeout(() => setLayoutAnimating(false), 560);
      // One beat with the transition class on, then move: changing
      // left/top in the same frame as adding the transition would
      // teleport instead of glide.
      window.setTimeout(applyTidy, 40);
    } else {
      applyTidy();
    }
    const el = canvasRef.current;
    if (el) {
      const maxX = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.x ?? n.x) + n.w));
      const maxY = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.y ?? n.y) + n.h));
      const narrow = el.clientWidth < 640;
      const sideInset = narrow ? 76 : 88;
      const topInset = 84;
      const bottomInset = narrow ? 96 : 72;
      const k = clamp(
        Math.min(
          (el.clientWidth - sideInset * 2) / maxX,
          (el.clientHeight - topInset - bottomInset) / maxY,
        ),
        0.12,
        1.2,
      );
      animateViewport({
        k,
        x: el.clientWidth / 2 - (maxX / 2) * k,
        y:
          topInset +
          (el.clientHeight - topInset - bottomInset) / 2 -
          (maxY / 2) * k,
      });
    }
    showNotice(
      (mode === "grid"
        ? "已网格排版：按类型和名称顺序"
        : mode === "rows"
          ? "已按类型横排：人物一排、镜头一排"
          : "已按类型排齐：人物在左，镜头在右") +
        (lockedCount > 0 ? `；${lockedCount} 张锁定卡没动` : ""),
    );
    },
    [nodes, batchUpdateNodes, showNotice, animateViewport],
  );

  // Duplicate-image detection: exact shared blobs first, then a
  // perceptual hash so the same picture uploaded twice is caught too.
  const detectDuplicates = useCallback(async () => {
    const imageNodes = nodes.filter((n) => hasCardImage(n));
    if (imageNodes.length < 2) {
      showNotice("图片卡还不到两张，没有可检测的重复");
      return;
    }
    setDuplicateBusy(true);
    setShowTopMore(false);
    try {
      const parent = new Map<number, number>();
      const find = (id: number): number => {
        const p = parent.get(id) ?? id;
        if (p === id) return id;
        const root = find(p);
        parent.set(id, root);
        return root;
      };
      const union = (a: number, b: number) =>
        parent.set(find(a), find(b));
      for (const n of imageNodes) parent.set(n.id, n.id);
      const byBlob = new Map<string, CanvasNode[]>();
      for (const n of imageNodes) {
        if (!n.imageBlobKey) continue;
        byBlob.set(n.imageBlobKey, [
          ...(byBlob.get(n.imageBlobKey) ?? []),
          n,
        ]);
      }
      for (const group of byBlob.values()) {
        for (let i = 1; i < group.length; i++) {
          const first = group[0];
          const cur = group[i];
          if (first && cur) union(first.id, cur.id);
        }
      }
      const hashes = new Map<number, string>();
      for (let i = 0; i < imageNodes.length; i++) {
        const n = imageNodes[i];
        if (!n) continue;
        showNotice(`正在检测重复图片 ${i + 1}/${imageNodes.length}…`);
        const hash = await imageAverageHash(n.thumbUrl ?? n.imageUrl ?? "");
        if (hash) hashes.set(n.id, hash);
      }
      const hashed = imageNodes.filter((n) => hashes.has(n.id));
      for (let i = 0; i < hashed.length; i++) {
        for (let j = i + 1; j < hashed.length; j++) {
          const a = hashed[i];
          const b = hashed[j];
          if (!a || !b) continue;
          const ha = hashes.get(a.id) ?? "";
          const hb = hashes.get(b.id) ?? "";
          if (hashDistance(ha, hb) <= 4) union(a.id, b.id);
        }
      }
      const groups = new Map<number, CanvasNode[]>();
      for (const n of imageNodes) {
        const root = find(n.id);
        groups.set(root, [...(groups.get(root) ?? []), n]);
      }
      const dupes = [...groups.values()].filter((g) => g.length > 1);
      setDuplicateGroups(dupes);
      showNotice(
        dupes.length > 0
          ? `发现 ${dupes.length} 组重复图片，面板里可清理`
          : "没有发现重复图片",
      );
    } finally {
      setDuplicateBusy(false);
    }
  }, [nodes, showNotice]);

  const logClient = useCallback(
    (action: string, detail: string) => {
      void api
        .logClientActivity({ boardId: activeBoardId, action, detail })
        .catch(() => undefined);
    },
    [activeBoardId],
  );

  // Merge a duplicate group into the keeper card: tags/fields merged,
  // edges from the extras rewired onto the keeper (deduped, no
  // self-loops), then the extra cards go to the trash. Nothing the
  // extras carried is silently lost.
  const mergeDuplicateGroup = useCallback(
    async (group: CanvasNode[], keeperId: number) => {
      const keeper = group.find((n) => n.id === keeperId) ?? group[0];
      if (!keeper || activeBoardId == null || duplicateMerging) return;
      const extras = group.filter((n) => n.id !== keeper.id);
      if (extras.length === 0) return;
      setDuplicateMerging(true);
      try {
        const merged = mergeDuplicateData(keeper.data, extras.map((n) => n.data));
        await api.updateNode({ id: keeper.id, data: merged });
        const extraIds = new Set(extras.map((n) => n.id));
        const existing = new Set(
          edges
            .filter((e) => !extraIds.has(e.fromId) && !extraIds.has(e.toId))
            .map((e) => `${e.fromId}->${e.toId}`),
        );
        for (const e of edges) {
          if (!extraIds.has(e.fromId) && !extraIds.has(e.toId)) continue;
          const fromId = extraIds.has(e.fromId) ? keeper.id : e.fromId;
          const toId = extraIds.has(e.toId) ? keeper.id : e.toId;
          if (fromId !== toId && !existing.has(`${fromId}->${toId}`)) {
            existing.add(`${fromId}->${toId}`);
            await api.createEdge({ boardId: activeBoardId, fromId, toId, label: e.label ?? "" });
          }
          await api.deleteEdge({ id: e.id });
        }
        await api.deleteNodes({ ids: extras.map((n) => n.id) });
        setDuplicateGroups((prev) =>
          prev ? prev.filter((g) => g !== group) : prev,
        );
        invalidateBoard();
        logClient("合并重复图片", `保留「${keeper.title || "未命名"}」，合并 ${extras.length} 张`);
        showNotice(`已合并到「${keeper.title || "未命名"}」：标签、字段和连线都保留，多余 ${extras.length} 张进了回收站`);
      } catch {
        showNotice("合并失败，卡片还在，请再试一次", { kind: "error" });
        invalidateBoard();
      } finally {
        setDuplicateMerging(false);
      }
    },
    [activeBoardId, duplicateMerging, edges, invalidateBoard, logClient, showNotice],
  );

  const focusNode = useCallback(
    (node: CanvasNode) => {
      if (isHidden(node)) {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, hidden: "" },
        });
      }
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const k = clamp(viewport.k, 0.7, 1.1);
      animateViewport({
        k,
        x: rect.width / 2 - (node.x + node.w / 2) * k,
        // On phones the property sheet covers the bottom ~62%, so
        // centre the card (and its top bar) in the visible strip.
        y:
          (window.innerWidth < 640 ? rect.height * 0.2 : rect.height / 2) -
          (node.y + node.h / 2) * k,
      });
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      setHighlightId(node.id);
      window.setTimeout(
        () => setHighlightId((cur) => (cur === node.id ? null : cur)),
        1900,
      );
    },
    [viewport.k, animateViewport, setSelectedId, updateNode],
  );

  // 最近使用: every card the user lands on is remembered (newest
  // first, deduped) for the search palette's empty-query view.
  useEffect(() => {
    if (selectedId == null || activeBoardId == null) return;
    const node = nodeById.get(selectedId);
    if (!node) return;
    setRecentCards((prev) => {
      const next = [
        {
          boardId: activeBoardId,
          nodeId: node.id,
          title: node.title || KIND_META[node.kind].label,
          kind: node.kind,
          ts: Date.now(),
        },
        ...prev.filter(
          (r) => !(r.boardId === activeBoardId && r.nodeId === node.id),
        ),
      ].slice(0, 12);
      try {
        window.localStorage.setItem(
          "canvas-recent-cards",
          JSON.stringify(next),
        );
      } catch {
        /* best-effort */
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, activeBoardId]);

  // Cross-board jump from global search: switch board, then focus
  // the card once its board data has landed.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.boardId !== activeBoardId) return;
    const node = nodeById.get(pending.nodeId);
    if (!node) return;
    pendingFocusRef.current = null;
    const t = window.setTimeout(() => focusNode(node), 80);
    return () => window.clearTimeout(t);
  }, [activeBoardId, nodeById, focusNode]);

  const jumpToCard = useCallback(
    (boardId: number, nodeId: number) => {
      setShowSearch(false);
      if (boardId === activeBoardId) {
        const node = nodeById.get(nodeId);
        if (node) focusNode(node);
        return;
      }
      pendingFocusRef.current = { boardId, nodeId };
      setBoardId(boardId);
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    },
    [activeBoardId, nodeById, focusNode, setSelectedId],
  );

  // Step to the previous / next card-search hit: smooth-focus it
  // (focusNode animates the viewport and highlights the card). On
  // phones the asset panel covers the canvas, so close it first and
  // let the floating capsule carry on the navigation.
  const stepCardSearch = (delta: number) => {
    if (!cardSearchNav || cardSearchNav.boardId !== activeBoardId) return;
    const liveIds = cardSearchNav.hitIds.filter((id) => nodeById.has(id));
    const nextId = nextSearchHitId(liveIds, cardSearchNav.currentId, delta);
    setCardSearchNav({ ...cardSearchNav, hitIds: liveIds, currentId: nextId });
    if (nextId == null) return;
    const node = nodeById.get(nextId);
    if (!node) return;
    if (window.innerWidth < 640) {
      setShowAssets(false);
      window.setTimeout(() => focusNode(node), 230);
    } else {
      focusNode(node);
    }
  };

  // First open of a board with cards: frame them all (instantly —
  // the cards themselves stagger in, 35ms apart, capped so the
  // whole cascade stays inside the 500ms stagger budget).
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending) return;
    if (fittedBoardsRef.current.has(activeBoardId)) return;
    fittedBoardsRef.current.add(activeBoardId);
    if (nodes.length > 0) {
      setStaggerBoardId(activeBoardId);
      const t = window.setTimeout(() => setStaggerBoardId(null), 900);
      const raf = requestAnimationFrame(() => fitAll(false));
      return () => {
        window.clearTimeout(t);
        cancelAnimationFrame(raf);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

  // ---- pointer interaction: pan / drag node / resize / pinch ----
  const dragRef = useRef<{
    type: "pan" | "node" | "resize" | "marquee";
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startViewport: Viewport;
    nodeId?: number;
    startNode?: { x: number; y: number; w: number; h: number };
    /** Every card moving with this drag (multi-select / frame group). */
    dragIds: number[];
    startPositions: Record<number, { x: number; y: number; w: number; h: number }>;
    baseSelection: number[];
    additive: boolean;
    moved: boolean;
    lastClientX: number;
    lastClientY: number;
    lastMoveAt: number;
    velX: number;
    velY: number;
    /** World offset accumulated by edge auto-scroll while dragging. */
    autoDx: number;
    autoDy: number;
    /** Pan started via hand tool / space / middle button: a click
     *  without movement must not deselect (Figma hand behaviour). */
    viaHand?: boolean;
  } | null>(null);
  const longPressRef = useRef<{
    timer: number;
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);
  const edgeScrollRef = useRef<number | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    dist: number;
    mid: { x: number; y: number };
    startViewport: Viewport;
  } | null>(null);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const sx = clientX - (rect?.left ?? 0);
      const sy = clientY - (rect?.top ?? 0);
      return {
        x: (sx - viewport.x) / viewport.k,
        y: (sy - viewport.y) / viewport.k,
        sx,
        sy,
      };
    },
    [viewport],
  );

  // Instant zoom for wheel/pinch (direct manipulation, no easing —
  // the hand is the easing). Cancels any glide in flight.
  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      cancelViewportAnim();
      setViewport((v) => {
        const k = clamp(v.k * factor, 0.12, 2.5);
        const wx = (sx - v.x) / v.k;
        const wy = (sy - v.y) / v.k;
        return { k, x: sx - wx * k, y: sy - wy * k };
      });
    },
    [cancelViewportAnim],
  );

  // Button zoom glides 280ms so the scale change reads as one move.
  const zoomStep = useCallback(
    (factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const sx = el.clientWidth / 2;
      const sy = el.clientHeight / 2;
      const v = viewportRef.current;
      const k = clamp(v.k * factor, 0.12, 2.5);
      const wx = (sx - v.x) / v.k;
      const wy = (sy - v.y) / v.k;
      animateViewport({ k, x: sx - wx * k, y: sy - wy * k }, 300);
    },
    [animateViewport],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const startPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    setPanning(true);
    dragRef.current = {
      type: "pan",
      viaHand:
        handToolRef.current || spaceDownRef.current || e.button === 1,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  }, []);

  // Long-press (touch) opens the same menu as right-click, on cards
  // and on blank canvas. Movement or a second finger cancels it.
  const startLongPress = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode | null,
  ) => {
    if (e.pointerType !== "touch" || readOnly) return;
    cancelLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const timer = window.setTimeout(() => {
      const lp = longPressRef.current;
      if (!lp) return;
      lp.fired = true;
      dragRef.current = null;
      setPanning(false);
      setDraggingId(null);
      setMarquee(null);
      try {
        navigator.vibrate?.(12);
      } catch {
        /* ignore */
      }
      const w = screenToWorld(startX, startY);
      if (node) {
        if (!selectedIds.includes(node.id)) setSelectedId(node.id);
        else setSelectedIdState(node.id);
        setSelectedEdgeId(null);
      }
      setContextMenu({
        x: startX,
        y: startY,
        worldX: w.x,
        worldY: w.y,
        nodeId: node?.id ?? null,
        edgeId: null,
        createOnly: false,
      });
    }, 550);
    longPressRef.current = { timer, x: startX, y: startY, fired: false };
  };

  const applyNodeDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag || drag.type !== "node") return;
      const k = drag.startViewport.k;
      const snapped = snapDelta(
        drag,
        (clientX - drag.startClientX) / k + drag.autoDx,
        (clientY - drag.startClientY) / k + drag.autoDy,
      );
      setSnapGuides({
        x: snapped.guideX, y: snapped.guideY,
        labelX: snapped.labelX, labelY: snapped.labelY,
        atX: snapped.atX, atY: snapped.atY, measures: snapped.measures,
      });
      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of drag.dragIds) {
          const start = drag.startPositions[id];
          if (!start) continue;
          next[id] = {
            x: Math.round(start.x + snapped.dx),
            y: Math.round(start.y + snapped.dy),
            w: start.w,
            h: start.h,
          };
        }
        return next;
      });
    },
    // snapDelta reads current nodes; recreated each render is fine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes],
  );

  // Dragging a card against the screen edge auto-scrolls the canvas,
  // so cards can be carried further than one screen on a phone.
  // requestAnimationFrame + eased target speed + velocity smoothing:
  // entering the edge zone starts gentle, pushing deeper goes faster,
  // leaving the zone glides to a stop instead of lurching.
  const edgeVelRef = useRef({ vx: 0, vy: 0, last: 0 });
  const stopEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) {
      window.cancelAnimationFrame(edgeScrollRef.current);
      edgeScrollRef.current = null;
    }
    edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
  }, []);
  const ensureEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) return;
    edgeVelRef.current = { vx: 0, vy: 0, last: performance.now() };
    const tick = (now: number) => {
      const drag = dragRef.current;
      const el = canvasRef.current;
      if (!drag || drag.type !== "node" || !el) {
        edgeScrollRef.current = null;
        edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
        return;
      }
      const dt = Math.min(50, Math.max(1, now - edgeVelRef.current.last));
      edgeVelRef.current.last = now;
      const rect = el.getBoundingClientRect();
      const marginX = 56;
      const marginTop = 88;
      const marginBottom = 112;
      const cx = drag.lastClientX;
      const cy = drag.lastClientY;
      let targetX = 0;
      let targetY = 0;
      if (cx < rect.left + marginX)
        targetX = -edgeScrollSpeed(rect.left + marginX - cx, marginX, 18);
      else if (cx > rect.right - marginX)
        targetX = edgeScrollSpeed(cx - (rect.right - marginX), marginX, 18);
      if (cy < rect.top + marginTop)
        targetY = -edgeScrollSpeed(rect.top + marginTop - cy, marginTop, 18);
      else if (cy > rect.bottom - marginBottom)
        targetY = edgeScrollSpeed(cy - (rect.bottom - marginBottom), marginBottom, 18);
      const vel = edgeVelRef.current;
      vel.vx = smoothVelocity(vel.vx, targetX, dt);
      vel.vy = smoothVelocity(vel.vy, targetY, dt);
      // Speeds are px per 60fps frame; scale by real frame time.
      const stepX = (vel.vx * dt) / 16.7;
      const stepY = (vel.vy * dt) / 16.7;
      if (Math.abs(stepX) > 0.01 || Math.abs(stepY) > 0.01) {
        const k = drag.startViewport.k;
        drag.autoDx += stepX / k;
        drag.autoDy += stepY / k;
        drag.moved = true;
        setViewport((v) => ({ ...v, x: v.x - stepX, y: v.y - stepY }));
        applyNodeDrag(cx, cy);
      }
      edgeScrollRef.current = window.requestAnimationFrame(tick);
    };
    edgeScrollRef.current = window.requestAnimationFrame(tick);
  }, [applyNodeDrag]);
  useEffect(() => stopEdgeScroll, [stopEdgeScroll]);

  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button === 2) return; // context menu
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    setContextMenu(null);
    closeMenus();
    cancelViewportAnim();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      cancelLongPress();
      stopEdgeScroll();
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        pinchRef.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          startViewport: viewport,
        };
      }
      dragRef.current = null;
      setPanning(false);
      setMarquee(null);
      return;
    }
    // Figma-style: mouse drag on blank = marquee select; hand tool /
    // space / middle button / touch drag = pan. Shift adds to selection.
    const wantPan =
      readOnly ||
      handToolRef.current ||
      spaceDownRef.current ||
      e.button === 1 ||
      e.pointerType === "touch" ||
      e.pointerType === "pen";
    if (wantPan) {
      startPan(e);
      startLongPress(e, null);
      return;
    }
    const w = screenToWorld(e.clientX, e.clientY);
    dragRef.current = {
      type: "marquee",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: e.shiftKey ? selectedIds : [],
      additive: e.shiftKey,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y });
  };

  const onNodePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    if (e.pointerType === "mouse" && e.button === 2) return;
    e.stopPropagation();
    setContextMenu(null);
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    if (readOnly) {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      startLongPress(e, node);
      return;
    }
    if (connectFromId != null && connectFromId !== node.id) {
      if (activeBoardId != null) {
        createEdge.mutate({
          boardId: activeBoardId,
          fromId: connectFromId,
          toId: node.id,
        });
      }
      setConnectFromId(null);
      setSelectedId(node.id);
      return;
    }
    // Shift/Cmd-click toggles membership in the multi-selection.
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (selectedIds.includes(node.id)) {
        setSelection(selectedIds.filter((id) => id !== node.id));
        return;
      }
      setSelection([...selectedIds, node.id], node.id);
    } else if (!selectedIds.includes(node.id)) {
      setSelectedId(node.id);
    } else {
      setSelectedIdState(node.id);
    }
    setSelectedEdgeId(null);
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，点顶栏锁图标解锁");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already released */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Drag set: the whole multi-selection, plus frame members (locked layers stay).
    const baseIds =
      selectedIds.includes(node.id) || e.shiftKey || e.metaKey || e.ctrlKey
        ? [...new Set([...selectedIds, node.id])]
        : [node.id];
    const dragIdSet = new Set(baseIds);
    for (const id of baseIds) {
      const n = nodeById.get(id);
      if (n?.kind === "frame") {
        for (const m of frameMembers(n, nodes)) dragIdSet.add(m.id);
      }
    }
    const dragIds = [...dragIdSet].filter((id) => {
      const n = nodeById.get(id);
      return n != null && !isLayerLocked(n);
    });
    const startPositions: Record<
      number,
      { x: number; y: number; w: number; h: number }
    > = {};
    for (const id of dragIds) {
      const n = nodeById.get(id);
      if (n) startPositions[id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
    dragRef.current = {
      type: "node",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds,
      startPositions,
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    startLongPress(e, node);
    // No auto bring-to-front: layer order is explicit (top bar /
    // layer list), like Figma — clicking must not reshuffle z.
  };

  const onResizePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    e.stopPropagation();
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，先解锁再调整大小");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragRef.current = {
      type: "resize",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds: [node.id],
      startPositions: {
        [node.id]: { x: node.x, y: node.y, w: node.w, h: node.h },
      },
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

  /** Alignment + spacing snapping: adjust a drag delta so moving
   *  edges/centres line up with other cards, or the gap to a neighbour
   *  lands on a common spacing (8/16/24/32/40/48/64). Returns guide
   *  lines with labels plus live gap measurements to nearest
   *  neighbours, Figma-style. */
  const snapDelta = (
    drag: NonNullable<typeof dragRef.current>,
    rawDx: number,
    rawDy: number,
  ): {
    dx: number; dy: number;
    guideX: number | null; guideY: number | null;
    labelX: string | null; labelY: string | null;
    atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  } => {
    const positions = Object.values(drag.startPositions);
    const empty: {
      dx: number; dy: number; guideX: number | null; guideY: number | null;
      labelX: string | null; labelY: string | null; atX: number; atY: number;
      measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
    } = {
      dx: rawDx, dy: rawDy, guideX: null, guideY: null,
      labelX: null, labelY: null, atX: 0, atY: 0, measures: [],
    };
    if (positions.length === 0) return empty;
    const minX = Math.min(...positions.map((p) => p.x)) + rawDx;
    const maxX = Math.max(...positions.map((p) => p.x + p.w)) + rawDx;
    const minY = Math.min(...positions.map((p) => p.y)) + rawDy;
    const maxY = Math.max(...positions.map((p) => p.y + p.h)) + rawDy;
    const anchorsX = [minX, (minX + maxX) / 2, maxX];
    const anchorsY = [minY, (minY + maxY) / 2, maxY];
    const threshold = 8 / drag.startViewport.k;
    const dragSet = new Set(drag.dragIds);
    const best: {
      x: { adjust: number; guide: number; label: string } | null;
      y: { adjust: number; guide: number; label: string } | null;
    } = { x: null, y: null };
    const considerX = (adjust: number, guide: number, label: string) => {
      if (Math.abs(adjust) <= threshold && (!best.x || Math.abs(adjust) < Math.abs(best.x.adjust))) {
        best.x = { adjust, guide, label };
      }
    };
    const considerY = (adjust: number, guide: number, label: string) => {
      if (Math.abs(adjust) <= threshold && (!best.y || Math.abs(adjust) < Math.abs(best.y.adjust))) {
        best.y = { adjust, guide, label };
      }
    };
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
        for (const anchor of anchorsX) considerX(cand - anchor, cand, "对齐");
      }
      for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
        for (const anchor of anchorsY) considerY(cand - anchor, cand, "对齐");
      }
      // Spacing snap: neighbour on the same row/column band.
      const rowOverlap = o.y < maxY && o.y + o.h > minY;
      const colOverlap = o.x < maxX && o.x + o.w > minX;
      if (rowOverlap) {
        for (const gap of SNAP_GAPS) {
          considerX(o.x + o.w + gap - minX, o.x + o.w, `间距 ${gap}`);
          considerX(o.x - gap - maxX, o.x, `间距 ${gap}`);
        }
      }
      if (colOverlap) {
        for (const gap of SNAP_GAPS) {
          considerY(o.y + o.h + gap - minY, o.y + o.h, `间距 ${gap}`);
          considerY(o.y - gap - maxY, o.y, `间距 ${gap}`);
        }
      }
    }
    const dx = rawDx + (best.x?.adjust ?? 0);
    const dy = rawDy + (best.y?.adjust ?? 0);
    const bx1 = minX + (best.x?.adjust ?? 0);
    const bx2 = maxX + (best.x?.adjust ?? 0);
    const by1 = minY + (best.y?.adjust ?? 0);
    const by2 = maxY + (best.y?.adjust ?? 0);
    // Live gap measurements to the nearest neighbour on each side.
    const measures: typeof empty.measures = [];
    const near: {
      left: { gap: number; edge: number; midY: number } | null;
      right: { gap: number; edge: number; midY: number } | null;
      top: { gap: number; edge: number; midX: number } | null;
      bottom: { gap: number; edge: number; midX: number } | null;
    } = { left: null, right: null, top: null, bottom: null };
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      const rowOverlap = o.y < by2 && o.y + o.h > by1;
      const colOverlap = o.x < bx2 && o.x + o.w > bx1;
      if (rowOverlap) {
        const midY = (Math.max(o.y, by1) + Math.min(o.y + o.h, by2)) / 2;
        const gapL = bx1 - (o.x + o.w);
        if (gapL >= 0 && gapL < 480 && (!near.left || gapL < near.left.gap)) near.left = { gap: gapL, edge: o.x + o.w, midY };
        const gapR = o.x - bx2;
        if (gapR >= 0 && gapR < 480 && (!near.right || gapR < near.right.gap)) near.right = { gap: gapR, edge: o.x, midY };
      }
      if (colOverlap) {
        const midX = (Math.max(o.x, bx1) + Math.min(o.x + o.w, bx2)) / 2;
        const gapT = by1 - (o.y + o.h);
        if (gapT >= 0 && gapT < 480 && (!near.top || gapT < near.top.gap)) near.top = { gap: gapT, edge: o.y + o.h, midX };
        const gapB = o.y - by2;
        if (gapB >= 0 && gapB < 480 && (!near.bottom || gapB < near.bottom.gap)) near.bottom = { gap: gapB, edge: o.y, midX };
      }
    }
    const { left, right, top, bottom } = near;
    if (left && left.gap > 0.5) measures.push({ x1: left.edge, y1: left.midY, x2: bx1, y2: left.midY, label: `${Math.round(left.gap)}`, vertical: false });
    if (right && right.gap > 0.5) measures.push({ x1: bx2, y1: right.midY, x2: right.edge, y2: right.midY, label: `${Math.round(right.gap)}`, vertical: false });
    if (top && top.gap > 0.5) measures.push({ x1: top.midX, y1: top.edge, x2: top.midX, y2: by1, label: `${Math.round(top.gap)}`, vertical: true });
    if (bottom && bottom.gap > 0.5) measures.push({ x1: bottom.midX, y1: by2, x2: bottom.midX, y2: bottom.edge, label: `${Math.round(bottom.gap)}`, vertical: true });
    return {
      dx, dy,
      guideX: best.x?.guide ?? null,
      guideY: best.y?.guide ?? null,
      labelX: best.x?.label ?? null,
      labelY: best.y?.label ?? null,
      atX: (bx1 + bx2) / 2,
      atY: (by1 + by2) / 2,
      measures,
    };
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (connectFromId != null) {
      const rect = canvasRef.current?.getBoundingClientRect();
      setPointerWorld({
        x: (e.clientX - (rect?.left ?? 0) - viewport.x) / viewport.k,
        y: (e.clientY - (rect?.top ?? 0) - viewport.y) / viewport.k,
      });
    }
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const rect = canvasRef.current?.getBoundingClientRect();
        const midX = (a.x + b.x) / 2 - (rect?.left ?? 0);
        const midY = (a.y + b.y) / 2 - (rect?.top ?? 0);
        const start = pinchRef.current.startViewport;
        const startMidX = pinchRef.current.mid.x - (rect?.left ?? 0);
        const startMidY = pinchRef.current.mid.y - (rect?.top ?? 0);
        const k = clamp(
          start.k * (dist / Math.max(1, pinchRef.current.dist)),
          0.12,
          2.5,
        );
        const wx = (startMidX - start.x) / start.k;
        const wy = (startMidY - start.y) / start.k;
        setViewport({ k, x: midX - wx * k, y: midY - wy * k });
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (
      longPressRef.current &&
      Math.hypot(
        e.clientX - longPressRef.current.x,
        e.clientY - longPressRef.current.y,
      ) > 12
    ) {
      cancelLongPress();
    }
    const now = performance.now();
    const dt = now - drag.lastMoveAt;
    if (dt > 0) {
      const vx = (e.clientX - drag.lastClientX) / dt;
      const vy = (e.clientY - drag.lastClientY) / dt;
      drag.velX = drag.velX * 0.7 + vx * 0.3;
      drag.velY = drag.velY * 0.7 + vy * 0.3;
      drag.lastClientX = e.clientX;
      drag.lastClientY = e.clientY;
      drag.lastMoveAt = now;
    }
    if (drag.type === "pan") {
      setViewport({
        ...drag.startViewport,
        x: drag.startViewport.x + dx,
        y: drag.startViewport.y + dy,
      });
    } else if (drag.type === "marquee") {
      const rect = canvasRef.current?.getBoundingClientRect();
      const startWorld = {
        x: (drag.startClientX - (rect?.left ?? 0) - drag.startViewport.x) /
          drag.startViewport.k,
        y: (drag.startClientY - (rect?.top ?? 0) - drag.startViewport.y) /
          drag.startViewport.k,
      };
      const cur = screenToWorld(e.clientX, e.clientY);
      const box = { x1: startWorld.x, y1: startWorld.y, x2: cur.x, y2: cur.y };
      setMarquee(box);
      const minX = Math.min(box.x1, box.x2);
      const maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2);
      const maxY = Math.max(box.y1, box.y2);
      const hit = nodes
        .filter(
          (n) =>
            n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + n.h > minY,
        )
        .map((n) => n.id);
      setSelection([...drag.baseSelection, ...hit]);
    } else if (drag.type === "node") {
      applyNodeDrag(e.clientX, e.clientY);
      ensureEdgeScroll();
    } else if (drag.type === "resize" && drag.nodeId != null && drag.startNode) {
      const k = drag.startViewport.k;
      const node = nodeById.get(drag.nodeId);
      const maxW = node?.kind === "frame" ? 3000 : 900;
      const maxH = node?.kind === "frame" ? 3000 : 1100;
      const minW = node?.kind === "text" || node?.kind === "shape" ? 48 : 170;
      const minH = node?.kind === "text" || node?.kind === "shape" ? 32 : 130;
      let w = clamp(drag.startNode.w + dx / k, minW, maxW);
      let h =
        node?.kind === "text"
          ? measureTextHeight(
              node.data.text ?? "",
              w,
              textStyleOf(node.data),
            )
          : clamp(drag.startNode.h + dy / k, minH, maxH);
      // Snap the right/bottom edges to neighbouring cards.
      const threshold = 8 / k;
      let guideX: number | null = null;
      let guideY: number | null = null;
      for (const o of nodes) {
        if (o.id === drag.nodeId) continue;
        for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
          if (Math.abs(drag.startNode.x + w - cand) <= threshold) {
            w = cand - drag.startNode.x;
            guideX = cand;
          }
        }
        for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
          if (Math.abs(drag.startNode.y + h - cand) <= threshold) {
            h = cand - drag.startNode.y;
            guideY = cand;
          }
        }
      }
      setSnapGuides({
        x: guideX, y: guideY,
        labelX: guideX != null ? "对齐" : null,
        labelY: guideY != null ? "对齐" : null,
        atX: drag.startNode.x + w, atY: drag.startNode.y + h, measures: [],
      });
      setOverrides((prev) => ({
        ...prev,
        [drag.nodeId as number]: {
          x: drag.startNode!.x,
          y: drag.startNode!.y,
          w: Math.round(clamp(w, minW, maxW)),
          h: Math.round(clamp(h, minH, maxH)),
        },
      }));
    }
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    stopEdgeScroll();
    if (longPressRef.current?.fired) {
      setPanning(false);
      cancelLongPress();
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) setDraggingId(null);
      return;
    }
    cancelLongPress();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) setDraggingId(null);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setPanning(false);
    setSnapGuides({ x: null, y: null, labelX: null, labelY: null, atX: 0, atY: 0, measures: [] });
    if (drag.type === "marquee") {
      setMarquee(null);
      if (!drag.moved && !drag.additive) {
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
      }
      return;
    }
    if (drag.type === "pan" && !drag.moved && !drag.viaHand) {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    }
    if (
      drag.type === "pan" &&
      drag.moved &&
      !prefersReducedMotion() &&
      performance.now() - drag.lastMoveAt < 90
    ) {
      let vx = clamp(drag.velX, -2.2, 2.2);
      let vy = clamp(drag.velY, -2.2, 2.2);
      if (Math.hypot(vx, vy) > 0.25) {
        let last = performance.now();
        const step = () => {
          const now = performance.now();
          const dt = Math.min(50, now - last);
          last = now;
          const decay = Math.exp(-dt / 190);
          vx *= decay;
          vy *= decay;
          setViewport((v) => ({ ...v, x: v.x + vx * dt, y: v.y + vy * dt }));
          if (Math.hypot(vx, vy) <= 0.02) cancelViewportAnim();
        };
        viewportAnimRef.current = window.setInterval(step, 16);
      }
    }
    if ((drag.type === "node" || drag.type === "resize") && drag.moved) {
      const updates = drag.dragIds.flatMap((id) => {
        const o = overrides[id];
        return o ? [{ id, x: o.x, y: o.y, w: o.w, h: o.h }] : [];
      });
      if (updates.length === 1 && updates[0]) {
        updateNode.mutate(updates[0]);
      } else if (updates.length > 1) {
        batchUpdateNodes.mutate({ updates });
      }
    }
  };

  const pickImageFor = useCallback(
    (nodeId: number | null) => {
      uploadTargetRef.current = nodeId;
      fileInputRef.current?.click();
    },
    [],
  );

  const onFileChosen = async (
    file: File,
    opts?: { spot?: { x: number; y: number }; quiet?: boolean },
  ): Promise<boolean> => {
    if (!file.type.startsWith("image/") && classifyImportFile(file.name, file.type) !== "image") {
      if (!opts?.quiet) showNotice("请选择图片文件");
      return false;
    }
    try {
      const processed = await processImageFile(file);
      const { dataBase64, mimeType } = processed;
      if (processed.note && !opts?.quiet) showNotice(`${processed.note}正在上传…`);
      let target = uploadTargetRef.current;
      if (target == null) {
        if (activeBoardId == null) return false;
        const meta = KIND_META.image;
        const centre = opts?.spot ?? uploadSpotRef.current;
        const spot = centre
          ? { x: centre.x - meta.w / 2, y: centre.y - meta.h / 2 }
          : findFreeSpot(meta.w, meta.h, centerWorld());
        uploadSpotRef.current = null;
        if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "参考图",
          x: Math.round(spot.x),
          y: Math.round(spot.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: {},
        });
        target = node.id;
        setSelectedId(node.id);
        markFreshNode(node.id);
        invalidateBoard();
      }
      uploadImage.mutate({
        nodeId: target,
        dataBase64,
        mimeType,
        thumbBase64: processed.thumbBase64,
        thumbMimeType: processed.thumbMimeType,
      });
      return true;
    } catch {
      if (!opts?.quiet) showNotice("读取图片失败，请换一张试试");
      return false;
    } finally {
      uploadTargetRef.current = null;
    }
  };

  const linkedCharactersOf = useCallback(
    (shotId: number): CanvasNode[] => {
      const ids = new Set<number>();
      for (const e of edges) {
        if (e.fromId === shotId) ids.add(e.toId);
        if (e.toId === shotId) ids.add(e.fromId);
      }
      return [...ids]
        .map((id) => nodeById.get(id))
        .filter(
          (n): n is CanvasNode =>
            n != null && (n.kind === "character" || n.kind === "subject"),
        );
    },
    [edges, nodeById],
  );

  const linkedAudioOf = useCallback(
    (shotId: number): CanvasNode[] => linkedOfKind(nodes, edges, shotId, ["audio"]),
    [nodes, edges],
  );

  const linkedPromptsOf = useCallback(
    (shotId: number): CanvasNode[] => {
      const ids = new Set<number>();
      for (const e of edges) {
        if (e.fromId === shotId) ids.add(e.toId);
        if (e.toId === shotId) ids.add(e.fromId);
      }
      return [...ids]
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null && n.kind === "prompt");
    },
    [edges, nodeById],
  );

  const copyNodePack = useCallback(
    async (node: CanvasNode) => {
      let text = "";
      if (node.kind === "character" || node.kind === "subject")
        text = characterPack(node.title, node.data);
      else if (node.kind === "audio")
        text = [audioLabel(node), stripLeadingTitle(node.data.note, node.title).trim(), node.data.transcript].filter(Boolean).join("\n");
      else if (node.kind === "shape") text = node.data.label || node.title;
      else if (node.kind === "shot")
        text = shotVideoPrompt(
          node,
          linkedCharactersOf(node.id),
          linkedPromptsOf(node.id),
          frameTitlesOf(node, nodes),
        );
      else if (node.kind === "frame") {
        const members = frameMembers(node, nodes);
        text = [
          `分组：${node.title || "未命名"}（${members.length} 张卡）`,
          ...members.map(
            (m) => `- ${KIND_META[m.kind].label}：${m.title || "未命名"}`,
          ),
        ].join("\n");
      }
      else if (node.kind === "prompt")
        text = [stripLeadingTitle(node.data.prompt, node.title).trim(), node.data.negative && `负面：${node.data.negative}`, node.data.params]
          .filter(Boolean)
          .join("\n");
      else if (node.kind === "ipadapter" || node.kind === "instantid")
        text = adapterPack(node);
      else text = summaryLines(node).join("\n") || node.title;
      if (!text.trim()) {
        showNotice("这张卡还是空的，先填点内容");
        return;
      }
      showNotice((await copyText(text)) ? "已复制，去粘贴到生成工具吧" : "复制失败，请手动选中文字复制");
    },
    [linkedCharactersOf, linkedPromptsOf, nodes, showNotice],
  );

  const exportMarkdown = useCallback(
    async (scope?: ExportScope) => {
      if (!activeBoard) return;
      const useNodes = scope?.nodes ?? nodes;
      const useEdges = scope?.edges ?? edges;
      if (useNodes.length === 0) {
        showNotice("画布还是空的，先建一张卡再导出");
        return;
      }
      const baseName = scope
        ? `${activeBoard.name}-${scope.label}`
        : activeBoard.name;
      const filename = exportFileName(baseName, "人物资产包", "md");
      const result = await saveTextFile(
        buildMarkdownPack(baseName, useNodes, linkedCharactersOf, undefined, useEdges),
        filename,
        "text/markdown;charset=utf-8",
      );
      showNotice(saveNoticeText(result));
    },
    [activeBoard, nodes, edges, linkedCharactersOf, showNotice],
  );

  const exportWorkflow = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    const workflow = buildComfyWorkflow(baseName, useNodes, useEdges);
    const filename = exportFileName(baseName, "ComfyUI工作流", "json");
    const result = await saveTextFile(
      JSON.stringify(workflow, null, 2),
      filename,
      "application/json;charset=utf-8",
    );
    const adapterCount = useNodes.filter(
      (n) => n.kind === "ipadapter" || n.kind === "instantid",
    ).length;
    showNotice(
      saveNoticeText(
        result,
        adapterCount > 0
          ? "拖进 ComfyUI 导入，记得改底模和参考图"
          : "基础文生图管线；加 IP-Adapter / InstantID 节点后会串进管线",
      ),
    );
  }, [activeBoard, nodes, edges, showNotice]);

  const exportCsv = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "资产清单", "csv");
    const result = await saveTextFile(
      buildCsv(useNodes, linkedCharactersOf),
      filename,
      "text/csv;charset=utf-8",
    );
    showNotice(saveNoticeText(result, `共 ${useNodes.length} 张卡`));
  }, [activeBoard, nodes, linkedCharactersOf, showNotice]);

  const exportStoryboard = useCallback(async () => {
    if (!activeBoard) return;
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出分镜表");
      return;
    }
    const filename = exportFileName(activeBoard.name, "分镜表", "csv");
    const result = await saveTextFile(
      buildStoryboardCsv(nodes, linkedCharactersOf, linkedPromptsOf, edges),
      filename,
      "text/csv;charset=utf-8",
    );
    const totalSec = shots.reduce(
      (sum, s) => sum + parseDurationSeconds(s.data.duration),
      0,
    );
    showNotice(
      saveNoticeText(
        result,
        `${shots.length} 镜${totalSec > 0 ? `，总时长约 ${totalSec} 秒` : ""}`,
      ),
    );
  }, [activeBoard, nodes, linkedCharactersOf, linkedPromptsOf, showNotice]);

  const exportShotPack = useCallback(async () => {
    if (!activeBoard) return;
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出逐镜提示词包");
      return;
    }
    const filename = exportFileName(activeBoard.name, "逐镜提示词包", "txt");
    const result = await saveTextFile(
      buildShotPromptPack(
        activeBoard.name,
        nodes,
        linkedCharactersOf,
        linkedPromptsOf,
        edges,
      ),
      filename,
      "text/plain;charset=utf-8",
    );
    showNotice(saveNoticeText(result, "按镜号逐段粘贴到视频工具"));
  }, [activeBoard, nodes, linkedCharactersOf, linkedPromptsOf, showNotice]);

  const exportSubtitles = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    const ranges = shotTimeRanges(shots.map((x) => x.durationSec));
    const cues = shots.flatMap((x, i) => {
      const text = (x.data.dialogue ?? "").trim();
      if (!text) return [];
      const r = ranges[i]!;
      const linkedVoice = x.audios.find((a) => (a.data.speaker ?? "").trim());
      return [{ start: r.start, end: r.end, text, speaker: linkedVoice?.data.speaker?.trim() }];
    });
    if (cues.length === 0) {
      showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
      return;
    }
    const filename = exportFileName(activeBoard.name, "字幕", "srt");
    const result = await saveTextFile(buildSrt(cues), filename, "text/plain;charset=utf-8");
    showNotice(saveNoticeText(result, `${cues.length} 条字幕，按镜头时长对齐`));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportEditList = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出剪辑清单");
      return;
    }
    const filename = exportFileName(activeBoard.name, "剪辑清单", "txt");
    const result = await saveTextFile(
      buildEditList(activeBoard.name, shots),
      filename,
      "text/plain;charset=utf-8",
    );
    showNotice(saveNoticeText(result, "视频/字幕/音频三轨，按时间码在剪映里对齐"));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportQcReport = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出质检报告");
      return;
    }
    const filename = exportFileName(activeBoard.name, "质检报告", "md");
    const result = await saveTextFile(
      buildQcReport(activeBoard.name, shots),
      filename,
      "text/markdown;charset=utf-8",
    );
    const missing = shots.reduce((sum, x) => sum + qcSummary(x.checks).missing, 0);
    showNotice(
      saveNoticeText(result, missing > 0 ? `还有 ${missing} 项缺失要补` : "核心检查都齐了"),
    );
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportProjectJson = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "项目数据", "json");
    const result = await saveTextFile(
      JSON.stringify(buildProjectData(baseName, useNodes, useEdges), null, 2),
      filename,
      "application/json;charset=utf-8",
    );
    showNotice(
      saveNoticeText(result, "在导出菜单里选「导入项目 JSON」可恢复"),
    );
  }, [activeBoard, nodes, edges, showNotice]);

  /* UI 设计代码导出（顶层导出菜单）：选中即范围——选中 UI
     画板导出该画板（多选只导选中的画板），选中图片卡导出这张图的
     PNG / HTML 图片页，选中其它卡不偷换成别的画板；没选中才导出
     全部画板。单画板单文件，多画板打包 ZIP、每画板一个文件夹。
     代码可编辑：语义化标签、CSS 变量令牌、组件注释（见 lib/ui-design）。 */
  const uiFrameNodes = useMemo(() => nodes.filter((n) => n.kind === "ui"), [nodes]);
  const exportSelection = useMemo(
    () =>
      selectedIds
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null),
    [selectedIds, nodeById],
  );
  const codeTarget = useMemo(
    () => resolveCodeExportTarget(exportSelection, uiFrameNodes),
    [exportSelection, uiFrameNodes],
  );
  const selectedUiFrame =
    codeTarget.mode === "selected-ui" && codeTarget.frames.length === 1
      ? (codeTarget.frames[0] ?? null)
      : null;
  const exportSelectedImageHtml = useCallback(
    async (node: CanvasNode) => {
      if (!activeBoard || exportBusy || !node.imageUrl) return;
      const base = sanitizeFileBase(node.title || "视觉稿", "视觉稿");
      const filename = `${base}.html`;
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("uicode");
      try {
        const res = await fetch(node.imageUrl);
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const mime = blob.type.startsWith("image/") ? blob.type : "image/png";
        const html = buildImagePageHtml({
          title: node.title || "视觉稿",
          boardName: activeBoard.name,
          imageDataUrl: `data:${mime};base64,${await blobToBase64(blob)}`,
        });
        const result = await saveTextFile(
          html,
          filename,
          "text/html;charset=utf-8",
          target,
        );
        showNotice(
          saveNoticeText(result, `已导出选中卡「${node.title || "视觉稿"}」的图片页，图片内嵌、离线可看`),
        );
      } catch {
        showNotice("导出选中卡图片页失败，请再试一次");
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, showNotice],
  );
  const exportUiCode = useCallback(
    async (kind: "html" | "react" | "tokens" | "design" | "package") => {
      if (!activeBoard || exportBusy) return;
      if (codeTarget.mode === "selected-lottie") {
        showNotice(
          `已选中「${codeTarget.node.title || "Lottie 动画"}」（Lottie 卡），用菜单里的「选中卡 Lottie JSON / HTML 播放页」导出；取消选中可导出全部画板代码`,
        );
        return;
      }
      if (codeTarget.mode === "selected-image") {
        if (kind === "html") {
          await exportSelectedImageHtml(codeTarget.node);
        } else {
          showNotice(
            `已选中「${codeTarget.node.title || "视觉稿"}」（图片卡），只能导出这张图的 PNG / HTML 图片页；取消选中可导出全部画板代码`,
          );
        }
        return;
      }
      if (codeTarget.mode === "blocked") {
        showNotice(codeTarget.reason);
        return;
      }
      const targets = codeTarget.frames;
      if (targets.length === 0) {
        showNotice("还没有 UI 画板，先在左侧更多工具里建一张 UI 设计卡");
        return;
      }
      const frames = targets.map((node) => {
        const design = parseDesign(node.data.uiDesign);
        return { node, design: { ...design, name: node.title || design.name } };
      });
      const single = frames.length === 1 ? frames[0] : undefined;
      const enc = new TextEncoder();
      try {
        if (single && kind !== "package") {
          const base = sanitizeFileBase(single.design.name, "UI设计");
          const file =
            kind === "html"
              ? { name: `${base}.html`, content: exportUiHtml(single.design), mime: "text/html;charset=utf-8", hint: "双击浏览器预览，改 :root 变量换主题" }
              : kind === "react"
                ? { name: `${base}.tsx`, content: exportUiReact(single.design), mime: "text/plain;charset=utf-8", hint: "引入同菜单导出的 tokens.css 后接入项目" }
                : kind === "tokens"
                  ? { name: `${base}-tokens.css`, content: exportUiTokens(single.design), mime: "text/css;charset=utf-8", hint: ":root 变量，并入全局样式" }
                  : { name: `${base}-design.json`, content: toSkillDesignJson(single.design), mime: "application/json;charset=utf-8", hint: "ui-designer 格式，可被 Agent 读写" };
          const result = await saveTextFile(file.content, file.name, file.mime);
          showNotice(saveNoticeText(result, file.hint));
          return;
        }
        // 多画板（或代码包）：ZIP，每画板一个文件夹。
        const usedFolders = new Set<string>();
        const entries: ZipEntry[] = [];
        for (const { design } of frames) {
          let folder = sanitizeFileBase(design.name, "UI设计");
          let suffix = 2;
          while (usedFolders.has(folder)) folder = `${sanitizeFileBase(design.name, "UI设计")}-${suffix++}`;
          usedFolders.add(folder);
          const files =
            kind === "package"
              ? codeExportFiles(design, folder)
              : kind === "html"
                ? [{ name: "index.html", content: exportUiHtml(design) }]
                : kind === "react"
                  ? [
                      { name: `${folder}.tsx`, content: exportUiReact(design) },
                      { name: "tokens.css", content: exportUiTokens(design) },
                    ]
                  : kind === "tokens"
                    ? [{ name: "tokens.css", content: exportUiTokens(design) }]
                    : [{ name: "design.json", content: toSkillDesignJson(design) }];
          for (const f of files) entries.push({ name: `${folder}/${f.name}`, data: enc.encode(f.content) });
        }
        const label = kind === "package" ? "UI代码包" : kind === "html" ? "UI代码-HTML" : kind === "react" ? "UI代码-React" : kind === "tokens" ? "UI设计令牌" : "UI设计源";
        // Filename carries the frame name(s) so a wrong-card export
        // is visible before the file is even opened.
        const filename = single
          ? `${sanitizeFileBase(single.design.name, "UI设计")}-${label}-${exportStamp()}.zip`
          : exportFileName(activeBoard.name, label, "zip");
        const target = await requestSaveTarget(filename);
        if (target.kind === "cancelled") {
          showNotice(saveNoticeText({ status: "cancelled", filename }));
          return;
        }
        setExportBusy("uicode");
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        showNotice(saveNoticeText(result, `${frames.length} 个画板，每画板一个文件夹，代码可直接编辑`));
      } catch {
        showNotice("导出代码失败，请再试一次");
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, codeTarget, exportSelectedImageHtml, showNotice],
  );

  const exportCanvasPng = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard || exportBusy) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "画布", "png");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExportBusy("png");
    showNotice("正在生成画布图片…");
    try {
      const blob = await renderCanvasPng(baseName, useNodes, useEdges);
      const result = await saveBlob(blob, filename, target);
      showNotice(saveNoticeText(result));
    } catch (e) {
      showNotice(e instanceof Error ? e.message : "生成图片失败，请再试一次");
    } finally {
      setExportBusy(null);
    }
  }, [activeBoard, nodes, edges, exportBusy, showNotice]);

  const exportZip = useCallback(
    async (scope?: ExportScope, opts?: { directDownload?: boolean }) => {
    if (!activeBoard || exportBusy) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "资产包", "zip");
    const target: SaveTarget = opts?.directDownload
      ? { kind: "download" }
      : await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExportBusy("zip");
    try {
      const enc = new TextEncoder();
      const imageNodes = useNodes.filter((n) => n.imageUrl);
      const imageEntries: ZipEntry[] = [];
      const imageFileByNodeId = new Map<number, string>();
      const usedNames = new Set<string>();
      let failed = 0;
      for (let i = 0; i < imageNodes.length; i++) {
        const node = imageNodes[i];
        if (!node) continue;
        showNotice(`正在打包图片 ${i + 1}/${imageNodes.length}…`);
        try {
          const res = await fetch(node.imageUrl ?? "");
          if (!res.ok) throw new Error("fetch failed");
          const bytes = new Uint8Array(await res.arrayBuffer());
          const isAudio = node.kind === "audio";
          const isLottie = node.kind === "lottie";
          const folder = isLottie ? "lottie" : isAudio ? "audio" : "images";
          const ext = isLottie
            ? "json"
            : isAudio
              ? ((node.data.fileName ?? "").split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp3"
              : imageExt(res.headers.get("content-type") ?? "", node.imageUrl ?? "");
          const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, isLottie ? "Lottie动画" : isAudio ? "音频" : "图片")}`;
          let name = `${folder}/${base}.${ext}`;
          let suffix = 2;
          while (usedNames.has(name)) {
            name = `${folder}/${base}-${suffix}.${ext}`;
            suffix++;
          }
          usedNames.add(name);
          imageEntries.push({ name, data: bytes });
          imageFileByNodeId.set(node.id, name);
        } catch {
          failed++;
        }
      }
      const stamp = exportStamp();
      const readme = [
        `${baseName} · 资产包`,
        `导出日期：${stamp}`,
        "",
        "内容：",
        `- images/ + audio/ + lottie/：${imageEntries.length} 个卡片图片/音频/Lottie 动画文件（按卡片名命名）`,
        "- 人物资产包.md：人物、参考图、镜头、提示词与适配器参数汇总",
        "- 提示词.txt：可直接粘贴到生成工具的提示词",
        "- 资产清单.csv：卡片台账，可用 Excel 打开",
        "- 项目数据.json：卡片、位置与连线备份",
        "- ComfyUI工作流.json：拖进 ComfyUI 导入的工作流",
        ...(useNodes.some((n) => n.kind === "shot")
          ? [
              "- 分镜表.csv：按镜号排的镜头表（时长/景别/机位/运镜/光线/节拍/台词/音效/首尾帧/质检）",
              "- 逐镜提示词.txt：按镜号逐段粘贴到视频生成工具（按目标模型格式）",
              "- 字幕.srt：按镜头时长对齐的字幕",
              "- 剪辑清单.txt：视频/字幕/音频三轨时间码，剪映里逐轨对齐",
              "- 质检报告.md：逐镜检查与结论",
            ]
          : []),
        "",
        "恢复项目：回到无限画布工作台，点右上角「导出」→「导入项目 JSON」，选项目数据.json。",
        "图片不随 JSON 恢复，导入后按 images/ 里的文件名把图片重新上传到对应卡片。",
        ...(failed > 0
          ? ["", `注意：有 ${failed} 张图片打包失败，回到画布确认图片能打开后再导出一次。`]
          : []),
      ].join("\n");
      const textEntries: ZipEntry[] = [
        { name: "说明.txt", data: enc.encode(readme) },
        {
          name: "人物资产包.md",
          data: enc.encode(
            buildMarkdownPack(
              baseName,
              useNodes,
              linkedCharactersOf,
              imageFileByNodeId,
              useEdges,
            ),
          ),
        },
        {
          name: "提示词.txt",
          data: enc.encode(
            buildPromptsText(baseName, useNodes, linkedCharactersOf),
          ),
        },
        {
          name: "资产清单.csv",
          data: enc.encode(buildCsv(useNodes, linkedCharactersOf)),
        },
        {
          name: "项目数据.json",
          data: enc.encode(
            JSON.stringify(
              buildProjectData(baseName, useNodes, useEdges, imageFileByNodeId),
              null,
              2,
            ),
          ),
        },
        ...(useNodes.some((n) => n.kind === "shot")
          ? [
              {
                name: "分镜表.csv",
                data: enc.encode(
                  buildStoryboardCsv(useNodes, linkedCharactersOf, linkedPromptsOf, useEdges),
                ),
              },
              {
                name: "逐镜提示词.txt",
                data: enc.encode(
                  buildShotPromptPack(
                    baseName,
                    useNodes,
                    linkedCharactersOf,
                    linkedPromptsOf,
                    useEdges,
                  ),
                ),
              },
              ...(() => {
                const editShots = editShotsOf(useNodes, useEdges, linkedCharactersOf);
                const ranges = shotTimeRanges(editShots.map((x) => x.durationSec));
                const cues = editShots.flatMap((x, i) => {
                  const text = (x.data.dialogue ?? "").trim();
                  if (!text) return [];
                  const r = ranges[i]!;
                  return [{ start: r.start, end: r.end, text }];
                });
                return [
                  ...(cues.length
                    ? [{ name: "字幕.srt", data: enc.encode(buildSrt(cues)) }]
                    : []),
                  {
                    name: "剪辑清单.txt",
                    data: enc.encode(buildEditList(baseName, editShots)),
                  },
                  {
                    name: "质检报告.md",
                    data: enc.encode(buildQcReport(baseName, editShots)),
                  },
                ];
              })(),
            ]
          : []),
        {
          name: "ComfyUI工作流.json",
          data: enc.encode(
            JSON.stringify(buildComfyWorkflow(baseName, useNodes, useEdges), null, 2),
          ),
        },
      ];
      const result = await saveBlob(
        makeZipBlob([...textEntries, ...imageEntries]),
        filename,
        target,
      );
      void api
        .logClientActivity({
          boardId: activeBoard.id,
          action: "导出资产包",
          detail: result.filename,
        })
        .catch(() => undefined);
      showNotice(
        saveNoticeText(
          result,
          failed > 0
            ? `但有 ${failed} 张图片没打包成功`
            : `含 ${imageEntries.length} 张图片`,
        ),
      );
    } catch {
      showNotice("打包失败，请再试一次");
    } finally {
      setExportBusy(null);
    }
    },
    [activeBoard, nodes, edges, exportBusy, linkedCharactersOf, linkedPromptsOf, showNotice],
  );

  // Automatic backup: when the board changed since the last backup
  // and the interval has passed, download an asset ZIP to the device.
  const autoBackupRef = useRef(autoBackup);
  autoBackupRef.current = autoBackup;
  useEffect(() => {
    const check = () => {
      const cfg = autoBackupRef.current;
      if (!cfg.enabled || readOnly || exportBusy) return;
      if (activeBoardId == null || nodes.length === 0) return;
      const key = `${activeBoardId}:${boardStateKey({ nodes: serverNodes, edges })}`;
      if (key === cfg.lastKey) return;
      if (Date.now() - cfg.lastAt < cfg.intervalMin * 60_000) return;
      saveAutoBackup({ ...cfg, lastAt: Date.now(), lastKey: key });
      logClient(
        "自动备份",
        `「${activeBoard?.name ?? "项目"}」资产包 ZIP 已下载到设备`,
      );
      showNotice("自动备份：正在把资产包 ZIP 下载到你的设备（默认下载文件夹）");
      void exportZip(undefined, { directDownload: true });
    };
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, nodes.length, exportBusy, readOnly]);

  const onImportFile = useCallback(
    async (file: File) => {
      if (exportBusy) return;
      setExportBusy("import");
      try {
        const parsed: unknown = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const root = parsed as Record<string, unknown>;
        if (root.format !== "infinite-canvas-project" || !Array.isArray(root.nodes)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const kinds: Kind[] = [
          "text",
          "character",
          "image",
          "prompt",
          "shot",
          "note",
          "ipadapter",
          "instantid",
          "frame",
          "comment",
          "shape",
          "audio",
          "subject",
          "ui",
          "lottie",
        ];
        const str = (v: unknown, max: number) =>
          typeof v === "string" ? v.slice(0, max) : "";
        const num = (v: unknown, fallback: number) =>
          typeof v === "number" && Number.isFinite(v) ? v : fallback;
        const importNodes = (root.nodes as unknown[])
          .slice(0, 500)
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") return [];
            const n = raw as Record<string, unknown>;
            const kind = kinds.find((k) => k === n.kind);
            if (!kind || typeof n.id !== "number") return [];
            const data: Record<string, string> = {};
            if (n.data && typeof n.data === "object" && !Array.isArray(n.data)) {
              for (const [k, v] of Object.entries(
                n.data as Record<string, unknown>,
              )) {
                if (typeof v === "string") data[k] = v.slice(0, k === "uiDesign" ? 120000 : 4000);
              }
            }
            return [
              {
                id: Math.trunc(n.id),
                kind,
                title: str(n.title, 80),
                x: num(n.x, 0),
                y: num(n.y, 0),
                w: clamp(num(n.w, 272), 40, 3000),
                h: clamp(num(n.h, 320), 24, 3000),
                z: Math.trunc(num(n.z, 1)),
                color: str(n.color, 20) || "orange",
                data,
              },
            ];
          });
        if (importNodes.length === 0) {
          throw new Error("这个项目 JSON 里没有可导入的卡片");
        }
        const importEdges = (Array.isArray(root.edges) ? root.edges : [])
          .slice(0, 1000)
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") return [];
            const e = raw as Record<string, unknown>;
            if (typeof e.fromId !== "number" || typeof e.toId !== "number") {
              return [];
            }
            return [
              {
                fromId: Math.trunc(e.fromId),
                toId: Math.trunc(e.toId),
                label: str(e.label, 60),
              },
            ];
          });
        const boardName =
          root.board && typeof root.board === "object"
            ? str((root.board as Record<string, unknown>).name, 60)
            : "";
        const name = boardName || file.name.replace(/\.json$/i, "").slice(0, 60) || "导入的项目";
        const { id, nodeCount } = await api.importBoard({
          name,
          nodes: importNodes,
          edges: importEdges,
        });
        setBoardId(id);
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
        invalidateBoard();
        showNotice(
          `已导入项目「${name}」（${nodeCount} 张卡），图片请按资产包 images 文件夹重新上传`,
        );
      } catch (e) {
        showNotice(
          e instanceof Error ? e.message : "导入失败，请确认是导出的项目 JSON",
        );
      } finally {
        setExportBusy(null);
      }
    },
    [exportBusy, invalidateBoard, showNotice],
  );


  // Batch transparent PNG export: fine-cutout every selected card
  // image (auto tolerance per image) and pack one trimmed PNG per
  // card into a ZIP.
  const exportTransparentZip = useCallback(
    async (targets: CanvasNode[]) => {
      const imageNodes = targets.filter((n) => hasCardImage(n));
      if (imageNodes.length === 0) {
        showNotice("选中的卡里没有图片，先选有图的人物卡或参考图卡");
        return;
      }
      if (exportBusy) return;
      const filename = exportFileName(
        activeBoard?.name ?? "画布",
        "透明PNG",
        "zip",
      );
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("cutout-zip");
      try {
        const entries: ZipEntry[] = [];
        const usedNames = new Set<string>();
        let failed = 0;
        for (let i = 0; i < imageNodes.length; i++) {
          const node = imageNodes[i];
          if (!node) continue;
          showNotice(
            `正在精细抠图 ${i + 1}/${imageNodes.length}：${node.title || "图片"}…`,
          );
          // Let the progress notice paint before the heavy pixel work.
          await new Promise((resolve) => window.setTimeout(resolve, 30));
          let objectUrl = "";
          try {
            const res = await fetch(node.imageUrl ?? "");
            if (!res.ok) throw new Error("fetch failed");
            const blob = await res.blob();
            objectUrl = URL.createObjectURL(blob);
            const imgEl = await loadImageElement(objectUrl);
            const cutout = computeCutout(imgEl, CUTOUT_DEFAULTS);
            let canvas = cutoutToCanvas(cutout);
            const bbox = cutoutBBox(cutout);
            if (bbox) canvas = cropCanvas(canvas, bbox, 8);
            const png = await canvasToPngBlob(canvas);
            if (!png) throw new Error("png failed");
            const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}-透明`;
            let name = `${base}.png`;
            let suffix = 2;
            while (usedNames.has(name)) {
              name = `${base}-${suffix}.png`;
              suffix++;
            }
            usedNames.add(name);
            entries.push({
              name,
              data: new Uint8Array(await png.arrayBuffer()),
            });
          } catch {
            failed++;
          } finally {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
          }
        }
        if (entries.length === 0) {
          showNotice("批量抠图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        logClient(
          "批量导出透明PNG",
          `${entries.length} 张 · ${result.filename}`,
        );
        showNotice(
          saveNoticeText(
            result,
            failed > 0
              ? `${entries.length} 张透明 PNG，${failed} 张失败`
              : `共 ${entries.length} 张透明 PNG`,
          ),
        );
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );


  // Batch animated-sticker export: every selected picture becomes a
  // looping GIF with its own animation settings (cards without one
  // get the sticker bounce recipe), packed into one ZIP — the
  // expression-pack workflow.
  const exportAnimatedZip = useCallback(
    async (targets: CanvasNode[]) => {
      const imageNodes = targets.filter((n) => hasCardImage(n));
      if (imageNodes.length === 0) {
        showNotice("选中的卡里没有图片，先选有图的人物卡或参考图卡");
        return;
      }
      if (exportBusy) return;
      const filename = exportFileName(activeBoard?.name ?? "画布", "动态表情包", "zip");
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("anim-zip");
      try {
        const entries: ZipEntry[] = [];
        const usedNames = new Set<string>();
        let failed = 0;
        let defaulted = 0;
        for (let i = 0; i < imageNodes.length; i++) {
          const node = imageNodes[i];
          if (!node?.imageUrl) continue;
          showNotice(`正在做动图 ${i + 1}/${imageNodes.length}：${node.title || "图片"}…`);
          await new Promise((resolve) => window.setTimeout(resolve, 30));
          try {
            let settings = animSettingsOf(node.data);
            if (settings.preset === "none") {
              settings = STICKER_SETTINGS;
              defaulted++;
            }
            const { blob } = await renderAnimatedBlob(node.imageUrl, settings, "gif");
            const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}-${animPresetOf(settings.preset).label}`;
            let name = `${base}.gif`;
            let suffix = 2;
            while (usedNames.has(name)) {
              name = `${base}-${suffix}.gif`;
              suffix++;
            }
            usedNames.add(name);
            entries.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
          } catch {
            failed++;
          }
        }
        if (entries.length === 0) {
          showNotice("批量动图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        logClient("批量导出动态表情包", `${entries.length} 张 · ${result.filename}`);
        showNotice(
          saveNoticeText(
            result,
            [
              `共 ${entries.length} 张 GIF 动图`,
              defaulted > 0 ? `${defaulted} 张没设动画，按弹跳导出` : "",
              failed > 0 ? `${failed} 张失败` : "",
            ]
              .filter(Boolean)
              .join("，"),
          ),
        );
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );

  /** One-click video pack for a shot: generate missing first/last
   *  frames (with subject reference), then ZIP the video prompt,
   *  negative prompt, frames and linked subject references. */
  const exportVideoPack = useCallback(
    async (shot: CanvasNode) => {
      if (exportBusy) { showNotice("正在导出，等一下再点"); return; }
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const frameNode = (raw: string | undefined) => {
        const id = Number(raw);
        const n = Number.isFinite(id) && id > 0 ? byId.get(id) : undefined;
        return n && hasCardImage(n) ? n : null;
      };
      let first = frameNode(shot.data.firstFrameId);
      let last = frameNode(shot.data.lastFrameId);
      const dataPatch: Record<string, string> = {};
      try {
        const reference = await referencePayloadFor(referenceNodeFor(shot, nodes, edges));
        if (!first) {
          showNotice("正在生成首帧（带参考图）…");
          const r = await api.generateFromCard({
            sourceNodeId: shot.id,
            instruction: "opening frame of this shot, the exact first moment, establish the scene and character position",
            orientation: "landscape",
            reference,
            titleOverride: `${shot.title || "镜头"} · 首帧`,
          });
          first = r.node;
          dataPatch.firstFrameId = String(r.node.id);
        }
        if (!last) {
          showNotice("正在生成尾帧（带参考图）…");
          const r = await api.generateFromCard({
            sourceNodeId: shot.id,
            instruction: "closing frame of this shot, the exact final moment after the action completes",
            orientation: "landscape",
            reference,
            titleOverride: `${shot.title || "镜头"} · 尾帧`,
          });
          last = r.node;
          dataPatch.lastFrameId = String(r.node.id);
        }
        if (Object.keys(dataPatch).length > 0) {
          await api.updateNode({ id: shot.id, data: { ...shot.data, ...dataPatch } });
          invalidateBoard();
        }
      } catch (e) {
        showNotice(e instanceof Error ? `首尾帧生成失败：${e.message}` : "首尾帧生成失败，仍打包已有内容");
      }
      const linked = nodes.filter((n) => (n.kind === "subject" || n.kind === "character") && edges.some((e) => (e.fromId === shot.id && e.toId === n.id) || (e.toId === shot.id && e.fromId === n.id)));
      const promptText = shotVideoPrompt(shot, linked, [], { first: first?.title, last: last?.title });
      const enc = new TextEncoder();
      const entries: ZipEntry[] = [
        { name: "视频提示词.txt", data: enc.encode(`${promptText}\n`) },
        { name: "负面提示词.txt", data: enc.encode(`${shot.data.negative ?? ""}\n`) },
        { name: "分镜说明.md", data: enc.encode([
          `# ${shot.title || "镜头"} 视频包`, "",
          `- 景别：${shot.data.shotSize ?? ""}`, `- 机位：${shot.data.angle ?? ""}`, `- 场景：${shot.data.scene ?? ""}`,
          `- 动作：${shot.data.action ?? ""}`, `- 运镜：${shot.data.camera ?? ""}`, `- 焦段：${shot.data.lens ?? ""}`,
          `- 光线：${shot.data.lighting ?? ""}`, `- 节拍：${shot.data.beats ?? ""}`,
          `- 台词：${shot.data.dialogue ?? ""}`, `- 时长：${shot.data.duration ?? ""}`,
          `- 音效/配乐：${shot.data.sound ?? ""}`, `- 转场：${shot.data.transition ?? ""}`,
          `- 目标模型：${videoModelOf(shot.data.model).label}`, `- 质检结论：${shot.data.qcVerdict || "未检"}`,
          `- 出场主体：${linked.map((c) => c.title || "未命名").join("、") || "无"}`,
          "", "用法：图生视频工具选首帧图为起始帧、尾帧图为结束帧，粘贴《视频提示词.txt》，负面词填《负面提示词.txt》。",
        ].join("\n")) },
      ];
      const addImage = async (node: CanvasNode | null, name: string) => {
        if (!node?.imageUrl) return;
        try {
          const res = await fetch(node.imageUrl);
          if (!res.ok) return;
          const blob = await res.blob();
          const ext = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
          entries.push({ name: `${name}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()) });
        } catch { /* frame image unavailable: prompt still packs */ }
      };
      await addImage(first, "首帧");
      await addImage(last, "尾帧");
      for (const c of linked) {
        if (hasCardImage(c)) await addImage(c, `参考图-${sanitizeFileBase(c.title || "主体", "主体")}`);
      }
      const filename = `${sanitizeFileBase(shot.title || "镜头", "镜头")}-视频包.zip`;
      const result = await saveBlob(makeZipBlob(entries), filename);
      logClient("导出视频包", `${shot.title || "镜头"} · ${entries.length} 个文件`);
      showNotice(saveNoticeText(result, "提示词、首尾帧和参考图都在 ZIP 里"));
    },
    [nodes, edges, exportBusy, invalidateBoard, logClient, showNotice],
  );

  // Generation queue (batch 出图 / 多角度 / 失败重试 share one runner):
  // every job is visible with 排队/生成中/完成/失败 state, waiting jobs
  // can be cancelled individually, the whole queue can be cancelled,
  // failures retry in place, and ETA comes from finished items only.
  type GenJob = {
    key: string; nodeId: number; title: string;
    instruction: string;
    orientation?: "square" | "landscape" | "portrait";
    titleOverride?: string;
    reference?: Awaited<ReturnType<typeof referencePayloadFor>>;
  };
  const runGenerationQueue = useCallback(
    async (label: string, jobs: GenJob[]): Promise<Map<string, number>> => {
      const results = new Map<string, number>();
      if (jobs.length === 0) return results;
      batchCancelRef.current = false;
      batchSkipRef.current = new Set();
      setQueueExpanded(true);
      setQueueNow(Date.now());
      setBatchGen({
        label,
        total: jobs.length,
        done: 0,
        current: jobs[0]?.title ?? "",
        failed: [],
        finished: false,
        cancelled: false,
        startedAt: Date.now(),
        items: jobs.map((j) => ({
          key: j.key, nodeId: j.nodeId, title: j.title,
          status: "waiting" as const, instruction: j.instruction,
          orientation: j.orientation, titleOverride: j.titleOverride,
          attempts: 0,
        })),
      });
      const failed: { id: number; title: string }[] = [];
      let done = 0;
      const patchItem = (key: string, status: "waiting" | "running" | "done" | "failed" | "cancelled") =>
        setBatchGen((prev) => prev
          ? { ...prev, items: prev.items.map((it) => it.key === key ? { ...it, status } : it) }
          : prev);
      for (const job of jobs) {
        if (batchCancelRef.current || batchSkipRef.current.has(job.key)) {
          patchItem(job.key, "cancelled");
          done += 1;
          setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
          continue;
        }
        setGeneratingId(job.nodeId);
        patchItem(job.key, "running");
        setBatchGen((prev) => prev ? { ...prev, current: job.title } : prev);
        const attemptGenerate = async () => {
          const sourceNode = nodeById.get(job.nodeId);
          const reference = job.reference ?? (sourceNode
            ? await referencePayloadFor(referenceNodeFor(sourceNode, nodes, edges))
            : undefined);
          return api.generateFromCard({
            sourceNodeId: job.nodeId,
            instruction: job.instruction,
            orientation: job.orientation,
            reference,
            titleOverride: job.titleOverride,
          });
        };
        try {
          let r;
          try {
            r = await attemptGenerate();
          } catch (firstError) {
            const message = firstError instanceof Error ? firstError.message : "";
            if (batchCancelRef.current || !shouldAutoRetryGeneration(message, 0)) throw firstError;
            // Transient failure: one automatic retry after a short
            // backoff, visible in the queue as 第 2 次尝试.
            setBatchGen((prev) => prev
              ? { ...prev, items: prev.items.map((it) => it.key === job.key ? { ...it, attempts: 1 } : it) }
              : prev);
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            if (batchCancelRef.current) throw firstError;
            r = await attemptGenerate();
          }
          results.set(job.key, r.node.id);
          markFreshNode(r.node.id);
          patchItem(job.key, "done");
        } catch {
          failed.push({ id: job.nodeId, title: job.title });
          patchItem(job.key, "failed");
        }
        done += 1;
        setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
        invalidateBoard();
      }
      setGeneratingId(null);
      const cancelled = batchCancelRef.current;
      setBatchGen((prev) => prev ? { ...prev, finished: true, cancelled, current: "" } : prev);
      return results;
    },
    [invalidateBoard, nodes, edges, nodeById, markFreshNode],
  );

  const runBatchGenerate = useCallback(
    async (targets: CanvasNode[]) => {
      const queue = targets.filter((n) => GENERATABLE_KINDS.includes(n.kind));
      if (queue.length === 0) {
        showNotice("选中的卡里没有可生成的（人物/镜头/参考图/提示词）");
        return;
      }
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const results = await runGenerationQueue(
        "批量出图",
        queue.map((n) => ({
          key: `card-${n.id}`,
          nodeId: n.id,
          title: n.title || KIND_META[n.kind].label,
          instruction: "",
        })),
      );
      logClient("批量出图", `${queue.length} 张卡，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量出图已取消，完成 ${results.size}/${queue.length}`
          : results.size < queue.length
            ? `批量出图完成，${queue.length - results.size} 张失败可在队列里重试`
            : `批量出图完成，${results.size} 张新图已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  const selectedNodes = useMemo(
    () =>
      selectedIds
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null),
    [selectedIds, nodeById],
  );

  // Pictures in the current selection: the AI composer's reference
  // chips and the capsule's sensed-thumbnail both read this.
  const selectedImageRefs = useMemo(
    () => selectedNodes.filter((n) => hasCardImage(n)),
    [selectedNodes],
  );

  const copySelectionToClipboard = useCallback(() => {
    if (selectedNodes.length === 0) return false;
    const ids = new Set(selectedNodes.map((n) => n.id));
    clipboardRef.current = {
      nodes: selectedNodes,
      edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
    };
    pasteCountRef.current = 0;
    return true;
  }, [selectedNodes, edges]);

  const cloneSelection = useCallback(
    (source: BoardStateSnapshot, dx: number, dy: number) => {
      if (activeBoardId == null || source.nodes.length === 0) return;
      cloneNodes.mutate({
        boardId: activeBoardId,
        nodes: source.nodes.map((n) => ({
          ...nodeToFull(n),
          data: withoutCardLock(n.data),
          sourceId: n.id,
        })),
        edges: source.edges.map((e) => ({
          fromId: e.fromId,
          toId: e.toId,
          label: e.label ?? "",
        })),
        dx,
        dy,
      });
    },
    [activeBoardId, cloneNodes],
  );

  const pasteClipboard = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || clip.nodes.length === 0) {
      showNotice("剪贴板是空的，先选中卡片按 Ctrl+C");
      return;
    }
    pasteCountRef.current += 1;
    const offset = 36 * pasteCountRef.current;
    cloneSelection(clip, offset, offset);
  }, [cloneSelection, showNotice]);

  const duplicateSelection = useCallback(() => {
    if (selectedNodes.length === 0) return;
    const ids = new Set(selectedNodes.map((n) => n.id));
    cloneSelection(
      {
        nodes: selectedNodes,
        edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
      },
      36,
      36,
    );
  }, [selectedNodes, edges, cloneSelection]);

  const deleteSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    // Locked cards delete through the same trash flow as any card
    // (recoverable); the lock only guards dragging / resizing.
    if (selectedIds.length === 1 && selectedIds[0] != null) {
      deleteNode.mutate(selectedIds[0]);
    } else {
      deleteNodes.mutate(selectedIds);
    }
  }, [selectedIds, deleteNode, deleteNodes]);

  const toggleFavorite = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makeFav = targets.some((n) => !isFavorite(n));
      for (const n of targets) {
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, favorite: makeFav ? "1" : "" },
        });
      }
      showNotice(makeFav ? "已收藏" : "已取消收藏");
    },
    [updateNode, showNotice],
  );

  const togglePin = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makePinned = targets.some((n) => !isPinned(n));
      for (const n of targets) {
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, pinned: makePinned ? "1" : "" },
        });
      }
      showNotice(makePinned ? "已置顶，重要卡始终在最上面" : "已取消置顶");
    },
    [updateNode, showNotice],
  );

  /** Card top bar 锁定/解锁: same data.locked the inspector toggles. */
  const toggleLock = useCallback(
    (node: CanvasNode) => {
      const locking = node.data.locked !== "1";
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, locked: locking ? "1" : "" },
      });
      showNotice(
        locking
          ? "已锁定参考图与一致性提示词，生成时自动带上"
          : "已解锁，可以改参考图和提示词了",
      );
    },
    [updateNode, showNotice],
  );

  // Batch top-bar dropdowns （对齐 / 更多） close on outside tap and
  // when the multi-selection ends.
  useEffect(() => {
    if (!showBatchMore && !showBatchAlign) return;
    const onDown = (e: PointerEvent) => {
      if (
        batchBarRef.current &&
        !batchBarRef.current.contains(e.target as Node)
      ) {
        setShowBatchMore(false);
        setShowBatchAlign(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [showBatchMore, showBatchAlign]);
  useEffect(() => {
    if (selectedIds.length <= 1) {
      setShowBatchMore(false);
      setShowBatchAlign(false);
    }
  }, [selectedIds.length]);

  useEffect(() => {
    setActiveLayerId(null);
  }, [selectedId]);

  /** Layers eye: hide/show a card on the canvas (persisted in data). */
  const toggleHidden = useCallback(
    (node: CanvasNode) => {
      const hidden = !isHidden(node);
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, hidden: hidden ? "1" : "" },
      });
      if (hidden && selectedId === node.id) setSelectedId(null);
      showNotice(
        hidden
          ? `已隐藏「${node.title || KIND_META[node.kind].label}」，在资产管理里点眼睛恢复`
          : `已显示「${node.title || KIND_META[node.kind].label}」`,
      );
    },
    [updateNode, selectedId, setSelectedId, showNotice],
  );

  // ---- Layers （层级） -------------------------------------------------
  /** Effective stacking order, bottom first. Pinned cards float above
   *  everything; frames sit at the back. */
  const layerOrder = useCallback((): CanvasNode[] => {
    return [...nodes].sort(
      (a, b) =>
        a.z + (isPinned(a) ? 100000 : 0) - (b.z + (isPinned(b) ? 100000 : 0)) ||
        a.id - b.id,
    );
  }, [nodes]);

  const applyLayerOrder = useCallback(
    (orderedBottomFirst: CanvasNode[]) => {
      const updates = orderedBottomFirst
        .map((n, i) => ({ id: n.id, z: n.kind === "frame" ? Math.min(i, 0) : i + 1 }))
        .filter((u) => nodeById.get(u.id)?.z !== u.z);
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes, nodeById],
  );

  const moveLayer = useCallback(
    (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => {
      const order = layerOrder().filter((n) => n.kind !== "frame" || n.id === node.id);
      const idx = order.findIndex((n) => n.id === node.id);
      if (idx < 0) return;
      const next = [...order];
      next.splice(idx, 1);
      const target =
        mode === "top" ? next.length
        : mode === "bottom" ? 0
        : mode === "up" ? Math.min(next.length, idx + 1)
        : Math.max(0, idx - 1);
      next.splice(target, 0, node);
      applyLayerOrder(next);
      showNotice(
        mode === "top" ? "卡片已移到最上层"
        : mode === "bottom" ? "卡片已移到最下层"
        : mode === "up" ? "卡片已上移一层"
        : "卡片已下移一层",
      );
    },
    [layerOrder, applyLayerOrder, showNotice],
  );

  /** Drag reorder in the layer list: list is top-first, z is bottom-first. */
  const reorderLayersTopFirst = useCallback(
    (topFirst: CanvasNode[]) => {
      applyLayerOrder([...topFirst].reverse());
    },
    [applyLayerOrder],
  );

  /** Lock/unlock one or many cards. Mixed selection locks all
   *  first; only an all-locked selection unlocks (core rule). */
  const toggleLayerLocks = useCallback(
    (targets: CanvasNode[]) => {
      const locking = cardLockBatchTarget(targets.map((n) => n.data));
      if (locking == null) return;
      for (const n of targets) {
        if (isLayerLocked(n) === locking) continue;
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, layerLocked: locking ? "1" : "" },
        });
      }
      showNotice(
        targets.length === 1
          ? locking
            ? "卡片已锁定，不能拖动/缩放"
            : "卡片已解锁"
          : locking
            ? `已锁定 ${targets.length} 张卡，不能拖动/缩放`
            : `已解锁 ${targets.length} 张卡`,
      );
    },
    [updateNode, showNotice],
  );
  const toggleLayerLock = useCallback(
    (node: CanvasNode) => toggleLayerLocks([node]),
    [toggleLayerLocks],
  );

  // ---- Card-internal layers （卡内图层） -------------------------------
  // One selected card -> its own background / image / text / shape /
  // stroke stack. Saves flush the inspector first so a stale property
  // draft can never overwrite layer data (both write node.data).
  const saveCardLayerData = useCallback(
    (node: CanvasNode, dataPatch: Record<string, string>, extra?: { title?: string; color?: string }) => {
      void flushInspector().then(() => {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, ...dataPatch },
          ...extra,
        });
      });
    },
    [flushInspector, updateNode],
  );

  const patchBuiltinLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => {
      const state = parseLayerState(node.data);
      state[layerId] = { ...state[layerId], ...patch };
      saveCardLayerData(node, { layerState: JSON.stringify(state) });
    },
    [saveCardLayerData],
  );

  const patchOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => {
      const layers = parseOverlayLayers(node.data).map((l) =>
        l.id === layerId ? { ...l, ...patch } : l,
      );
      const serialized = serializeOverlayLayers(layers);
      if (serialized.length > 3900) {
        showNotice("图层内容太多了，先删掉一层或缩短文字再保存");
        return;
      }
      saveCardLayerData(node, { layers: serialized });
    },
    [saveCardLayerData, showNotice],
  );

  const addOverlayLayer = useCallback(
    (node: CanvasNode, type: "text" | "shape") => {
      const layers = parseOverlayLayers(node.data);
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const layer = newOverlayLayer(type, layers.length);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, layer]),
      });
      setActiveLayerId(layer.id);
      showNotice(
        type === "text"
          ? "已添加文字层，在卡片上拖动定位，面板里改内容"
          : "已添加图形层，在卡片上拖动定位，拖右下角缩放",
      );
    },
    [saveCardLayerData, showNotice],
  );

  const deleteOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data).filter((l) => l.id !== layerId);
      const order = cardLayersOf(node)
        .map((l) => l.id)
        .filter((id) => id !== layerId);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers(layers),
        layerOrder: JSON.stringify(order),
      });
      setActiveLayerId(null);
      showNotice("图层已删除");
    },
    [saveCardLayerData, showNotice],
  );

  const duplicateOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data);
      const source = layers.find((l) => l.id === layerId);
      if (!source) return;
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const copy: OverlayLayer = {
        ...source,
        id: `ov-${Date.now().toString(36)}-${layers.length}`,
        name: `${source.name} 副本`.slice(0, 24),
        x: clamp(source.x + 0.04, -0.1, 1.1),
        y: clamp(source.y + 0.04, -0.1, 1.1),
        locked: false,
      };
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, copy]),
      });
      setActiveLayerId(copy.id);
      showNotice("图层已复制");
    },
    [saveCardLayerData, showNotice],
  );

  /** Panel list is top-first; stored order is bottom-first. */
  const reorderCardLayers = useCallback(
    (node: CanvasNode, topFirstIds: string[]) => {
      saveCardLayerData(node, {
        layerOrder: JSON.stringify([...topFirstIds].reverse()),
      });
    },
    [saveCardLayerData],
  );

  const selectCardLayer = useCallback(
    (node: CanvasNode, layerId: string, openPanel: boolean) => {
      setSelectedId(node.id);
      setActiveLayerId(layerId);
      if (openPanel) {
        setShowAssets(false);
        setShowTimeline(false);
        setShowLayers(true);
      }
    },
    [setSelectedId],
  );

  // ---- Timeline （时间线） ---------------------------------------------
  const reorderShots = useCallback(
    (ordered: CanvasNode[]) => {
      const updates = ordered
        .map((shot, i) => ({
          id: shot.id,
          data: { ...shot.data, seq: String(i + 1) },
        }))
        .filter((_, i) => ordered[i]?.data.seq !== String(i + 1));
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes],
  );

  const moveShotInTimeline = useCallback(
    (shot: CanvasNode, dir: -1 | 1) => {
      const shots = sortedShots(nodes);
      const idx = shots.findIndex((n) => n.id === shot.id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= shots.length) return;
      const next = [...shots];
      const [moved] = next.splice(idx, 1);
      if (!moved) return;
      next.splice(target, 0, moved);
      reorderShots(next);
    },
    [nodes, reorderShots],
  );

  // ---- Subject / audio reference from a shot --------------------------
  const toggleShotLink = useCallback(
    async (shot: CanvasNode, target: CanvasNode) => {
      if (activeBoardId == null) return;
      const existing = edges.find(
        (e) =>
          (e.fromId === shot.id && e.toId === target.id) ||
          (e.fromId === target.id && e.toId === shot.id),
      );
      try {
        if (existing) {
          await api.deleteEdge({ id: existing.id });
          showNotice(`已取消引用「${target.title || KIND_META[target.kind].label}」`);
        } else {
          await api.createEdge({ boardId: activeBoardId, fromId: target.id, toId: shot.id });
          showNotice(
            target.kind === "audio"
              ? `音频「${target.title || "音频"}」已连到这一镜，导出分镜会带上`
              : `主体「${target.title || "主体"}」已引用到这一镜，生成自动带一致性提示词`,
          );
        }
        invalidateBoard();
      } catch {
        showNotice("操作失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, edges, invalidateBoard, showNotice],
  );

  const updateShapeStyle = useCallback(
    (node: CanvasNode, patch: Partial<ShapeStyle>) => {
      const style = { ...shapeStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...shapeStyleData(style) },
      });
    },
    [updateNode],
  );

  // ---- Audio upload ----------------------------------------------------
  const pickAudioFor = useCallback((nodeId: number | null) => {
    audioTargetRef.current = nodeId;
    audioInputRef.current?.click();
  }, []);

  const onAudioChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name)) {
        if (!opts?.quiet) showNotice("请选择音频文件（MP3、WAV、M4A、OGG 等）");
        return false;
      }
      if (file.size > 20 * 1024 * 1024) {
        if (!opts?.quiet) showNotice("音频太大了，请选 20MB 以内的文件");
        return false;
      }
      try {
        // Duration + waveform peaks decoded locally; fall back to
        // metadata-only when the browser cannot decode the codec.
        let durationSec = 0;
        let waveform = "";
        try {
          const buf = await file.arrayBuffer();
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) {
            const ac = new AC();
            const decoded = await ac.decodeAudioData(buf.slice(0));
            durationSec = decoded.duration;
            const ch = decoded.getChannelData(0);
            const buckets = 56;
            const per = Math.max(1, Math.floor(ch.length / buckets));
            const peaks: number[] = [];
            for (let i = 0; i < buckets; i++) {
              let max = 0;
              for (let j = i * per; j < Math.min(ch.length, (i + 1) * per); j += Math.max(1, Math.floor(per / 64))) {
                max = Math.max(max, Math.abs(ch[j] ?? 0));
              }
              peaks.push(Math.max(4, Math.round(max * 100)));
            }
            waveform = peaks.join(",");
            void ac.close().catch(() => undefined);
          }
        } catch {
          /* waveform is best-effort */
        }
        if (!durationSec) {
          durationSec = await new Promise<number>((resolve) => {
            const el = document.createElement("audio");
            el.preload = "metadata";
            el.onloadedmetadata = () => resolve(Number.isFinite(el.duration) ? el.duration : 0);
            el.onerror = () => resolve(0);
            el.src = URL.createObjectURL(file);
          });
        }
        let target = audioTargetRef.current;
        if (target == null) {
          if (activeBoardId == null) return false;
          const meta = KIND_META.audio;
          const spot = opts?.spot
            ? { x: opts.spot.x - meta.w / 2, y: opts.spot.y - meta.h / 2 }
            : findFreeSpot(meta.w, meta.h, centerWorld());
          if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
          const { node } = await api.createNode({
            boardId: activeBoardId,
            kind: "audio",
            title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "音频",
            x: Math.round(spot.x),
            y: Math.round(spot.y),
            w: meta.w,
            h: meta.h,
            color: meta.color,
            data: { category: "配音" },
          });
          target = node.id;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64, mimeType } = await fileToBase64(file);
        // Some Android pickers report no MIME type; infer from the
        // extension so the server's magic-byte check sees the truth.
        const extMime: Record<string, string> = {
          mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
          ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac",
          webm: "audio/webm",
        };
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        await api.uploadAudio({
          nodeId: target,
          dataBase64,
          mimeType: mimeType || file.type || extMime[ext] || "audio/mpeg",
          fileName: file.name.slice(0, 120),
          durationSec: durationSec ? durationSec.toFixed(1) : "",
          waveform,
        });
        invalidateBoard();
        if (!opts?.quiet) showNotice(durationSec ? `音频已上传 · ${formatDuration(durationSec)}` : "音频已上传");
        return true;
      } catch (e) {
        if (!opts?.quiet) showNotice(e instanceof Error ? e.message : "上传音频失败，请再试一次", { kind: "error" });
        return false;
      } finally {
        audioTargetRef.current = null;
      }
    },
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  // ---- Lottie upload / export ----------------------------------------
  const pickLottieFor = useCallback((nodeId: number | null) => {
    lottieTargetRef.current = nodeId;
    lottieInputRef.current?.click();
  }, []);

  const onLottieChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
        if (!opts?.quiet) showNotice("请选择 Lottie JSON 文件（AE Bodymovin / LottieFiles 导出的 .json）");
        return false;
      }
      if (file.size > 8 * 1024 * 1024) {
        if (!opts?.quiet) showNotice("Lottie 文件太大了，请选 8MB 以内的 JSON");
        return false;
      }
      try {
        const text = await file.text();
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          if (!opts?.quiet) showNotice(parsed.error, { kind: "error" });
          return false;
        }
        let target = lottieTargetRef.current;
        if (target == null) {
          if (activeBoardId == null) return false;
          const meta = KIND_META.lottie;
          // Card aspect follows the animation stage, clamped sane.
          const aspect = parsed.meta.h / Math.max(1, parsed.meta.w);
          const h = Math.round(Math.min(420, Math.max(220, meta.w * aspect + 96)));
          const spot = opts?.spot
            ? { x: opts.spot.x - meta.w / 2, y: opts.spot.y - h / 2 }
            : findFreeSpot(meta.w, h, centerWorld());
          if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, h);
          const { node } = await api.createNode({
            boardId: activeBoardId,
            kind: "lottie",
            title:
              (parsed.meta.name || file.name.replace(/\.json$/i, "")).slice(0, 40) ||
              "Lottie 动画",
            x: Math.round(spot.x),
            y: Math.round(spot.y),
            w: meta.w,
            h,
            color: meta.color,
            data: { ...(meta.defaultData ?? {}) },
          });
          target = node.id;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64 } = await fileToBase64(file);
        await api.uploadLottie({
          nodeId: target,
          dataBase64,
          fileName: file.name.slice(0, 120),
        });
        invalidateBoard();
        if (!opts?.quiet) showNotice(
          `Lottie 已导入 · ${Math.round(parsed.meta.durationSec * 10) / 10}秒 · ${Math.round(parsed.meta.fr)}fps · ${parsed.meta.layerCount} 图层`,
        );
        return true;
      } catch (e) {
        if (!opts?.quiet) showNotice(e instanceof Error ? e.message : "导入 Lottie 失败，请再试一次", { kind: "error" });
        return false;
      } finally {
        lottieTargetRef.current = null;
      }
    },
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  /* Batch / folder import: many files (or a whole dropped folder)
     land as a grid of cards around the drop point. Sequential on
     purpose — uploads stay ordered and the board never floods;
     unsupported files are skipped and counted, batch capped. */
  const importFiles = useCallback(
    async (files: File[], origin?: { x: number; y: number }) => {
      if (readOnly) { showNotice("只读模式不能导入"); return; }
      if (importingRef.current) { showNotice("正在导入上一批，等它跑完"); return; }
      const plan = planImportBatch(files);
      if (plan.accepted.length === 0) {
        showNotice("没有可导入的文件（支持图片、音频、Lottie JSON）", { kind: "error" });
        return;
      }
      importingRef.current = true;
      const centre = origin ?? centerWorld();
      const total = plan.accepted.length;
      let ok = 0;
      try {
        for (let i = 0; i < total; i += 1) {
          const item = plan.accepted[i];
          if (!item) continue;
          if (total > 1) showNotice(`正在导入 ${i + 1}/${total} · ${item.file.name.slice(0, 24)}`);
          const spot = importGridSpot(i, total, centre, 288, 348);
          uploadTargetRef.current = null;
          audioTargetRef.current = null;
          lottieTargetRef.current = null;
          const done = item.kind === "image"
            ? await onFileChosen(item.file, { spot, quiet: total > 1 })
            : item.kind === "audio"
              ? await onAudioChosen(item.file, { spot, quiet: total > 1 })
              : await onLottieChosen(item.file, { spot, quiet: total > 1 });
          if (done) ok += 1;
        }
      } finally {
        importingRef.current = false;
      }
      invalidateBoard();
      if (total > 1 || plan.skipped > 0 || plan.overflow > 0) {
        const extra = [
          plan.skipped > 0 ? `跳过 ${plan.skipped} 个不支持的文件` : "",
          plan.overflow > 0 ? `超过单批上限，${plan.overflow} 个没导入（分批再拖）` : "",
          ok < total ? `${total - ok} 个导入失败` : "",
        ].filter(Boolean).join("；");
        showNotice(`已导入 ${ok}/${total} 个资产${extra ? `；${extra}` : ""}`,
          ok === 0 ? { kind: "error" } : undefined);
      }
      logClient("批量导入", `${ok}/${total} 个文件`);
    },
    // onFileChosen is re-created per render; the rest are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readOnly, centerWorld, onAudioChosen, onLottieChosen, invalidateBoard, logClient, showNotice],
  );

  const exportLottieCard = useCallback(
    async (node: CanvasNode, format: "json" | "html" = "json") => {
      if (!node.imageUrl) {
        showNotice("这张 Lottie 卡还没上传动画文件");
        return;
      }
      const base = sanitizeFileBase(node.title || "Lottie动画", "Lottie动画");
      const filename = `${base}.${format}`;
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      try {
        const text = await fetchLottieText(node.imageUrl);
        const result =
          format === "json"
            ? await saveTextFile(text, filename, "application/json;charset=utf-8", target)
            : await saveTextFile(
                buildLottieHtmlPage({
                  title: node.title || "Lottie 动画",
                  animationJson: text,
                  settings: lottieSettingsOf(node.data),
                }),
                filename,
                "text/html;charset=utf-8",
                target,
              );
        showNotice(
          saveNoticeText(
            result,
            format === "json"
              ? `已导出选中卡「${node.title || "Lottie 动画"}」的 Lottie JSON`
              : `已导出选中卡「${node.title || "Lottie 动画"}」的 HTML 播放页`,
          ),
        );
      } catch {
        showNotice("导出 Lottie 失败，确认动画能播放后再试", { kind: "error" });
      }
    },
    [showNotice],
  );

  /** 一键给镜头编号: storyboard order = current seq, else reading order. */
  const numberShots = useCallback(() => {
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡");
      return;
    }
    shots.forEach((shot, i) => {
      updateNode.mutate({
        id: shot.id,
        data: { ...shot.data, seq: String(i + 1) },
      });
    });
    showNotice(`已按顺序给 ${shots.length} 个镜头编号，导出分镜表会按镜号排`);
  }, [nodes, updateNode, showNotice]);

  const insertFromLibrary = useCallback(
    async (sourceNodeId: number, at?: { x: number; y: number }) => {
      if (activeBoardId == null || readOnly) return;
      const spot = at ?? centerWorld();
      try {
        const { node } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - nodeW(nodeById, sourceNodeId) / 2),
          y: Math.round(spot.y - 160),
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        invalidateBoard();
        showNotice(`已把「${node.title || "资产"}」放进当前画布`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "放入画布失败，请再试一次");
      }
    },
    [activeBoardId, readOnly, centerWorld, nodeById, invalidateBoard, markFreshNode, showNotice],
  );

  /** Subject library → insert + reference onto the selected shot in one tap. */
  const insertSubjectAndLink = useCallback(
    async (sourceNodeId: number) => {
      if (activeBoardId == null || readOnly || selected?.kind !== "shot") return;
      try {
        const spot = centerWorld();
        const { node } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - 144),
          y: Math.round(spot.y - 210),
        });
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: selected.id,
        });
        markFreshNode(node.id);
        invalidateBoard();
        showNotice(`主体「${node.title || "主体"}」已引用到「${selected.title || "镜头"}」，生成自动带一致性提示词`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "引用主体失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, readOnly, selected, centerWorld, invalidateBoard, markFreshNode, showNotice],
  );

  /**
   * Create the four multi-angle slot cards beside a character and wire
   * them in. Returns the slot data patch for the inspector to merge.
   */
  const createAngleSlots = useCallback(
    async (character: CanvasNode): Promise<Record<string, string>> => {
      if (activeBoardId == null) return {};
      const patch: Record<string, string> = {};
      const missing = SLOT_DEFS.filter((slot) => {
        const id = Number(character.data[slot.key]);
        return !(Number.isFinite(id) && id > 0 && nodeById.has(id));
      });
      let row = 0;
      for (const slot of missing) {
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: `${character.title || "人物"} · ${slot.label}`,
          x: Math.round(character.x + character.w + 64 + (row % 2) * 300),
          y: Math.round(character.y + Math.floor(row / 2) * 370),
          w: 264,
          h: 330,
          color: "violet",
          data: {
            caption: `${slot.label}资产槽：${slot.hint}`,
            category: slot.key === "slotExpressions" ? "表情" : "参考图",
          },
        });
        patch[slot.key] = String(node.id);
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: character.id,
          label: slot.label,
        });
        row += 1;
      }
      if (missing.length > 0) {
        await api.updateNode({
          id: character.id,
          data: { ...character.data, ...patch },
        });
        invalidateBoard();
        showNotice(
          `多角度资产槽已建好（${missing.map((m) => m.label).join("、")}），把对应图片上传到槽位卡上`,
        );
      } else {
        showNotice("四个资产槽都已经有了");
      }
      return patch;
    },
    [activeBoardId, nodeById, invalidateBoard, showNotice],
  );


  /** True multi-angle generation: one referenced generation per
   *  chosen view （正/侧/背/俯视/表情集）, landing as titled cards and
   *  filling the character's angle slots when they exist. Runs on the
   *  shared generation queue. */
  const runMultiAngle = useCallback(
    async (source: CanvasNode, angleKeys: string[]) => {
      const defs = ANGLE_DEFS.filter((d) => angleKeys.includes(d.key));
      if (defs.length === 0) return;
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完再生成多角度");
        return;
      }
      const reference = await referencePayloadFor(referenceNodeFor(source, nodes, edges));
      const results = await runGenerationQueue(
        "多角度生成",
        defs.map((def) => ({
          key: `angle-${def.key}`,
          nodeId: source.id,
          title: `${source.title || "主体"} · ${def.label}`,
          instruction: def.instruction,
          orientation: def.key === "expressions" ? "square" as const : "portrait" as const,
          titleOverride: `${source.title || "主体"} · ${def.label}`,
          reference,
        })),
      );
      const slotPatch: Record<string, string> = {};
      for (const def of defs) {
        const nodeId = results.get(`angle-${def.key}`);
        if (def.slot && nodeId != null) slotPatch[def.slot] = String(nodeId);
      }
      if (Object.keys(slotPatch).length > 0 && (source.kind === "character" || source.kind === "subject")) {
        await api.updateNode({ id: source.id, data: { ...source.data, ...slotPatch } }).catch(() => undefined);
        invalidateBoard();
      }
      logClient("多角度生成", `${source.title || "主体"}：${defs.map((d) => d.label).join("/")}，成功 ${results.size}/${defs.length}${reference ? "，带参考图" : ""}`);
      showNotice(
        batchCancelRef.current
          ? `多角度已取消，完成 ${results.size}/${defs.length}`
          : results.size < defs.length
            ? `多角度完成，${defs.length - results.size} 个角度失败可在队列里重试`
            : `多角度生成好了：${defs.map((d) => d.label).join("、")}已落到画布${reference ? "（带参考图）" : ""}`,
      );
    },
    [batchGen, nodes, edges, invalidateBoard, logClient, showNotice, runGenerationQueue],
  );

  const createFrameAround = useCallback(
    (targets: CanvasNode[]) => {
      if (activeBoardId == null) return;
      const cards = targets.filter((n) => n.kind !== "frame");
      if (cards.length === 0) {
        addNode("frame");
        return;
      }
      const pad = 40;
      const minX = Math.min(...cards.map((n) => n.x)) - pad;
      const minY = Math.min(...cards.map((n) => n.y)) - pad - 28;
      const maxX = Math.max(...cards.map((n) => n.x + n.w)) + pad;
      const maxY = Math.max(...cards.map((n) => n.y + n.h)) + pad;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      createNode.mutate({
        boardId: activeBoardId,
        kind: "frame",
        title: `分组 ${frameCount + 1}`,
        x: Math.round(minX),
        y: Math.round(minY),
        w: Math.round(clamp(maxX - minX, 320, 3000)),
        h: Math.round(clamp(maxY - minY, 240, 3000)),
        color: "blue",
        data: {},
        z: 0,
      });
      showNotice(`已把 ${cards.length} 张卡框成一组，拖分组框整组移动`);
    },
    [activeBoardId, addNode, createNode, nodes, showNotice],
  );

  const addCommentFor = useCallback(
    async (target: CanvasNode) => {
      if (activeBoardId == null) return;
      try {
        const meta = KIND_META.comment;
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "comment",
          title: `批注：${target.title || KIND_META[target.kind].label}`.slice(0, 80),
          x: Math.round(target.x + target.w + 40),
          y: Math.round(target.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: { status: "open" },
        });
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: target.id,
          label: "批注",
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        revealSpot(node.x, node.y, node.w, node.h);
        invalidateBoard();
        showNotice("批注卡已连到这张卡，写下修改意见吧");
      } catch {
        showNotice("加批注失败，请再试一次");
      }
    },
    [activeBoardId, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  const groupScopeOf = useCallback(
    (frame: CanvasNode): ExportScope => {
      const members = frameMembers(frame, nodes);
      const ids = new Set([frame.id, ...members.map((m) => m.id)]);
      return {
        nodes: [frame, ...members],
        edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
        label: sanitizeFileBase(frame.title || "分组", "分组"),
      };
    },
    [nodes, edges],
  );

  const alignSelection = useCallback(
    (mode: AlignMode) => {
      const picked = selectedNodes.filter((n) => n.kind !== "frame");
      const cards = picked.filter((n) => !isLayerLocked(n));
      const skippedLocked = picked.length - cards.length;
      if (cards.length < 2) {
        if (skippedLocked > 0) {
          showNotice("锁定卡不参与对齐，先解锁或多选几张未锁定的卡");
        }
        return;
      }
      if ((mode === "distribute-x" || mode === "distribute-y") && cards.length < 3) {
        showNotice(mode === "distribute-x" ? "横向分布至少选 3 张卡" : "纵向分布至少选 3 张卡");
        return;
      }
      const updates = alignCards(cards, mode, 24);
      setOverrides((prev) => {
        const next = { ...prev };
        for (const u of updates) {
          const n = nodeById.get(u.id);
          if (n) next[u.id] = { x: u.x, y: u.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({ updates });
      const labels: Record<AlignMode, string> = {
        left: "已左对齐", "center-x": "已水平居中对齐", right: "已右对齐",
        top: "已顶对齐", "middle-y": "已垂直居中对齐", bottom: "已底对齐",
        "distribute-x": "已横向等距分布", "distribute-y": "已纵向等距分布",
        "row-gap": "已横排等距排列（间距 24）", "column-gap": "已竖排等距排列（间距 24）",
      };
      showNotice(labels[mode] + (skippedLocked > 0 ? `；${skippedLocked} 张锁定卡没动` : ""));
    },
    [selectedNodes, nodeById, batchUpdateNodes, showNotice],
  );

  // ---- Keyboard shortcuts (Figma-style) ----------------------------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target != null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setShowSearch((v) => !v);
        return;
      }
      if (e.code === "Space" && !typing) {
        e.preventDefault();
        if (!e.repeat) {
          spaceDownRef.current = true;
          setSpaceDown(true);
        }
        return;
      }
      if (e.key === "Escape") {
        if (showShortcuts) setShowShortcuts(false);
        else if (textToolArmed) setTextToolArmed(false);
        else if (showSearch) setShowSearch(false);
        else if (showGuide) finishGuide();
        else if (previewId != null) setPreviewId(null);
        else if (contextMenu) setContextMenu(null);
        else if (showHistory) setShowHistory(false);
        else if (showAiChat) setShowAiChat(false);
        else if (openPanel) setOpenPanel(null);
        else if (
          showBookmarks ||
          showShapeMenu ||
          showBoards ||
          showExportMenu ||
          showTopMore ||
          showMoreTools ||
          showBatchMore ||
          showBatchAlign
        )
          closeMenus();
        else if (showTemplates) setShowTemplates(false);
        else if (showTimeline) setShowTimeline(false);
        else if (showLayers) setShowLayers(false);
        else if (showAssets) setShowAssets(false);
        else if (showHelp) setShowHelp(false);
        else if (handTool) setHandTool(false);
        else {
          setConnectFromId(null);
          setSelectedId(null);
          setSelectedEdgeId(null);
        }
        return;
      }
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "Tab" && !typing && previewId == null && nodes.length > 0) {
        e.preventDefault();
        const sorted = [...nodes].sort((a, b) => a.z - b.z || a.id - b.id);
        const cur = sorted.findIndex((n) => n.id === selectedId);
        const next = e.shiftKey
          ? sorted[(cur <= 0 ? sorted.length : cur) - 1]
          : sorted[(cur + 1) % sorted.length];
        if (next) {
          setSelectedId(next.id);
          setSelectedEdgeId(null);
          revealSpot(next.x, next.y, next.w, next.h);
          showNotice(`已选「${next.title || KIND_META[next.kind].label}」，回车打开属性，方向键移动`);
        }
        return;
      }
      if (e.key === "Enter" && !typing && selectedId != null && previewId == null) {
        e.preventDefault();
        setOpenPanel({ kind: "inspector", nodeId: selectedId });
        return;
      }
      if (typing || previewId != null) return;
      if (
        readOnly &&
        !["+", "=", "-", "0"].includes(e.key)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && key === "c") {
        const textSel = window.getSelection()?.toString() ?? "";
        if (!textSel && copySelectionToClipboard()) {
          e.preventDefault();
          showNotice(`已复制 ${selectedIds.length} 张卡，Ctrl+V 粘贴`);
        }
      } else if (mod && key === "v") {
        if (clipboardRef.current) {
          e.preventDefault();
          pasteClipboard();
        }
      } else if (mod && key === "d") {
        e.preventDefault();
        duplicateSelection();
      } else if (mod && key === "a") {
        e.preventDefault();
        setSelection(nodes.map((n) => n.id));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedEdgeId != null) {
          e.preventDefault();
          deleteEdge.mutate(selectedEdgeId);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (key === "v" && !mod && !readOnly) {
        setHandTool(false);
        setTextToolArmed(false);
        setConnectFromId(null);
      } else if (key === "h" && !mod && !readOnly) {
        const next = !handTool;
        setHandTool(next);
        if (next) {
          setTextToolArmed(false);
          setConnectFromId(null);
          showNotice("抓手模式：按住任意位置拖动画布，按 V 回到选择");
        }
      } else if (key === "t" && !mod && !readOnly) {
        setHandTool(false);
        setTextToolArmed(true);
      } else if (key === "f" && !mod && selectedNodes.length > 0) {
        createFrameAround(selectedNodes);
      } else if (e.key === "+" || e.key === "=") {
        zoomStep(1.25);
      } else if (e.key === "-") {
        zoomStep(1 / 1.25);
      } else if (e.key === "0") {
        fitAll();
      } else if (e.key.startsWith("Arrow") && selectedNodes.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const dragSet = new Set(selectedIds);
        for (const n of selectedNodes) {
          if (n.kind === "frame") {
            for (const m of frameMembers(n, nodes)) dragSet.add(m.id);
          }
        }
        const updates = [...dragSet].flatMap((id) => {
          const n = nodeById.get(id);
          return n && !isLayerLocked(n)
            ? [{ id, x: n.x + dx, y: n.y + dy }]
            : [];
        });
        if (updates.length === 0) {
          showNotice("卡片已锁定，点顶栏锁图标解锁后再移动");
          return;
        }
        setOverrides((prev) => {
          const next = { ...prev };
          for (const u of updates) {
            const n = nodeById.get(u.id);
            if (n) next[u.id] = { x: u.x, y: u.y, w: n.w, h: n.h };
          }
          return next;
        });
        batchUpdateNodes.mutate({ updates });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceDownRef.current = false;
        setSpaceDown(false);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const pasted = Array.from(e.clipboardData?.files ?? []).filter(
        (f) => classifyImportFile(f.name, f.type) != null,
      );
      if (pasted.length > 0) {
        e.preventDefault();
        void importFiles(pasted);
      }
    };
    const onBlur = () => {
      spaceDownRef.current = false;
      setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("paste", onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    previewId, contextMenu, showHistory, showSearch, showGuide, finishGuide,
    showBookmarks, showShapeMenu, showBoards, showExportMenu, showTopMore,
    showMoreTools, showBatchMore, showBatchAlign, showTimeline, showLayers,
    showAssets, showHelp, showTemplates, closeMenus, showAiChat, showShortcuts, selectedId, nodes, revealSpot,
    textToolArmed, readOnly, handTool, setHandTool,
    openPanel,
    selectedIds, selectedEdgeId,
    selectedNodes, nodes, nodeById, undo, redo, copySelectionToClipboard,
    pasteClipboard, duplicateSelection, deleteSelection, createFrameAround,
    zoomStep, fitAll, batchUpdateNodes, deleteEdge, setSelection,
    setSelectedId, showNotice,
  ]);

  const edgePath = (edge: CanvasEdge) => {
    const a = nodeById.get(edge.fromId);
    const b = nodeById.get(edge.toId);
    if (!a || !b) return null;
    const aCx = a.x + a.w / 2;
    const bCx = b.x + b.w / 2;
    const forward = bCx >= aCx;
    const x1 = forward ? a.x + a.w : a.x;
    const y1 = a.y + a.h / 2;
    const x2 = forward ? b.x : b.x + b.w;
    const y2 = b.y + b.h / 2;
    const bend = Math.max(50, Math.abs(x2 - x1) / 2);
    const dir = forward ? 1 : -1;
    return {
      d: `M ${x1} ${y1} C ${x1 + bend * dir} ${y1}, ${x2 - bend * dir} ${y2}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
      x2,
      y2,
      dir,
    };
  };

  const selectedEdge =
    selectedEdgeId != null
      ? (edges.find((e) => e.id === selectedEdgeId) ?? null)
      : null;
  useEffect(() => {
    if (selectedEdge) {
      setEdgeLabelDraft(
        edgeDisplayLabel(
          selectedEdge,
          nodeById.get(selectedEdge.fromId),
          nodeById.get(selectedEdge.toId),
        ),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEdgeId]);
  const selectedEdgeGeom = selectedEdge ? edgePath(selectedEdge) : null;
  const connectFrom =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const connectPreview = (() => {
    if (!connectFrom || !pointerWorld) return null;
    const x1 = connectFrom.x + connectFrom.w;
    const y1 = connectFrom.y + connectFrom.h / 2;
    const x2 = pointerWorld.x;
    const y2 = pointerWorld.y;
    const bend = Math.max(44, Math.abs(x2 - x1) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
      x2,
      y2,
    };
  })();

  // Viewport culling: with many cards, off-screen cards/edges are not
  // rendered at all (selected/dragging/connecting always stay).
  const cullMargin = smoothMode ? 220 : nodes.length > 160 ? 260 : 480;
  const visibleRect = {
    x1: -viewport.x / viewport.k - cullMargin,
    y1: -viewport.y / viewport.k - cullMargin,
    x2: (canvasSize.w - viewport.x) / viewport.k + cullMargin,
    y2: (canvasSize.h - viewport.y) / viewport.k + cullMargin,
  };
  const culling = nodes.length > (smoothMode ? 12 : 24);
  const nodeVisible = (n: CanvasNode) =>
    !culling ||
    selectedIds.includes(n.id) ||
    n.id === draggingId ||
    n.id === connectFromId ||
    n.id === highlightId ||
    (n.x + n.w >= visibleRect.x1 &&
      n.x <= visibleRect.x2 &&
      n.y + n.h >= visibleRect.y1 &&
      n.y <= visibleRect.y2);
  const visibleNodes = nodes.filter((n) => !isHidden(n)).filter(nodeVisible);
  const perfNow = perfAssessment({
    nodeCount: nodes.length,
    imageCount: nodes.filter((n) => hasCardImage(n)).length,
    visibleCount: visibleNodes.length,
    heapUsedMb: (() => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return mem ? mem.usedJSHeapSize / 1048576 : null;
    })(),
    heapLimitMb: (() => {
      const mem = (performance as unknown as { memory?: { jsHeapSizeLimit: number } }).memory;
      return mem ? mem.jsHeapSizeLimit / 1048576 : null;
    })(),
    deviceMemoryGb: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null,
  });
  useEffect(() => {
    if (activeBoardId == null || opening || perfNow.level !== "high") return;
    if (perfHintBoardRef.current === activeBoardId) return;
    perfHintBoardRef.current = activeBoardId;
    if (!smoothMode) {
      showNotice("这个画布卡和图片很多，开启流畅模式会更跟手", {
        kind: "info",
        actionLabel: "开启流畅模式",
        onAction: () => toggleSmoothMode(true),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, opening, perfNow.level]);
  const visibleEdges = edges.filter((edge) => {
    const ha = nodeById.get(edge.fromId);
    const hb = nodeById.get(edge.toId);
    if ((ha && isHidden(ha)) || (hb && isHidden(hb))) return false;
    if (!culling) return true;
    const a = nodeById.get(edge.fromId);
    const b = nodeById.get(edge.toId);
    return (a != null && nodeVisible(a)) || (b != null && nodeVisible(b));
  });

  const toolbarBtn =
    "tool-rail-btn icon-lift relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]";

  // Jimeng edge "+" : insert a new card between the two ends of a
  // connection — the old edge is replaced by two edges through it.
  const insertOnEdge = async (edge: CanvasEdge, kind: Kind) => {
    if (activeBoardId == null || readOnly) return;
    const g = edgePath(edge);
    if (!g) return;
    setEdgeInsertId(null);
    const meta = KIND_META[kind];
    try {
      const { node: created } = await api.createNode({
        boardId: activeBoardId,
        kind,
        title: meta.defaultTitle,
        x: Math.round(g.midX - meta.w / 2),
        y: Math.round(g.midY - meta.h / 2),
        w: meta.w,
        h: meta.h,
        color: meta.color,
        data: { ...(meta.defaultData ?? {}) },
      });
      await api.deleteEdge({ id: edge.id });
      await api.createEdge({
        boardId: activeBoardId,
        fromId: edge.fromId,
        toId: created.id,
        label: edge.label ?? "",
      });
      await api.createEdge({
        boardId: activeBoardId,
        fromId: created.id,
        toId: edge.toId,
        label: "",
      });
      setSelectedId(created.id);
      setSelectedEdgeId(null);
      markFreshNode(created.id);
      invalidateBoard();
      showNotice(`已在连线中间插入${meta.label}卡`);
    } catch {
      showNotice("插入失败，请再试一次", { kind: "error" });
      invalidateBoard();
    }
  };

  const renderInspector = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
        <Inspector
          key={node.id}
          leaving={inspectorPresence.leaving}
          node={node}
          linkedCharacters={
            node.kind === "shot"
              ? linkedCharactersOf(node.id)
              : []
          }
          linkedPrompts={
            node.kind === "shot"
              ? linkedPromptsOf(node.id)
              : []
          }
          linkedAudio={node.kind === "shot" ? linkedAudioOf(node.id) : []}
          onToggleShotLink={(target) => void toggleShotLink(node, target)}
          onVideoPack={() => void exportVideoPack(node)}
          onOpenUiDesign={() => setUiEditorId(node.id)}
          onPickLottie={() => pickLottieFor(node.id)}
          memberCount={
            node.kind === "frame"
              ? frameMembers(node, nodes).length
              : 0
          }
          width={inspectorWidth}
          onWidthChange={setInspectorWidth}
          registerFlush={registerInspectorFlush}
          onClose={() => setOpenPanel(null)}
          onSave={async (patch) => {
            const known = lastSavedUpdatedAtRef.current.get(node.id);
            const expectedUpdatedAt =
              known && Date.parse(known) > Date.parse(node.updatedAt)
                ? known
                : node.updatedAt;
            await updateNode.mutateAsync({
              id: node.id,
              expectedUpdatedAt,
              ...patch,
              ...(node.kind === "text"
                ? {
                    h: measureTextHeight(
                      patch.data.text ?? "",
                      node.w,
                      textStyleOf(patch.data),
                    ),
                  }
                : {}),
            });
          }}
          invalidate={invalidateBoard}
          showNotice={showNotice}
          onSelectNode={(id) => setSelectedId(id)}
          allNodes={nodes}
          onCreateAngleSlots={() => createAngleSlots(node)}
          focusSection={
            inspectorFocus?.nodeId === node.id ? inspectorFocus : null
          }
        />
    );
  };

  // Generate panel: only after the top-bar 生成 icon is tapped.
  const renderGeneratePanel = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
      <GeneratePanel
        key={node.id}
        leaving={generatePresence.leaving}
        node={node}
        generating={generatingId === node.id}
        onClose={() => setOpenPanel(null)}
        flushBefore={flushInspector}
        invalidate={invalidateBoard}
        showNotice={showNotice}
        referenceNode={referenceNodeFor(node, nodes, edges)}
        onGenerateFromCard={(instruction, orientation, useReference) => {
          void (async () => {
            generateFromCard.mutate({
              sourceNodeId: node.id,
              instruction,
              orientation,
              reference: useReference
                ? await referencePayloadFor(referenceNodeFor(node, nodes, edges))
                : undefined,
            });
          })();
        }}
        onOpenVariants={(instruction) => {
          setVariantInstruction(instruction);
          setVariantNodeId(node.id);
        }}
        onSelectNode={(id) => setSelectedId(id)}
      />
    );
  };

  // 与 AI 对话 composer: opens from the capsule / card top bar and
  // senses the current selection as reference chips, live.
  const renderAiChat = () => (
    <AiChatComposer
      leaving={aiPresence.leaving}
      boardId={activeBoardId}
      refs={selectedImageRefs}
      singleNode={selectedIds.length <= 1 ? selected : null}
      readOnly={readOnly}
      onClose={() => setShowAiChat(false)}
      flushBefore={flushInspector}
      invalidate={invalidateBoard}
      showNotice={showNotice}
      onSelectNode={(id) => setSelectedId(id)}
    />
  );

  return (
    <div
      data-app-mounted="true"
      className="app-shell relative flex overflow-hidden bg-[var(--bg)] text-[var(--text)]"
    >
      {/* Asset column (Jimeng 资产管理): a separate docked column
          left of the canvas — never floating over it. Opening it
          shrinks the canvas area; closing returns full width.
          On phones it takes the whole screen and tapping a card
          closes it before flying there. */}
      {showLayers && (
        <LayersPanel
          nodes={[...layerOrder()].reverse()}
          selectedId={selectedId}
          card={selectedIds.length <= 1 ? selected : null}
          activeLayerId={activeLayerId}
          onActiveLayer={setActiveLayerId}
          onPatchBuiltin={patchBuiltinLayer}
          onPatchOverlay={patchOverlayLayer}
          onAddOverlay={addOverlayLayer}
          onDeleteOverlay={deleteOverlayLayer}
          onDuplicateOverlay={duplicateOverlayLayer}
          onReorderCardLayers={reorderCardLayers}
          onSaveCardText={(node, dataPatch, title) =>
            saveCardLayerData(node, dataPatch, title != null ? { title } : undefined)
          }
          onPickImage={(node) => pickImageFor(node.id)}
          onCutout={(node) => openPngExport(node.id, "transparent")}
          onEditImageText={(node) => openImageEditor(node.id, "text")}
          readOnly={readOnly}
          onSelect={(n) => {
            if (window.innerWidth < 640) {
              setShowLayers(false);
              window.setTimeout(() => focusNode(n), 230);
            } else focusNode(n);
          }}
          onToggleHidden={(n) => toggleHidden(n)}
          onToggleLock={(n) => toggleLayerLock(n)}
          onReorder={(topFirst) => reorderLayersTopFirst(topFirst)}
          onMove={(n, dir) => moveLayer(n, dir === -1 ? "up" : "down")}
          onClose={() => setShowLayers(false)}
        />
      )}
      {assetsPresence.mounted &&
        (assetsTab === "subjects" ? (
          <SubjectPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            readOnly={readOnly}
            selectedShotTitle={
              selected?.kind === "shot" ? selected.title || "未命名镜头" : null
            }
            onInsert={(id) => void insertFromLibrary(id)}
            onInsertAndLink={(id) => void insertSubjectAndLink(id)}
            onCreateSubject={() => {
              if (window.innerWidth < 640) setShowAssets(false);
              if (!readOnly) addNode("subject");
            }}
            onClose={() => setShowAssets(false)}
          />
        ) : assetsTab === "list" ? (
          <AssetList
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            nodes={nodes}
            boardId={activeBoardId}
            searchNav={cardSearchNav}
            onSearchNavChange={setCardSearchNav}
            onSearchNavStep={stepCardSearch}
            onFocus={(n) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => focusNode(n), 230);
              } else {
                focusNode(n);
              }
            }}
            onClose={() => setShowAssets(false)}
            onPreview={(n) => {
              if (window.innerWidth < 640) setShowAssets(false);
              setPreviewId(n.id);
            }}
            onToggleFavorite={(n) => toggleFavorite([n])}
            onToggleHidden={(n) => toggleHidden(n)}
            onCreateCharacter={() => {
              setShowAssets(false);
              if (!readOnly) addNode("character");
            }}
          />
        ) : (
          <LibraryPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            activeBoardId={activeBoardId}
            readOnly={readOnly}
            onInsert={(id) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => void insertFromLibrary(id), 230);
              } else {
                void insertFromLibrary(id);
              }
            }}
            onClose={() => setShowAssets(false)}
          />
        ))}
      {/* Canvas area: chrome floats above it (top bar / left rail /
          on-demand right panels / zoom / AI capsule). */}
      <main className="relative min-w-0 flex-1">
        <div
          ref={canvasRef}
          role="application"
          aria-label="无限画布：选择工具拖空白框选，抓手工具或按住空格拖动画布，滚轮或双指缩放，拖动卡片移动位置"
          className={`canvas-dots no-touch-action absolute inset-0 select-none ${panning ? "cursor-grabbing" : connectFromId != null || textToolArmed ? "cursor-crosshair" : handTool || spaceDown ? "cursor-grab" : "cursor-default"}`}
          style={{
            backgroundSize: `${26 * viewport.k}px ${26 * viewport.k}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
          }}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes("application/x-canvas-library") ||
              e.dataTransfer.types.includes("Files")
            ) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            const dropped = Array.from(e.dataTransfer.files ?? []);
            const hasItems = Array.from(e.dataTransfer.items ?? []).some(
              (it) => it.kind === "file",
            );
            if ((dropped.length > 0 || hasItems) && !readOnly) {
              e.preventDefault();
              const spot = screenToWorld(e.clientX, e.clientY);
              // Folder drop: walk directory entries when the browser
              // exposes them; plain multi-file drops use files[].
              void collectDroppedFiles(e.dataTransfer).then((files) =>
                importFiles(files.length > 0 ? files : dropped, spot),
              );
              return;
            }
            const raw = e.dataTransfer.getData("application/x-canvas-library");
            if (!raw) return;
            e.preventDefault();
            const id = Number(raw);
            if (Number.isFinite(id) && id > 0) {
              void insertFromLibrary(id, screenToWorld(e.clientX, e.clientY));
            }
          }}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onDoubleClick={(e) => {
            if (readOnly || handToolRef.current) return;
            const w = screenToWorld(e.clientX, e.clientY);
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              worldX: w.x,
              worldY: w.y,
              nodeId: null,
              edgeId: null,
              createOnly: true,
            });
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (readOnly) return;
            const w = screenToWorld(e.clientX, e.clientY);
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              worldX: w.x,
              worldY: w.y,
              nodeId: null,
              edgeId: null,
              createOnly: false,
            });
          }}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.k})`,
              transformOrigin: "0 0",
            }}
          >
            {/* Edges */}
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width={1}
              height={1}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="edge-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--edge)" />
                </marker>
              </defs>
              {visibleEdges.map((edge) => {
                const g = edgePath(edge);
                if (!g) return null;
                const isSel = edge.id === selectedEdgeId;
                return (
                  <g key={edge.id}>
                    <path
                      d={g.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18 / viewport.k}
                      className="pointer-events-auto cursor-pointer"
                      onPointerDown={(e) => {
                        if (
                          handToolRef.current ||
                          spaceDownRef.current ||
                          e.button === 1
                        )
                          return; // bubble to canvas: pan, don't select
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const w = screenToWorld(e.clientX, e.clientY);
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          worldX: w.x,
                          worldY: w.y,
                          nodeId: null,
                          edgeId: edge.id,
                          createOnly: false,
                        });
                      }}
                    />
                    <path
                      d={g.d}
                      fill="none"
                      stroke={isSel ? "var(--accent)" : "var(--edge)"}
                      strokeWidth={(isSel ? 2.4 : 1.6) / Math.sqrt(viewport.k)}
                      strokeDasharray={isSel ? "6 6" : undefined}
                      pathLength={edge.id === freshEdgeId ? 1 : undefined}
                      className={
                        isSel
                          ? "edge-flow"
                          : edge.id === freshEdgeId
                            ? "edge-draw"
                            : undefined
                      }
                      markerEnd="url(#edge-arrow)"
                    />
                  </g>
                );
              })}
              {connectPreview && (
                <g>
                  <path
                    d={connectPreview.d}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2 / Math.sqrt(viewport.k)}
                    strokeDasharray="6 6"
                    className="edge-flow"
                  />
                  <circle
                    cx={connectPreview.x2}
                    cy={connectPreview.y2}
                    r={5 / viewport.k}
                    fill="var(--surface)"
                    stroke="var(--accent)"
                    strokeWidth={2 / viewport.k}
                  />
                </g>
              )}
            </svg>

            {/* Edge relation labels */}
            {visibleEdges.map((edge) => {
              const g = edgePath(edge);
              if (!g || edge.id === selectedEdgeId) return null;
              const label = edgeDisplayLabel(
                edge,
                nodeById.get(edge.fromId),
                nodeById.get(edge.toId),
              );
              if (!label) return null;
              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  aria-label={`连线标签：${label}，点击编辑`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    setSelectedEdgeId(edge.id);
                    setSelectedId(null);
                  }}
                  className="absolute whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--dim)] shadow-sm"
                  style={{
                    zIndex: 150000,
                    left: g.midX,
                    top: g.midY,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                  }}
                >
                  {label}
                </button>
              );
            })}

            {/* Edge "+" insert (Jimeng): on the selected edge or an
                edge touching the selected card, a plus at the
                midpoint inserts a new card between the two ends. */}
            {!readOnly &&
              visibleEdges.map((edge) => {
                const active =
                  edge.id === selectedEdgeId ||
                  edge.fromId === selectedId ||
                  edge.toId === selectedId;
                if (!active) return null;
                const g = edgePath(edge);
                if (!g) return null;
                const label = edgeDisplayLabel(
                  edge,
                  nodeById.get(edge.fromId),
                  nodeById.get(edge.toId),
                );
                const counter = clamp(1 / viewport.k, 0.4, 3.5);
                return (
                  <div
                    key={`insert-${edge.id}`}
                    className="absolute"
                    style={{
                      zIndex: 300000,
                      left: g.midX,
                      top: g.midY + (label ? 20 / viewport.k : 0),
                      transform: `translate(-50%, -50%) scale(${counter})`,
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="在连线中间插入新卡片"
                      aria-expanded={edgeInsertId === edge.id}
                      title="在连线中间插入新卡"
                      onClick={() =>
                        setEdgeInsertId((cur) =>
                          cur === edge.id ? null : edge.id,
                        )
                      }
                      className="flex h-6 w-6 min-h-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] shadow-md hover:text-[var(--accent)]"
                    >
                      <Plus size={14} />
                    </button>
                    {edgeInsertId === edge.id && (
                      <div
                        role="menu"
                        aria-label="插入卡片类型"
                        className="dark-menu menu-in absolute left-1/2 top-full z-40 mt-1.5 w-40 rounded-2xl p-1.5"
                        style={{ transformOrigin: "50% 0", marginLeft: -80 }}
                      >
                        {(
                          [
                            ["prompt", "提示词卡"],
                            ["shot", "镜头卡"],
                            ["image", "参考图卡"],
                            ["note", "便签卡"],
                          ] as [Kind, string][]
                        ).map(([kind, label2]) => (
                          <MenuItem
                            key={kind}
                            type="button"
                            role="menuitem"
                            aria-label={`插入${label2}到连线中间`}
                            
                            onClick={() => void insertOnEdge(edge, kind)}
                          >
                            {KIND_META[kind].icon} {label2}
                          </MenuItem>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Alignment snap guides (Figma pink) + spacing labels */}
            {snapGuides.x != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  left: snapGuides.x,
                  top: -100000,
                  width: 1.5 / viewport.k,
                  height: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.y != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  top: snapGuides.y,
                  left: -100000,
                  height: 1.5 / viewport.k,
                  width: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.x != null && snapGuides.labelX && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.x,
                  top: snapGuides.atY,
                  transform: `translate(-50%, -160%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelX}
              </div>
            )}
            {snapGuides.y != null && snapGuides.labelY && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.atX,
                  top: snapGuides.y,
                  transform: `translate(12%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelY}
              </div>
            )}
            {/* Live gap measurements to nearest neighbours */}
            {snapGuides.measures.map((m, i) => (
              <div key={i} aria-hidden="true" className="pointer-events-none absolute" style={{ zIndex: 290000, left: 0, top: 0 }}>
                <div
                  className="absolute"
                  style={m.vertical
                    ? { left: m.x1, top: Math.min(m.y1, m.y2), width: 1.2 / viewport.k, height: Math.abs(m.y2 - m.y1), background: "#ff2e7e", opacity: 0.85 }
                    : { left: Math.min(m.x1, m.x2), top: m.y1, height: 1.2 / viewport.k, width: Math.abs(m.x2 - m.x1), background: "#ff2e7e", opacity: 0.85 }}
                />
                <div
                  className="absolute whitespace-nowrap rounded-md font-semibold text-white"
                  style={{
                    left: (m.x1 + m.x2) / 2,
                    top: (m.y1 + m.y2) / 2,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                    background: "#ff2e7e",
                    fontSize: 11,
                    lineHeight: 1.5,
                    padding: "0 6px",
                  }}
                >
                  {m.label}
                </div>
              </div>
            ))}

            {/* Marquee selection box */}
            {marquee && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-[4px]"
                style={{
                  zIndex: 290000,
                  left: Math.min(marquee.x1, marquee.x2),
                  top: Math.min(marquee.y1, marquee.y2),
                  width: Math.abs(marquee.x2 - marquee.x1),
                  height: Math.abs(marquee.y2 - marquee.y1),
                  border: `${1.2 / viewport.k}px solid var(--accent)`,
                  background: "var(--accent-soft)",
                }}
              />
            )}

            {selectedEdge && selectedEdgeGeom && (
              <form
                aria-label="编辑连线标签"
                onPointerDown={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  updateEdgeLabel.mutate({
                    id: selectedEdge.id,
                    label: edgeLabelDraft.trim(),
                  });
                }}
                className="glass-panel absolute flex items-center gap-1 rounded-full p-1"
                style={{
                  zIndex: 250000,
                  left: selectedEdgeGeom.midX,
                  top: selectedEdgeGeom.midY,
                  transform: `translate(-50%, -140%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                }}
              >
                <input
                  aria-label="连线标签文字"
                  value={edgeLabelDraft}
                  {...FIELDS.updateEdgeLabel.label}
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  placeholder="如：出场 / 参考图"
                  className="w-28 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:bg-[var(--surface)]"
                />
                <button
                  type="submit"
                  aria-label="保存连线标签"
                  className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                >
                  保存
                </button>
                <button
                  type="button"
                  aria-label="删除这条连线"
                  onClick={() => deleteEdge.mutate(selectedEdge.id)}
                  className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--surface-2)]"
                >
                  <Trash2 size={13} /> 删除
                </button>
              </form>
            )}

            {/* Nodes */}
            {[...visibleNodes]
              .sort(
                (a, b) =>
                  a.z + (isPinned(a) ? 100000 : 0) -
                  (b.z + (isPinned(b) ? 100000 : 0)),
              )
              .map((node, i) => (
                <NodeCard
                  key={node.id}
                  node={node}
                  selected={selectedIds.includes(node.id)}
                  primary={node.id === selectedId}
                  selectionCount={selectedIds.length}
                  highlighted={node.id === highlightId}
                  memberCount={
                    node.kind === "frame"
                      ? frameMembers(node, nodes).length
                      : 0
                  }
                  coverUrl={(() => {
                    const coverId = Number(node.data.coverNodeId);
                    if (!Number.isFinite(coverId) || coverId <= 0) return null;
                    const cover = nodeById.get(coverId);
                    return cover && hasCardImage(cover) ? (cover.thumbUrl ?? cover.imageUrl ?? null) : null;
                  })()}
                  slotCount={
                    node.kind === "character"
                      ? slotFilledCount(node, nodes)
                      : null
                  }
                  shotIndex={
                    node.kind === "shot"
                      ? sortedShots(nodes).findIndex((n) => n.id === node.id)
                      : null
                  }
                  connectSource={node.id === connectFromId}
                  connectTarget={connectFromId != null && connectFromId !== node.id}
                  viewportK={viewport.k}
                  viewportX={viewport.x}
                  viewportY={viewport.y}
                  canvasW={canvasSize.w}
                  canvasH={canvasSize.h}
                  dragging={node.id === draggingId}
                  layoutAnimating={layoutAnimating}
                  enterDelay={
                    node.id === freshNodeId
                      ? 0
                      : staggerBoardId != null && staggerBoardId === activeBoardId
                        ? Math.min(i * 35, 280)
                        : null
                  }
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onResizePointerDown={(e) => onResizePointerDown(e, node)}
                  onCopy={() => void copyNodePack(node)}
                  onDuplicate={() =>
                    void flushInspector().then(() =>
                      duplicateNode.mutate(node.id),
                    )
                  }
                  onConnect={() => {
                    setConnectFromId(node.id);
                    setSelectedId(node.id);
                    showNotice("再点一张卡片，就把它们连起来");
                  }}
                  onDelete={() => deleteNode.mutate(node.id)}
                  onToggleFavorite={() => toggleFavorite([node])}
                  onPreview={() => setPreviewId(node.id)}
                  onEditImage={(tab) => openImageEditor(node.id, tab)}
                  onExportPng={(mode) => openPngExport(node.id, mode)}
                  onMultiAngle={() => {
                    void flushInspector().then(() => setAngleNodeId(node.id));
                  }}
                  onToggleLock={() => toggleLock(node)}
                  onOpenUiDesign={() => setUiEditorId(node.id)}
                  onOpenPrototype={() => setPrototypeStartId(node.id)}
                  onOpenFrames={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "frames",
                      nonce: Date.now(),
                    });
                  }}
                  onOpenAnim={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "anim",
                      nonce: Date.now(),
                    });
                  }}
                  inspectorOpen={
                    openPanel?.kind === "inspector" &&
                    openPanel.nodeId === node.id
                  }
                  onToggleInspector={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "inspector" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "inspector", nodeId: node.id },
                    )
                  }
                  onExportGroup={() => void exportZip(groupScopeOf(node))}
                  onExportGroupPng={() =>
                    void exportCanvasPng(groupScopeOf(node))
                  }
                  onExportGroupMarkdown={() =>
                    exportMarkdown(groupScopeOf(node))
                  }
                  onDeleteGroupContents={() => {
                    const members = frameMembers(node, nodes);
                    deleteNodes.mutate([
                      node.id,
                      ...members.map((m) => m.id),
                    ]);
                  }}
                  onPickImage={() => pickImageFor(node.id)}
                  onRemoveImage={() => removeNodeImage.mutate(node.id)}
                  onSaveTemplate={() => void saveNodeTemplate(node)}
                  onTogglePin={() => togglePin([node])}
                  onLayerAction={(mode) => moveLayer(node, mode)}
                  onToggleLayerLock={() => toggleLayerLock(node)}
                  onShapeStyle={(patch) => updateShapeStyle(node, patch)}
                  activeLayerId={node.id === selectedId ? activeLayerId : null}
                  onSelectLayer={(layerId, openPanel) =>
                    selectCardLayer(node, layerId, openPanel)
                  }
                  onMoveOverlay={(layerId, x, y, w, h) =>
                    patchOverlayLayer(node, layerId, { x, y, w, h })
                  }
                  onPickAudio={() => pickAudioFor(node.id)}
                  onPickLottie={() => pickLottieFor(node.id)}
                  onExportLottie={() => void exportLottieCard(node)}
                  subjectRefUrls={
                    node.kind === "subject"
                      ? (node.data.refIds ?? "")
                          .split(",")
                          .map(Number)
                          .filter((v) => v > 0)
                          .map((id) => nodeById.get(id))
                          .filter((n): n is CanvasNode => n != null && hasCardImage(n))
                          .map((n) => n.thumbUrl ?? n.imageUrl ?? "")
                      : []
                  }
                  onExportWorkflow={() =>
                    void flushInspector().then((ok) => {
                      if (ok) exportWorkflow();
                      else showNotice("参数没保存成功，先在属性面板重试再导出");
                    })
                  }
                  readOnly={readOnly}
                  generating={generatingId === node.id}
                  onGenerate={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "generate" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "generate", nodeId: node.id },
                    )
                  }
                  editingText={editingTextId === node.id}
                  onCommitText={(text) => commitTextEdit(node, text)}
                  onTextStyle={(patch) => updateTextStyle(node, patch)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (handToolRef.current) return;
                    if (node.kind === "ui") {
                      setSelectedId(node.id);
                      setUiEditorId(node.id);
                    } else if (node.kind === "text" && !readOnly) {
                      setSelectedId(node.id);
                      setEditingTextId(node.id);
                    } else if (hasCardImage(node)) setPreviewId(node.id);
                    else {
                      setSelectedId(node.id);
                      if (!readOnly)
                        setOpenPanel({ kind: "inspector", nodeId: node.id });
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const w = screenToWorld(e.clientX, e.clientY);
                    if (!selectedIds.includes(node.id)) {
                      setSelectedId(node.id);
                    } else {
                      setSelectedIdState(node.id);
                    }
                    setSelectedEdgeId(null);
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      worldX: w.x,
                      worldY: w.y,
                      nodeId: node.id,
                      edgeId: null,
                      createOnly: false,
                    });
                  }}
                />
              ))}
            {/* Multi-selection top bar: same dark capsule as the
                single-card bar, floating above the selection's
                bounding box and following it (edge avoidance like
                the single bar). 批量出图 / 批量导出 / 分组 / 对齐 /
                删除直达，复制、收藏、置顶收进「更多」。 */}
            {!readOnly &&
              selectedIds.length > 1 &&
              selectedNodes.length > 1 &&
              (() => {
                const minX = Math.min(...selectedNodes.map((n) => n.x));
                const minY = Math.min(...selectedNodes.map((n) => n.y));
                const maxX = Math.max(
                  ...selectedNodes.map((n) => n.x + n.w),
                );
                const maxY = Math.max(
                  ...selectedNodes.map((n) => n.y + n.h),
                );
                const k = viewport.k;
                const counter = clamp(1 / k, 0.4, 3.5);
                const cx = (minX + maxX) / 2;
                const screenCx = cx * k + viewport.x;
                const half = Math.min(190, Math.max(0, (canvasSize.w - 80) / 2));
                const shift =
                  clamp(
                    screenCx,
                    half + 72,
                    Math.max(half + 72, canvasSize.w - half - 8),
                  ) - screenCx;
                const flipped =
                  minY * k + viewport.y < 72 &&
                  maxY * k + viewport.y < canvasSize.h - 64;
                const menuCls = `dark-menu menu-panel absolute right-0 z-30 whitespace-normal ${
                  flipped
                    ? "menu-up-in bottom-full mb-1.5"
                    : "menu-in top-full mt-1.5"
                }`;
                const menuStyle = {
                  width: 224,
                  // Tall menus (align has 10 items) must stay on a
                  // phone screen: cap height and scroll inside.
                  maxHeight: "min(70vh, 520px)",
                  overflowY: "auto",
                  transformOrigin: flipped ? "100% 100%" : "100% 0",
                } as CSSProperties;
                return (
                  <div
                    className="absolute"
                    style={{
                      zIndex: 250000,
                      left: cx,
                      top: flipped ? maxY : minY,
                      transform: `translateX(calc(-50% + ${shift / k}px)) translateY(${
                        flipped
                          ? `${10 / clamp(k, 0.35, 2.5)}px`
                          : `calc(-100% - ${12 / clamp(k, 0.35, 2.5)}px)`
                      }) scale(${counter})`,
                      transformOrigin: flipped ? "50% 0" : "50% 100%",
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                  >
                    <div
                      ref={batchBarRef}
                      data-popup
                      role="toolbar"
                      aria-label="批量操作"
                      className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-2xl p-1"
                      style={{ maxWidth: (canvasSize.w - 80) / (k * counter) }}
                    >
                      <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
                        <span className="shrink-0 px-2 text-xs font-medium text-white/60">
                          已选 {selectedIds.length} 张
                        </span>
                        {selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量出图所选卡片"
                            title="批量出图"
                            iconOnly
                            onClick={() =>
                              void runBatchGenerate(selectedNodes)
                            }
                          >
                            <Sparkles size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出透明 PNG 打包 ZIP"
                            title="批量导出透明 PNG（ZIP）"
                            iconOnly
                            onClick={() =>
                              void exportTransparentZip(selectedNodes)
                            }
                          >
                            <Download size={16} />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出动态表情包 GIF 打包 ZIP"
                            title="批量动态表情包（每张按自己的动画导出 GIF，没设的按弹跳）"
                            iconOnly
                            onClick={() =>
                              void exportAnimatedZip(selectedNodes)
                            }
                          >
                            <Play size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        <DarkBarButton
                          type="button"
                          aria-label="把所选卡片框成一组"
                          title="框成一组"
                          iconOnly
                          onClick={() => createFrameAround(selectedNodes)}
                        >
                          <Group size={16} />
                        </DarkBarButton>
                      </div>
                      <span
                        aria-hidden="true"
                        className="dark-bar-divider"
                      />
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="对齐所选卡片"
                          aria-expanded={showBatchAlign}
                          title="对齐 / 等距分布"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchAlign((v) => !v);
                            setShowBatchMore(false);
                          }}
                        >
<AlignStartVertical size={16} />
                        </DarkBarButton>
                        {showBatchAlign && (
                          <div
                            role="menu"
                            aria-label="对齐菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuGroup>对齐</MenuGroup>
                            {([
                              ["left", "左对齐", <AlignStartVertical key="l" size={15} className="shrink-0" />],
                              ["center-x", "水平居中", <AlignCenterVertical key="cx" size={15} className="shrink-0" />],
                              ["right", "右对齐", <AlignEndVertical key="r" size={15} className="shrink-0" />],
                              ["top", "顶对齐", <AlignStartHorizontal key="t" size={15} className="shrink-0" />],
                              ["middle-y", "垂直居中", <AlignCenterHorizontal key="my" size={15} className="shrink-0" />],
                              ["bottom", "底对齐", <AlignEndHorizontal key="b" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                            <MenuGroup>分布与等距排列</MenuGroup>
                            {([
                              ["distribute-x", "横向等距分布", <AlignHorizontalDistributeCenter key="dx" size={15} className="shrink-0" />],
                              ["distribute-y", "纵向等距分布", <AlignVerticalDistributeCenter key="dy" size={15} className="shrink-0" />],
                              ["row-gap", "横排等距 24", <Columns3 key="rg" size={15} className="shrink-0" />],
                              ["column-gap", "竖排等距 24", <Rows3 key="cg" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                          </div>
                        )}
                      </div>
                      {(() => {
                        const allLocked = selectedNodes.every((n) =>
                          isLayerLocked(n),
                        );
                        return (
                          <DarkBarButton
                            type="button"
                            aria-label={
                              allLocked
                                ? "解锁所选卡片"
                                : "锁定所选卡片，防误拖"
                            }
                            aria-pressed={allLocked}
                            title={
                              allLocked
                                ? "所选卡片已锁定，点全部解锁"
                                : "锁定所选卡片（防误拖/缩放）"
                            }
                            iconOnly className="shrink-0"
                            onClick={() => toggleLayerLocks(selectedNodes)}
                          >
                            {allLocked ? (
                              <Lock size={16} />
                            ) : (
                              <LockOpen size={16} />
                            )}
                          </DarkBarButton>
                        );
                      })()}
                      <DarkBarButton
                        type="button"
                        aria-label="删除所选卡片"
                        title="删除（进回收站，可撤销）"
                        iconOnly className="shrink-0 text-[#ff8a7a]"
                        onClick={() => deleteSelection()}
                      >
                        <Trash2 size={16} />
                      </DarkBarButton>
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="更多批量操作"
                          aria-expanded={showBatchMore}
                          title="更多：复制、收藏、置顶"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchMore((v) => !v);
                            setShowBatchAlign(false);
                          }}
                        >
<MoreHorizontal size={16} />
                        </DarkBarButton>
                        {showBatchMore && (
                          <div
                            role="menu"
                            aria-label="更多批量操作菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuItem type="button" role="menuitem" aria-label="复制所选卡片"  onClick={() => { setShowBatchMore(false); duplicateSelection(); }}>
                              <Copy size={15} className="shrink-0" /> 复制
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="收藏所选卡片"  onClick={() => { setShowBatchMore(false); toggleFavorite(selectedNodes); }}>
                              <Star size={15} className="shrink-0" /> 收藏
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="置顶所选卡片"  onClick={() => { setShowBatchMore(false); togglePin(selectedNodes); }}>
                              <Pin size={15} className="shrink-0" /> 置顶
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量重命名所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("rename"); }}>
                              <SquarePen size={15} className="shrink-0" /> 批量重命名
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量打标签所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("tags"); }}>
                              <Bookmark size={15} className="shrink-0" /> 批量打标签
                            </MenuItem>
                          </div>
                        )}
                      </div>
                      <DarkBarButton
                        type="button"
                        aria-label="取消多选"
                        title="取消多选"
                        iconOnly className="shrink-0"
                        onClick={() => setSelectedId(null)}
                      >
                        <X size={15} />
                      </DarkBarButton>
                    </div>
                  </div>
                );
              })()}
          </div>

          {/* Empty state */}
          {!opening && !openError && nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-28 pt-16 sm:pb-0">
              <div className="pointer-events-auto flex w-full max-w-md flex-col items-center text-center">
                <div className="flex items-center" aria-hidden="true">
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium">
                    <PersonStanding size={15} className="text-[var(--accent)]" /> 人物卡
                  </span>
                  <span className="empty-link w-7 border-t border-dashed border-[var(--edge)]" style={{ animationDelay: "90ms" }} />
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium" style={{ animationDelay: "150ms" }}>
                    <ImagePlus size={15} className="text-[#a78bfa]" /> 参考图
                  </span>
                  <span className="empty-link w-7 border-t border-dashed border-[var(--edge)]" style={{ animationDelay: "240ms" }} />
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium" style={{ animationDelay: "300ms" }}>
                    <Clapperboard size={15} className="text-[#84cc16]" /> 镜头卡
                  </span>
                </div>
                <h2 className="stagger-in mt-6 text-[22px] font-semibold tracking-tight" style={{ animationDelay: "60ms" }}>
                  把人物资产摊在画布上
                </h2>
                <p className="stagger-in mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]" style={{ animationDelay: "140ms" }}>
                  建人物卡写清外貌、服装和气质，配上定妆参考图，再连到镜头卡——
                  复制时会自动拼好带人物一致性的视频提示词。也可以加 IP-Adapter /
                  InstantID 节点，导出 ComfyUI 工作流。
                </p>
                <div className="stagger-in mt-6 flex flex-wrap justify-center gap-2" style={{ animationDelay: "220ms" }}>
                  <button
                    type="button"
                    onClick={() => addNode("character")}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)] shadow-lg"
                  >
                    <PersonStanding size={16} /> 新建人物卡
                  </button>
                  <button
                    type="button"
                    onClick={() => pickImageFor(null)}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium"
                  >
                    <Upload size={15} /> 上传参考图
                  </button>
                  <button
                    type="button"
                    aria-label="批量导入资产"
                    onClick={() => batchInputRef.current?.click()}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium"
                  >
                    <Files size={15} /> 批量导入
                  </button>
                  <button
                    type="button"
                    aria-label="一句话 AI 建项目"
                    onClick={() => setShowStory(true)}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium text-[var(--accent)]"
                  >
                    <Bot size={15} /> 一句话 AI 建项目
                  </button>
                </div>
                <p className="stagger-in mt-5 text-xs text-[var(--dim)]" style={{ animationDelay: "300ms" }}>
                  拖动框选多张卡 · 把图片或整个文件夹拖进来批量导入 · 双击空白处新建 · Ctrl+K 命令面板
                </p>
                <button
                  type="button"
                  aria-label="看三步新手引导"
                  onClick={() => {
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                  className="stagger-in mt-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  style={{ animationDelay: "360ms" }}
                >
                  <MousePointerClick size={14} /> 三步上手引导
                </button>
              </div>
            </div>
          )}

          {opening && !openError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <div
                className="flex items-end gap-3"
                aria-hidden="true"
              >
                <div className="skeleton h-36 w-24 sm:h-44 sm:w-32" />
                <div
                  className="skeleton h-44 w-28 sm:h-56 sm:w-40"
                  style={{ animationDelay: "150ms" }}
                />
                <div
                  className="skeleton hidden h-32 w-24 sm:block sm:h-40 sm:w-32"
                  style={{ animationDelay: "300ms" }}
                />
              </div>
              <p className="flex items-center text-sm text-[var(--dim)]">
                <Spinner size={16} className="mr-2" /> 打开画布中…
              </p>
              {slowOpen && (
                <>
                  <p className="max-w-xs text-xs leading-relaxed text-[var(--dim)]">
                    打开得有点慢，可能是网络不稳。可以再等一下，或点下面重新加载。
                  </p>
                  <button
                    type="button"
                    onClick={retryOpen}
                    className="glass-panel rounded-full px-4 py-2 text-sm font-medium"
                  >
                    重新加载
                  </button>
                </>
              )}
            </div>
          )}
          {openError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-base font-medium">画布没打开</p>
              <p className="max-w-xs text-sm leading-relaxed text-[var(--dim)]">
                可能是网络问题，你的卡片都还在。点重新加载再试一次。
              </p>
              <button
                type="button"
                onClick={retryOpen}
                className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)]"
              >
                重新加载
              </button>
            </div>
          )}
        </div>


      {/* Jimeng top bar: project name + 资产管理 + merged status
          on the left, search / export / more on the right
          （历史 / 主题 live in 更多）.
          No docked columns — the canvas runs full-screen under it. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start justify-between gap-2 px-3 pt-safe-offset-3 sm:px-4">
        <div className="glass-panel pointer-events-auto relative flex min-w-0 items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            data-popup
            aria-label="切换项目"
            aria-expanded={showBoards}
            onClick={() => {
              closeMenus("boards");
              closePanels();
              setShowBoards((v) => !v);
            }}
            className={`flex max-w-[30vw] items-center gap-1 rounded-full px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)] sm:max-w-[240px] ${showBoards ? "bg-[var(--surface-2)]" : ""}`}
          >
            <span className="truncate text-[15px] font-semibold tracking-tight">
              {activeBoard?.name ?? (openError ? "没打开" : "加载中…")}
            </span>
            <ChevronDown size={15} className="chevron-rotate shrink-0 text-[var(--dim)]" />
          </button>
          {boardsPresence.mounted && (
            <BoardMenu
              leaving={boardsPresence.leaving}
              boards={boards}
              activeId={activeBoardId}
              onSwitch={(id) => {
                setBoardId(id);
                setSelectedId(null);
                setSelectedEdgeId(null);
                setConnectFromId(null);
                setShowBoards(false);
              }}
              onClose={() => setShowBoards(false)}
              invalidate={invalidateBoard}
              showNotice={showNotice}
              onOpenStory={() => {
                setShowBoards(false);
                setShowStory(true);
              }}
            />
          )}
          <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border)]" />
          <button
            type="button"
            aria-label="资产管理：画布资产与全部资产"
            aria-pressed={showAssets}
            title="资产管理（画布资产 / 全部资产）"
            onClick={() => {
              closeMenus();
              setShowLayers(false);
              setShowTimeline(false);
              setShowAssets((v) => !v);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium hover:bg-[var(--surface-2)] ${showAssets ? "bg-[var(--surface-2)] text-[var(--accent)]" : ""}`}
          >
            <LayoutGrid size={16} className="shrink-0" />
            <span className="hidden min-[520px]:inline">资产管理</span>
          </button>
          <span className="hidden shrink-0 items-center gap-1.5 border-l border-[var(--border)] pl-2.5 pr-1 text-[11px] tabular-nums text-[var(--dim)] md:flex">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${mutating > 0 ? "save-dot-busy bg-amber-400" : "bg-emerald-500"}`}
            />
            {nodes.length} 节点 ·{" "}
            {!isOnline || usingCache
              ? "离线缓存"
              : mutating > 0
                ? "保存中…"
                : syncConflict
                  ? "别处有更新"
                  : syncQuery.data
                    ? `已同步 ${new Date(syncQuery.data.serverTime).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}`
                    : "已保存"}
          </span>
        </div>
        <div className="glass-panel pointer-events-auto flex shrink-0 flex-nowrap items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            aria-label="全局搜索"
            aria-pressed={showSearch}
            title="全局搜索：卡片、提示词、标签、项目（Ctrl+K）"
            onClick={() => setShowSearch(true)}
            className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showSearch ? "bg-[var(--surface-2)]" : ""}`}
          >
            <Search size={17} />
          </button>
          <div className="relative">
            <button
              type="button"
              data-popup
              aria-label="导出"
              aria-expanded={showExportMenu}
              onClick={() => {
                closeMenus("export");
                closePanels();
                if (!showExportMenu) setShowExportMore(false);
                setShowExportMenu((v) => !v);
              }}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)]"
            >
              {exportBusy ? (
                <Spinner size={15} />
              ) : (
                <Download size={15} />
              )}
              {exportBusy ? "导出中…" : "导出"}
              <ChevronDown size={14} className="chevron-rotate" />
            </button>
            {exportPresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="导出菜单"
                className={`glass-panel menu-panel menu-panel-wide absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${exportPresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "100% 0" }}
              >
                {/* Slim export menu (Figma/Jimeng spec): one scope
                    line, common exports only — icon + name + ext,
                    no group headers, no explanatory paragraphs.
                    Low-frequency formats fold under 更多格式.
                    Selection is the code-export scope, stated up
                    front; no silent card swapping. */}
                <div className="flex items-center gap-2 px-2.5 pb-0.5 pt-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
                    导出「{activeBoard?.name ?? "项目"}」
                    <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                      {nodes.length} 张卡
                    </span>
                  </p>
                  {exportSelection.length > 0 && (
                    <button
                      type="button"
                      aria-label="取消选中，代码改为导出全部画板"
                      className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                      onClick={() => setSelectedId(null)}
                    >
                      取消选中
                    </button>
                  )}
                </div>
                <p
                  className="truncate px-2.5 pb-1.5 text-xs text-[var(--dim)]"
                  role="status"
                >
                  {exportSelection.length === 0
                    ? "未选中 · 代码导出全部 UI 画板，其余导出整项目"
                    : exportSelection.length === 1
                      ? `已选中「${exportSelection[0]?.title || "未命名"}」· 只导这张卡`
                      : `已选中 ${exportSelection.length} 张卡 · 代码只导选中画板`}
                </p>
                <ExportMenuItem
                  icon={<Archive size={17} />}
                  iconBg="var(--accent-soft)"
                  iconColor="var(--accent)"
                  title="资产包 ZIP"
                  badge="推荐"
                  ext=".zip"
                  busy={exportBusy === "zip"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportZip();
                  }}
                />
                <ExportMenuItem
                  icon={<ImageIcon size={17} />}
                  iconBg="rgba(167,139,250,0.16)"
                  iconColor="#a78bfa"
                  title="画布 PNG"
                  ext=".png"
                  busy={exportBusy === "png"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportCanvasPng();
                  }}
                />
                {codeTarget.mode === "selected-lottie" ? (
                  <>
                    <ExportMenuItem
                      icon={<CirclePlay size={17} />}
                      iconBg="rgba(217,79,112,0.14)"
                      iconColor="#d94f70"
                      title="选中卡 Lottie JSON"
                      ext=".json"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportLottieCard(codeTarget.node, "json");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={17} />}
                      iconBg="rgba(249,115,22,0.14)"
                      iconColor="#ea580c"
                      title="选中卡 HTML 播放页"
                      ext=".html"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportLottieCard(codeTarget.node, "html");
                      }}
                    />
                  </>
                ) : codeTarget.mode === "selected-image" ? (
                  <>
                    <ExportMenuItem
                      icon={<ImageIcon size={17} />}
                      iconBg="rgba(167,139,250,0.16)"
                      iconColor="#a78bfa"
                      title="选中卡 PNG"
                      ext=".png"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        openPngExport(codeTarget.node.id, "original");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={17} />}
                      iconBg="rgba(249,115,22,0.14)"
                      iconColor="#ea580c"
                      title="选中卡 HTML 图片页"
                      ext=".html"
                      busy={exportBusy === "uicode"}
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportSelectedImageHtml(codeTarget.node);
                      }}
                    />
                  </>
                ) : codeTarget.mode === "blocked" ? (
                  <ExportMenuItem
                    icon={<Archive size={17} />}
                    iconBg="rgba(20,184,166,0.14)"
                    iconColor="#14b8a6"
                    title="UI 代码包 ZIP"
                    badge="可编辑"
                    ext=".zip"
                    disabled={exportBusy != null}
                    onClick={() => {
                      setShowExportMenu(false);
                      showNotice(codeTarget.reason);
                    }}
                  />
                ) : (
                  <ExportMenuItem
                    icon={<Archive size={17} />}
                    iconBg="rgba(20,184,166,0.14)"
                    iconColor="#14b8a6"
                    title="UI 代码包 ZIP"
                    badge="可编辑"
                    ext=".zip"
                    busy={exportBusy === "uicode"}
                    disabled={exportBusy != null}
                    onClick={() => {
                      setShowExportMenu(false);
                      void exportUiCode("package");
                    }}
                  />
                )}
                <ExportMenuItem
                  icon={<FileJson size={17} />}
                  iconBg="rgba(99,102,241,0.14)"
                  iconColor="#6366f1"
                  title="项目数据 JSON"
                  ext=".json"
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportProjectJson();
                  }}
                />
                <ExportMenuItem
                  icon={<Upload size={17} />}
                  iconBg="var(--surface-2)"
                  iconColor="var(--dim)"
                  title="导入项目 JSON"
                  ariaLabel="导入项目 JSON"
                  ext="导入"
                  busy={exportBusy === "import"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    importInputRef.current?.click();
                  }}
                />
                <MenuDivider />
                <button
                  type="button"
                  aria-label="更多格式"
                  aria-expanded={showExportMore}
                  onClick={() => setShowExportMore((v) => !v)}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--dim)]"
                  >
                    <MoreHorizontal size={17} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium leading-snug">
                    更多格式
                  </span>
                  <ChevronDown
                    size={15}
                    className="chevron-rotate shrink-0 text-[var(--dim)]"
                  />
                </button>
                {showExportMore && (
                  <div>
                    {codeTarget.mode !== "selected-image" &&
                      codeTarget.mode !== "blocked" && (
                        <>
                          <ExportMenuItem
                            icon={<FileCode2 size={17} />}
                            iconBg="rgba(249,115,22,0.14)"
                            iconColor="#ea580c"
                            title="HTML/CSS 单文件"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".html" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("html");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Braces size={17} />}
                            iconBg="rgba(56,189,248,0.14)"
                            iconColor="#0284c7"
                            title="React + Tailwind"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".tsx" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("react");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Palette size={17} />}
                            iconBg="rgba(167,139,250,0.16)"
                            iconColor="#8b5cf6"
                            title="设计令牌 CSS"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".css" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("tokens");
                            }}
                          />
                          <ExportMenuItem
                            icon={<FileJson size={17} />}
                            iconBg="rgba(99,102,241,0.14)"
                            iconColor="#6366f1"
                            title="design.json 设计源"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".json" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("design");
                            }}
                          />
                        </>
                      )}
                    <ExportMenuItem
                      icon={<FileText size={17} />}
                      iconBg="rgba(56,189,248,0.14)"
                      iconColor="#38bdf8"
                      title="Markdown 资产包"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportMarkdown();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Table2 size={17} />}
                      iconBg="rgba(132,204,22,0.16)"
                      iconColor="#65a30d"
                      title="CSV 资产清单"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportCsv();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={17} />}
                      iconBg="rgba(132,204,22,0.16)"
                      iconColor="#65a30d"
                      title="分镜表 CSV"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportStoryboard();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Clapperboard size={17} />}
                      iconBg="rgba(249,99,2,0.12)"
                      iconColor="var(--accent)"
                      title="逐镜提示词包"
                      ext=".txt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportShotPack();
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileText size={17} />}
                      iconBg="rgba(56,189,248,0.14)"
                      iconColor="#0284c7"
                      title="字幕 SRT"
                      ext=".srt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportSubtitles();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={17} />}
                      iconBg="rgba(249,99,2,0.12)"
                      iconColor="var(--accent)"
                      title="剪辑清单（三轨）"
                      ext=".txt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportEditList();
                      }}
                    />
                    <ExportMenuItem
                      icon={<ShieldCheck size={17} />}
                      iconBg="rgba(20,184,166,0.14)"
                      iconColor="#0d9488"
                      title="镜头质检报告"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportQcReport();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Workflow size={17} />}
                      iconBg="rgba(20,184,166,0.14)"
                      iconColor="#14b8a6"
                      title="ComfyUI 工作流"
                      ext=".json"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportWorkflow();
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="relative">
            <button
              type="button"
              data-popup
              aria-label="更多"
              aria-expanded={showTopMore}
              title="更多：历史、主题、整理、预览、帮助"
              onClick={() => {
                closeMenus("topMore");
                closePanels();
                setShowTopMore((v) => !v);
              }}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showTopMore ? "bg-[var(--surface-2)]" : ""}`}
            >
              <MoreHorizontal size={18} />
              {readOnlyManual && (
                <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
            {topMorePresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="更多菜单"
                className={`glass-panel menu-panel absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${topMorePresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "100% 0" }}
              >
                <MenuGroup>画布</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={readOnlyManual ? "退出只读预览" : "只读预览"}
                  aria-pressed={readOnlyManual}
                  disabled={usingCache}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setReadOnly((v) => !v);
                    setConnectFromId(null);
                    setContextMenu(null);
                    showNotice(
                      readOnlyManual
                        ? "已退出只读，可以编辑了"
                        : "只读预览中：可平移、缩放、看图，不能改卡",
                    );
                  }}
                >
                  <Eye size={17} className="shrink-0 text-[var(--dim)]" />
                  {readOnlyManual ? "退出只读预览" : "只读预览"}
                  {readOnlyManual && <span className="menu-hint">开</span>}
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="版本历史"
                  aria-pressed={showHistory}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setShowHistory(true);
                  }}
                >
                  <History size={17} className="shrink-0 text-[var(--dim)]" />
                  版本历史
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={theme === "dark" ? "切换浅色主题" : "切换深色主题"}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setTheme((t) => (t === "dark" ? "light" : "dark"));
                  }}
                >
                  {theme === "dark" ? (
                    <Sun size={17} className="shrink-0 text-[var(--dim)]" />
                  ) : (
                    <Moon size={17} className="shrink-0 text-[var(--dim)]" />
                  )}
                  {theme === "dark" ? "浅色主题" : "深色主题"}
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="撤销"
                  disabled={pastRef.current.length === 0 || historyBusy}
                  className="sm:hidden"
                  onClick={() => {
                    setShowTopMore(false);
                    undo();
                  }}
                >
                  <Undo2 size={17} className="shrink-0 text-[var(--dim)]" />
                  撤销
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="重做"
                  disabled={futureRef.current.length === 0 || historyBusy}
                  className="sm:hidden"
                  onClick={() => {
                    setShowTopMore(false);
                    redo();
                  }}
                >
                  <Redo2 size={17} className="shrink-0 text-[var(--dim)]" />
                  重做
                </MenuItem>
                {!readOnly && (
                  <>
                    <MenuGroup>整理</MenuGroup>
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label="智能整理"
                      aria-expanded={showTidyMenu}
                      
                      onClick={() => setShowTidyMenu((v) => !v)}
                    >
                      {duplicateBusy ? (
                        <Spinner size={17} className="shrink-0 text-[var(--dim)]" />
                      ) : (
                        <LayoutGrid size={17} className="shrink-0 text-[var(--dim)]" />
                      )}
                      智能整理
                      <ChevronDown size={15} className="chevron-rotate menu-hint" />
                    </MenuItem>
                    {showTidyMenu && (
                      <>
                        {(
                          [
                            ["type", "按类型分列"],
                            ["rows", "按类型横排"],
                            ["grid", "网格排版"],
                          ] as const
                        ).map(([mode, label]) => (
                          <MenuItem
                            key={mode}
                            type="button"
                            role="menuitem"
                            aria-label={label}
                            sub
                            onClick={() => {
                              setShowTopMore(false);
                              tidyLayout(mode);
                            }}
                          >
                            {label}
                          </MenuItem>
                        ))}
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="镜头一键编号"
                          sub
                          onClick={() => {
                            setShowTopMore(false);
                            numberShots();
                          }}
                        >
                          镜头一键编号
                        </MenuItem>
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="全部镜头批量出图"
                          sub
                          onClick={() => {
                            setShowTopMore(false);
                            void runBatchGenerate(sortedShots(nodes));
                          }}
                        >
                          全部镜头批量出图
                          <span className="menu-hint">{sortedShots(nodes).length} 镜</span>
                        </MenuItem>
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="检测重复图片"
                          disabled={duplicateBusy}
                          sub
                          onClick={() => void detectDuplicates()}
                        >
                          检测重复图片
                        </MenuItem>
                      </>
                    )}
                  </>
                )}
                <MenuGroup>数据</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开回收站"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("trash");
                  }}
                >
                  <Trash2 size={17} className="shrink-0 text-[var(--dim)]" />
                  回收站
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开操作记录"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("activity");
                  }}
                >
                  <Activity size={17} className="shrink-0 text-[var(--dim)]" />
                  操作记录
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="自动备份设置"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("backup");
                  }}
                >
                  <ShieldCheck size={17} className="shrink-0 text-[var(--dim)]" />
                  自动备份
                  <span className="menu-hint">
                    {autoBackup.enabled
                      ? `已开启 · ${autoBackup.intervalMin} 分钟`
                      : "已关闭"}
                  </span>
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开运行状态"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("ops");
                  }}
                >
                  <Activity size={17} className="shrink-0 text-[var(--dim)]" />
                  运行状态
                  {perfNow.level !== "ok" && offlineQueue.length === 0 && (
                    <span className="menu-hint">{perfNow.level === "high" ? "画布偏重" : `${nodes.length} 张卡`}</span>
                  )}
                  {offlineQueue.length > 0 && (
                    <span className="menu-hint">
                      待同步 {offlineQueue.length} 项
                    </span>
                  )}
                </MenuItem>
                <MenuGroup>帮助</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="使用帮助"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setShowHelp(true);
                  }}
                >
                  <HelpCircle size={17} className="shrink-0 text-[var(--dim)]" />
                  使用帮助
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={`关于无限画布工作台，版本 ${APP_VERSION}`}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`);
                  }}
                >
                  <Info size={17} className="shrink-0 text-[var(--dim)]" />
                  关于
                  <span className="menu-hint">v{APP_VERSION}</span>
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="三步新手引导"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                >
                  <MousePointerClick size={17} className="shrink-0 text-[var(--dim)]" />
                  三步新手引导
                </MenuItem>
              </div>
            )}
          </div>
        </div>
      </header>

        {/* Connect banner */}
        {bannerPresence.mounted && bannerNode && (
          <div className={`${bannerPresence.leaving ? "banner-out leaving" : "banner-in"} absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg`}>
            <span className="min-w-0">
              从「{bannerNode.title || KIND_META[bannerNode.kind].label}」连到…点另一张卡
            </span>
            <button
              type="button"
              aria-label="取消连线"
              onClick={() => setConnectFromId(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Text tool hint */}
        {textToolArmed && (
          <div className="banner-in absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg">
            <span className="min-w-0">点画布任意位置放文字</span>
            <button
              type="button"
              aria-label="取消文字工具"
              onClick={() => setTextToolArmed(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Offline / pending-sync banner */}
        {(!isOnline || usingCache || offlineQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="banner-in absolute left-2 right-2 top-[76px] z-[35] mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <WifiOff size={15} className="shrink-0" />
            <span className="min-w-0">
              {!isOnline || usingCache
                ? `离线模式，编辑会保存在本机${offlineQueue.length > 0 ? `（待同步 ${offlineQueue.length} 项）` : ""}，联网后自动同步`
                : `有 ${offlineQueue.length} 项离线编辑待同步`}
            </span>
            <button
              type="button"
              aria-label={isOnline ? "立即同步离线编辑" : "重新连接"}
              onClick={() => {
                retryOpen();
                void replayQueue();
              }}
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{ background: "rgba(127,127,127,0.35)" }}
            >
              {isOnline ? "立即同步" : "重连"}
            </button>
          </div>
        )}

        {/* Jimeng left rail: floating vertical icon toolbar.
            Pure icons, name shows on hover (tooltip) / long-press
            title. Slides right when the asset drawer is open. */}
        {!readOnly && (
        <nav
          aria-label="添加卡片"
          className="glass-panel tool-rail absolute top-[72px] z-30 flex flex-col gap-0 rounded-[18px] p-1"
        >
          <button
            type="button"
            aria-label="选择工具"
            aria-pressed={!handTool && connectFromId == null && !textToolArmed}
            title="选择（V）：点卡片选中，拖空白框选，按住空格临时抓手"
            className={`${toolbarBtn} ${!handTool && connectFromId == null && !textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed(false);
            }}
          >
            <MousePointer2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">选择</span>
          </button>
          <button
            type="button"
            aria-label="抓手工具：按住拖动画布"
            aria-pressed={handTool}
            title="抓手（H）：按住任意位置拖动画布，再点一次或按 V 回到选择"
            className={`${toolbarBtn} ${handTool ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              const next = !handTool;
              setHandTool(next);
              if (next) {
                setConnectFromId(null);
                setTextToolArmed(false);
                showNotice("抓手模式：按住任意位置拖动画布，点选择工具退出");
              }
            }}
          >
            <Hand size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">抓手</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button
            type="button"
            aria-label="文字工具：点画布任意位置输入文字"
            aria-pressed={textToolArmed}
            title="文字（T）：点画布任意位置输入，双击文字再编辑"
            className={`${toolbarBtn} ${textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed((v) => !v);
            }}
          >
            <Type size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">文字</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="图形工具：矩形、圆形、线条、箭头"
              aria-expanded={showShapeMenu}
              title="图形（矩形 / 圆形 / 线条 / 箭头）"
              className={`${toolbarBtn} ${showShapeMenu ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => { closeMenus("shape"); closePanels(); setShowShapeMenu((v) => !v); }}
            >
              <Shapes size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">图形</span>
            </button>
            {showShapeMenu && (
              <div data-popup role="menu" aria-label="图形菜单" className="glass-panel menu-panel menu-in absolute left-full top-0 z-50 ml-2.5" style={{ transformOrigin: "0 0" }}>
                <MenuGroup>图形</MenuGroup>
                {SHAPE_TYPES.map((t) => (
                  <MenuItem
                    key={t.key}
                    type="button"
                    role="menuitem"
                    aria-label={`新建${t.label}图形`}
                    
                    onClick={() => {
                      setShowShapeMenu(false);
                      const slim = t.key === "line" || t.key === "arrow";
                      addNode("shape", undefined, {
                        title: t.label,
                        w: slim ? 300 : 240,
                        h: slim ? 72 : t.key === "ellipse" ? 200 : 160,
                        data: { shapeType: t.key, fill: slim ? "" : "#2f8fc4", stroke: slim ? "#f96302" : "#17171a", strokeWidth: slim ? "4" : "2" },
                      });
                    }}
                  >
                    {t.key === "ellipse" ? <Circle size={16} /> : t.key === "triangle" ? <Triangle size={16} /> : t.key === "diamond" ? <Diamond size={16} /> : t.key === "arrow" ? <MoveUpRight size={16} /> : t.key === "line" ? <Minus size={16} /> : <Square size={16} />}
                    {t.label}
                  </MenuItem>
                ))}
              </div>
            )}
          </div>
          <button type="button" aria-label="新建提示词卡" title="提示词卡" className={toolbarBtn} onClick={() => addNode("prompt")}>
            <FileText size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">提示词</span>
          </button>
          <button type="button" aria-label="新建参考图卡" title="参考图卡" className={toolbarBtn} onClick={() => addNode("image")}>
            <ImageIcon size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">图片</span>
          </button>
          <button type="button" aria-label="新建人物卡" title="人物卡" className={toolbarBtn} onClick={() => addNode("character")}>
            <PersonStanding size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">人物</span>
          </button>
          <button type="button" aria-label="新建镜头卡" title="镜头卡（视频）" className={toolbarBtn} onClick={() => addNode("shot")}>
            <Clapperboard size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">镜头</span>
          </button>
          <button
            type="button"
            aria-label="连线"
            aria-pressed={connectFromId != null}
            title="连线"
            className={`${toolbarBtn} ${connectFromId != null ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              if (connectFromId != null) setConnectFromId(null);
              else if (selected) {
                setHandTool(false);
                setConnectFromId(selected.id);
                showNotice("再点一张卡片，就把它们连起来");
              } else showNotice("先点选一张卡片，再点连线");
            }}
          >
            <Link2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">连线</span>
          </button>
          <button
            type="button"
            aria-label="新建分组框"
            title="分组框（选中多张时框成一组）"
            className={toolbarBtn}
            onClick={() => {
              if (selectedNodes.length > 0) createFrameAround(selectedNodes);
              else addNode("frame");
            }}
          >
            <Frame size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">分组框</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button type="button" aria-label="上传参考图" title="上传参考图" className={toolbarBtn} onClick={() => pickImageFor(null)}>
            <Upload size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">上传</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="更多工具"
              aria-expanded={showMoreTools}
              title="更多工具：UI 设计、主体、音频、Lottie、卡片模板、图层、时间线、便签、批注、适配器"
              className={`${toolbarBtn} ${showMoreTools ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => {
                closeMenus("moreTools");
                closePanels();
                setShowMoreTools((v) => !v);
              }}
            >
              <MoreHorizontal size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">更多工具</span>
            </button>
            {moreToolsPresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="更多工具菜单"
                className={`glass-panel menu-panel absolute bottom-0 left-full z-50 ml-2.5 max-h-[calc(100vh-24px)] overflow-y-auto ${moreToolsPresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "0 100%" }}
              >
                <MenuGroup>添加</MenuGroup>
                <MenuItem type="button" role="menuitem" aria-label="新建主体卡"  onClick={() => { setShowMoreTools(false); addNode("subject"); }}>
                  <Fingerprint size={17} className="shrink-0 text-[var(--accent)]" /> 主体
                  <span className="menu-hint">多参考图 · 一致性</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建 UI 设计画板"  onClick={() => { setShowMoreTools(false); addNode("ui"); }}>
                  <LayoutDashboard size={17} className="shrink-0 text-[#6366f1]" /> UI 设计
                  <span className="menu-hint">画板 · 组件 · 令牌</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="AI 一句话生成 UI 界面"  onClick={() => { closeMenus(); setShowUiGenerate(true); }}>
                  <Sparkles size={17} className="shrink-0 text-[var(--accent)]" /> AI 生成 UI
                  <span className="menu-hint">一句话出界面</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="上传音频新建音频卡"  onClick={() => { setShowMoreTools(false); pickAudioFor(null); }}>
                  <AudioLines size={17} className="shrink-0 text-[#14b8a6]" /> 音频
                  <span className="menu-hint">配音 / 音效 / 配乐</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="导入 Lottie JSON 新建动画卡"  onClick={() => { setShowMoreTools(false); pickLottieFor(null); }}>
                  <CirclePlay size={17} className="shrink-0 text-[#d94f70]" /> Lottie 动画
                  <span className="menu-hint">导入 JSON · 画布播放</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="批量导入图片音频 Lottie"  onClick={() => { setShowMoreTools(false); batchInputRef.current?.click(); }}>
                  <Files size={17} className="shrink-0 text-[var(--accent)]" /> 批量导入
                  <span className="menu-hint">多选图片 / 音频 / Lottie</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="导入整个文件夹"  onClick={() => { setShowMoreTools(false); folderInputRef.current?.click(); }}>
                  <FolderUp size={17} className="shrink-0 text-[var(--accent)]" /> 导入文件夹
                  <span className="menu-hint">整文件夹资产一次进画布</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开卡片模板"  onClick={() => { closeMenus(); setShowTemplates(true); }}>
                  <LayoutTemplate size={17} className="shrink-0 text-[var(--accent)]" /> 卡片模板
                  <span className="menu-hint">存好的卡一键复用</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开图层面板"  onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers(true); }}>
                  <Layers size={17} className="shrink-0 text-[var(--dim)]" /> 图层
                  <span className="menu-hint">排序 · 锁定 · 隐藏</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开时间线"  onClick={() => { closeMenus(); setShowAssets(false); setShowLayers(false); setShowTimeline(true); }}>
                  <Film size={17} className="shrink-0 text-[var(--dim)]" /> 时间线
                  <span className="menu-hint">镜头轨道 · 预览</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建便签"  onClick={() => { setShowMoreTools(false); addNode("note"); }}>
                  <StickyNote size={17} className="shrink-0 text-[var(--dim)]" /> 便签
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建批注卡"  onClick={() => { setShowMoreTools(false); addNode("comment"); }}>
                  <MessageSquarePlus size={17} className="shrink-0 text-[var(--dim)]" /> 批注
                  
                </MenuItem>
                <MenuGroup>适配器（ComfyUI）</MenuGroup>
                <MenuItem type="button" role="menuitem" aria-label="新建 IP-Adapter 节点"  onClick={() => { setShowMoreTools(false); addNode("ipadapter"); }}>
                  <Blend size={17} className="shrink-0 text-[#14b8a6]" /> IP-Adapter
                  
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建 InstantID 节点"  onClick={() => { setShowMoreTools(false); addNode("instantid"); }}>
                  <ScanFace size={17} className="shrink-0 text-[#6366f1]" /> InstantID
                  
                </MenuItem>
              </div>
            )}
          </div>
        </nav>
        )}

        {/* Card-search navigation capsule: after a jump closes the
            asset panel (phones) or the user closes it (desktop),
            prev/next + hit count stay reachable over the canvas. */}
        {cardSearchNav &&
          !assetsPresence.mounted &&
          cardSearchNav.boardId === activeBoardId &&
          cardSearchNav.hitIds.length > 0 && (
            <div
              role="group"
              aria-label="搜索结果导航"
              className="dark-bar banner-in absolute bottom-safe-offset-16 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-0.5 rounded-full p-1 sm:bottom-[72px]"
            >
              <span className="flex min-w-0 items-center gap-1.5 pl-2.5 text-[13px]">
                <Search size={14} className="shrink-0 opacity-70" />
                <span className="max-w-[110px] truncate">{cardSearchNav.query}</span>
                <span
                  role="status"
                  aria-label={`第 ${Math.max(0, cardSearchNav.hitIds.indexOf(cardSearchNav.currentId ?? -1) + 1)} 个命中，共 ${cardSearchNav.hitIds.length} 个`}
                  className="shrink-0 tabular-nums opacity-80"
                >
                  {searchHitCountLabel(
                    cardSearchNav.currentId == null
                      ? -1
                      : cardSearchNav.hitIds.indexOf(cardSearchNav.currentId),
                    cardSearchNav.hitIds.length,
                  )}
                </span>
              </span>
              <button
                type="button"
                aria-label="上一个命中卡片"
                title="上一个命中（Shift+回车）"
                onClick={() => stepCardSearch(-1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronUp size={18} />
              </button>
              <button
                type="button"
                aria-label="下一个命中卡片"
                title="下一个命中（回车）"
                onClick={() => stepCardSearch(1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronDown size={18} />
              </button>
              <button
                type="button"
                aria-label="结束搜索导航"
                title="结束搜索导航"
                onClick={() => setCardSearchNav(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
          )}

        {/* Zoom controls: bottom-left capsule (Jimeng) */}
        {/* z-40: the bookmark menu hangs off this capsule and must
            paint above the minimap (z-30) sitting just over it. */}
        <div className="glass-panel absolute bottom-safe-offset-3 left-3 z-40 flex items-center gap-0 rounded-full p-0.5 sm:bottom-4 sm:left-4">
          <button
            type="button"
            aria-label="撤销"
            title="撤销（Ctrl+Z）"
            disabled={pastRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={undo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            aria-label="重做"
            title="重做（Ctrl+Shift+Z）"
            disabled={futureRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={redo}
          >
            <Redo2 size={14} />
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          <button
            type="button"
            aria-label="缩小"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1 / 1.25)}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            aria-label="回到 100%"
            title="回到 100%"
            className="min-h-0 min-w-[36px] rounded-full px-0.5 text-[11px] tabular-nums sm:min-w-[38px] text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1 / viewport.k)}
          >
            {Math.round(viewport.k * 100)}%
          </button>
          <button
            type="button"
            aria-label="放大"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1.25)}
          >
            <Plus size={14} />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label="适应全部卡片"
            title="适应全部"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => fitAll()}
          >
            <Maximize size={13} />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label={showTimeline ? "关闭时间线" : "打开时间线"}
            aria-pressed={showTimeline}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showTimeline ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }}
          >
            <Film size={13} />
            <span className="zoom-tip" aria-hidden="true">时间线</span>
          </button>
          <button
            type="button"
            aria-label={showLayers ? "关闭图层面板" : "打开图层面板"}
            aria-pressed={showLayers}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showLayers ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }}
          >
            <Layers size={13} />
            <span className="zoom-tip" aria-hidden="true">图层</span>
          </button>
          <button
            type="button"
            aria-label={showMinimap ? "关闭小地图" : "打开小地图"}
            aria-pressed={showMinimap}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showMinimap ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); toggleMinimap(); }}
          >
            <MapIcon size={13} />
            <span className="zoom-tip" aria-hidden="true">小地图</span>
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="书签视角"
              aria-expanded={showBookmarks}
              className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showBookmarks ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
              onClick={() => { closeMenus("bookmarks"); closePanels(); setShowBookmarks((v) => !v); }}
            >
              <Bookmark size={13} />
              <span className="zoom-tip" aria-hidden="true">书签视角</span>
            </button>
          </div>
          {bookmarksPresence.mounted && activeBoardId != null && (
            <BookmarkMenu
              leaving={bookmarksPresence.leaving}
              boardId={activeBoardId}
              viewport={viewport}
              onJump={(v) => {
                animateViewport(v);
                setShowBookmarks(false);
              }}
              onClose={() => setShowBookmarks(false)}
              showNotice={showNotice}
            />
          )}
        </div>

        {showTimeline && (
          <TimelinePanel
            shots={sortedShots(nodes)}
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            readOnly={readOnly}
            onSelect={(shot) => focusNode(shot)}
            onMove={(shot, dir) => moveShotInTimeline(shot, dir)}
            onReorder={(ordered) => reorderShots(ordered)}
            onPreview={() => setTimelinePreview(true)}
            onExportSrt={() => void exportSubtitles()}
            onExportEditList={() => void exportEditList()}
            onAddShot={() => addNode("shot")}
            onClose={() => setShowTimeline(false)}
          />
        )}
        {timelinePreview && sortedShots(nodes).length > 0 && (
          <TimelinePreview
            shots={sortedShots(nodes)}
            nodes={nodes}
            edges={edges}
            onSelect={(shot) => focusNode(shot)}
            onClose={() => setTimelinePreview(false)}
          />
        )}

        {/* Minimap */}
        {showMinimap && !showTimeline && nodes.length > 0 && (
          <Minimap
            nodes={nodes}
            viewport={viewport}
            canvasW={canvasSize.w}
            canvasH={canvasSize.h}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onJump={(wx, wy) => {
              const el = canvasRef.current;
              if (!el) return;
              animateViewport({
                k: viewport.k,
                x: el.clientWidth / 2 - wx * viewport.k,
                y: el.clientHeight / 2 - wy * viewport.k,
              });
            }}
          />
        )}

        {/* On-demand right panels: 属性 / 生成 / AI — each appears
            only when its function is picked, never on selection. */}
        {inspectorPresence.mounted && renderInspector()}
        {generatePresence.mounted && renderGeneratePanel()}
        {aiPresence.mounted && renderAiChat()}

        {syncConflict && syncQuery.data && (
          <div role="alert" className="glass-panel banner-in absolute left-0 right-0 top-[68px] z-40 mx-auto flex w-fit max-w-[calc(100vw-24px)] items-center gap-2 rounded-full py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium">
            <AlertTriangle size={15} className="shrink-0 text-[var(--warning)]" />
            <span className="min-w-0 truncate">画布已在别处更新（{syncQuery.data.nodeCount} 张卡），刷新看最新版</span>
            <button type="button" aria-label="刷新画布到最新版" onClick={() => { setSyncDismissedAt(syncQuery.data?.updatedAt ?? ""); void boardQuery.refetch(); void syncQuery.refetch(); showNotice("已刷新到最新版"); }} className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-semibold text-[var(--on-accent)]">刷新</button>
            <button type="button" aria-label="暂不刷新，继续看当前版" onClick={() => setSyncDismissedAt(syncQuery.data?.updatedAt ?? "")} className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium">先不刷</button>
          </div>
        )}

        {readOnlyManual && selected && (
          <button
            type="button"
            aria-label={`给选中卡「${selected.title || "未命名"}」加批注评论`}
            onClick={() => void addCommentFor(selected)}
            className="glass-panel absolute bottom-safe-offset-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium"
            style={{ marginLeft: "-72px" }}
          >
            <MessageSquarePlus size={15} className="text-[var(--accent)]" /> 给这张卡加批注
          </button>
        )}

        {/* 与 AI 对话 capsule (Jimeng bottom-right): opens the
            composer. Selecting picture(s) is sensed right here —
            the capsule carries the first thumbnail + count, and
            the composer opens with them as reference chips. */}
        {!showAiChat && (
          <button
            type="button"
            aria-label={
              selectedImageRefs.length > 0
                ? `与 AI 对话，已选中 ${selectedImageRefs.length} 张图，打开即带上引用`
                : "与 AI 对话"
            }
            title={
              selectedImageRefs.length > 0
                ? `与 AI 对话：已选中 ${selectedImageRefs.length} 张图，打开就能带图说话`
                : "与 AI 对话：选中图片会自动带上引用"
            }
            onClick={() => setShowAiChat(true)}
            className={`glass-panel absolute bottom-safe-offset-3 right-3 text-[var(--text)] z-30 h-9 min-h-0 items-center gap-1.5 rounded-full py-0 pl-2 pr-3.5 text-[13px] font-medium sm:bottom-4 sm:right-4 sm:h-8 ${openPanel ? "hidden sm:flex" : "flex"}`}
          >
            {selectedImageRefs.length > 0 ? (
              <img
                src={
                  selectedImageRefs[0]?.thumbUrl ??
                  selectedImageRefs[0]?.imageUrl ??
                  ""
                }
                alt=""
                className="h-6 w-6 shrink-0 rounded-full object-cover"
                style={{ background: "var(--surface-2)" }}
              />
            ) : (
              <Sparkles size={14} className="ml-1.5 text-[var(--info)]" />
            )}
            与 AI 对话
            {selectedImageRefs.length > 1 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--on-accent)]">
                {selectedImageRefs.length} 张图
              </span>
            )}
          </button>
        )}

        {/* Context menu (right-click / double-click blank) */}
        {contextMenu && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-40"
              onPointerDown={() => setContextMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu(null);
              }}
            />
            <div
              role="menu"
              aria-label="画布菜单"
              className="glass-panel menu-panel menu-in absolute z-50 max-h-[calc(100vh-32px)] overflow-y-auto"
              style={{
                left: clamp(
                  contextMenu.x -
                    (canvasRef.current?.getBoundingClientRect().left ?? 0),
                  8,
                  Math.max(8, canvasSize.w - 280),
                ),
                top: clamp(
                  contextMenu.y -
                    (canvasRef.current?.getBoundingClientRect().top ?? 0),
                  8,
                  Math.max(8, canvasSize.h - 360),
                ),
                transformOrigin: "0 0",
              }}
            >
              {(() => {
                const targetNode =
                  contextMenu.nodeId != null
                    ? (nodeById.get(contextMenu.nodeId) ?? null)
                    : null;
                const close = () => setContextMenu(null);
                const at = { x: contextMenu.worldX, y: contextMenu.worldY };
                if (contextMenu.edgeId != null) {
                  return (
                    <>
                      <ContextMenuItem
                        label="编辑连线标签"
                        onClick={() => {
                          setSelectedEdgeId(contextMenu.edgeId);
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label="删除这条连线"
                        danger
                        onClick={() => {
                          if (contextMenu.edgeId != null) {
                            deleteEdge.mutate(contextMenu.edgeId);
                          }
                          close();
                        }}
                      />
                    </>
                  );
                }
                if (targetNode) {
                  const multi = selectedIds.length > 1;
                  return (
                    <>
                      <p className="truncate px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]">
                        {multi
                          ? `已选 ${selectedIds.length} 张卡`
                          : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}
                      </p>
                      {hasCardImage(targetNode) && !multi && (
                        <ContextMenuItem
                          label="放大预览图片"
                          onClick={() => {
                            setPreviewId(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
                            label={
                              targetNode.kind === "shot"
                                ? "一键生成分镜图"
                                : "AI 生成新图"
                            }
                            onClick={() => {
                              void (async () => {
                                generateFromCard.mutate({
                                  sourceNodeId: targetNode.id,
                                  instruction: "",
                                  reference: await referencePayloadFor(referenceNodeFor(targetNode, nodes, edges)),
                                });
                              })();
                              close();
                            }}
                          />
                        )}
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
                            label="多版本生成，九宫格挑选"
                            onClick={() => {
                              setVariantInstruction("");
                              setVariantNodeId(targetNode.id);
                              close();
                            }}
                          />
                        )}
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="编辑图片（裁剪 / 文字 / 圈注）"
                          onClick={() => {
                            openImageEditor(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="导出 PNG（原图 / 透明抠图）…"
                          onClick={() => {
                            openPngExport(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {multi &&
                        selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <ContextMenuItem
                            label="批量出图所选卡片"
                            onClick={() => {
                              void runBatchGenerate(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {multi &&
                        selectedNodes.some((n) => hasCardImage(n)) && (
                          <ContextMenuItem
                            label="批量导出透明 PNG（ZIP）"
                            onClick={() => {
                              void exportTransparentZip(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {!multi && targetNode.kind !== "comment" && (
                        <ContextMenuItem
                          label="加批注"
                          onClick={() => {
                            void addCommentFor(targetNode);
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <ContextMenuItem
                          label="复制提示词"
                          onClick={() => {
                            void copyNodePack(targetNode);
                            close();
                          }}
                        />
                      )}
                      <ContextMenuItem
                        label={multi ? "复制所选卡片" : "复制这张卡"}
                        hint="Ctrl+D"
                        onClick={() => {
                          duplicateSelection();
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isFavorite(n))
                            ? "收藏"
                            : "取消收藏"
                        }
                        onClick={() => {
                          toggleFavorite(
                            multi ? selectedNodes : [targetNode],
                          );
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isPinned(n))
                            ? "置顶（始终在最上面）"
                            : "取消置顶"
                        }
                        onClick={() => {
                          togglePin(multi ? selectedNodes : [targetNode]);
                          close();
                        }}
                      />
                      {targetNode.kind === "frame" && !multi ? (
                        <ContextMenuItem
                          label="导出这一组（ZIP）"
                          onClick={() => {
                            void exportZip(groupScopeOf(targetNode));
                            close();
                          }}
                        />
                      ) : (
                        <ContextMenuItem
                          label="框成一组"
                          hint="F"
                          onClick={() => {
                            createFrameAround(
                              multi ? selectedNodes : [targetNode],
                            );
                            close();
                          }}
                        />
                      )}
                      {!multi && targetNode.kind !== "frame" && (
                        <ContextMenuItem
                          label="连线到另一张卡"
                          onClick={() => {
                            setConnectFromId(targetNode.id);
                            setSelectedId(targetNode.id);
                            showNotice("再点一张卡片，就把它们连起来");
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <>
                          <ContextMenuItem label="移到最上层" onClick={() => { moveLayer(targetNode, "top"); close(); }} />
                          <ContextMenuItem label="上移一层" onClick={() => { moveLayer(targetNode, "up"); close(); }} />
                          <ContextMenuItem label="下移一层" onClick={() => { moveLayer(targetNode, "down"); close(); }} />
                          <ContextMenuItem label="移到最下层" onClick={() => { moveLayer(targetNode, "bottom"); close(); }} />
                          <ContextMenuItem
                            label={isLayerLocked(targetNode) ? "解锁卡片" : "锁定卡片"}
                            onClick={() => { toggleLayerLock(targetNode); close(); }}
                          />
                        </>
                      )}
                      <ContextMenuItem
                        label={multi ? "删除所选卡片" : "删除这张卡"}
                        hint="Del"
                        danger
                        onClick={() => {
                          deleteSelection();
                          close();
                        }}
                      />
                    </>
                  );
                }
                return (
                  <>
                    <p className="px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]">
                      {contextMenu.createOnly ? "在这里新建" : "新建卡片"}
                    </p>
                    <ContextMenuItem label="文字" hint="T" onClick={() => { addNode("text", at); close(); }} />
                    <ContextMenuItem label="图形（矩形）" onClick={() => { addNode("shape", at); close(); }} />
                    <ContextMenuItem label="UI 设计画板" onClick={() => { addNode("ui", at); close(); }} />
                    <ContextMenuItem label="主体卡" onClick={() => { addNode("subject", at); close(); }} />
                    <ContextMenuItem label="音频卡" onClick={() => { addNode("audio", at); close(); }} />
                    <ContextMenuItem label="Lottie 动画卡" onClick={() => { addNode("lottie", at); close(); }} />
                    <ContextMenuItem label="人物卡" onClick={() => { addNode("character", at); close(); }} />
                    <ContextMenuItem
                      label="上传参考图"
                      onClick={() => {
                        uploadSpotRef.current = at;
                        pickImageFor(null);
                        close();
                      }}
                    />
                    <ContextMenuItem label="镜头卡" onClick={() => { addNode("shot", at); close(); }} />
                    <ContextMenuItem label="提示词卡" onClick={() => { addNode("prompt", at); close(); }} />
                    <ContextMenuItem label="便签" onClick={() => { addNode("note", at); close(); }} />
                    <ContextMenuItem label="批注卡" onClick={() => { addNode("comment", at); close(); }} />
                    <ContextMenuItem label="分组框" onClick={() => { addNode("frame", at); close(); }} />
                    <ContextMenuItem label="IP-Adapter 节点" onClick={() => { addNode("ipadapter", at); close(); }} />
                    <ContextMenuItem label="InstantID 节点" onClick={() => { addNode("instantid", at); close(); }} />
                    {!contextMenu.createOnly && (
                      <>
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="粘贴"
                          hint="Ctrl+V"
                          onClick={() => {
                            pasteClipboard();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="全选"
                          hint="Ctrl+A"
                          onClick={() => {
                            setSelection(nodes.map((n) => n.id));
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="适应全部卡片"
                          hint="0"
                          onClick={() => {
                            fitAll();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="按类型排齐"
                          onClick={() => {
                            tidyLayout("type");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="网格排版"
                          onClick={() => {
                            tidyLayout("grid");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="检测重复图片"
                          onClick={() => {
                            void detectDuplicates();
                            close();
                          }}
                        />
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="一句话 AI 建项目"
                          onClick={() => {
                            setShowStory(true);
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="回收站"
                          onClick={() => {
                            setDataPanel("trash");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="操作记录"
                          onClick={() => {
                            setDataPanel("activity");
                            close();
                          }}
                        />
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </>
        )}

        {/* Generation queue: per-job 排队/生成中/完成/失败, ETA,
            cancel one waiting job or the whole queue, retry failures */}
        {batchGen && (() => {
          const elapsed = Math.max(0, queueNow - batchGen.startedAt);
          const finishedCount = batchGen.items.filter((i) => i.status === "done" || i.status === "failed").length;
          const eta = batchGen.finished ? null : queueEtaMs(finishedCount, batchGen.total, elapsed);
          const failedItems = batchGen.items.filter((i) => i.status === "failed");
          const statusMeta = {
            waiting: { label: "排队中", cls: "text-[var(--dim)]" },
            running: { label: "生成中", cls: "text-[var(--accent)]" },
            done: { label: "完成", cls: "text-[var(--success)]" },
            failed: { label: "失败", cls: "text-[var(--danger)]" },
            cancelled: { label: "已取消", cls: "text-[var(--dim)]" },
          } as const;
          return (
          <div
            role="status"
            aria-label="生成队列"
            className="glass-panel banner-in absolute left-2 right-2 top-[72px] z-40 mx-auto w-[min(420px,calc(100%-16px))] rounded-[20px] px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              {batchGen.finished ? (
                <Check size={16} className="shrink-0 text-emerald-500" />
              ) : (
                <Spinner size={16} className="shrink-0 text-[var(--accent)]" />
              )}
              <p className="min-w-0 flex-1 text-sm font-medium">
                {batchGen.finished
                  ? batchGen.cancelled
                    ? `${batchGen.label}已取消（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 完成）`
                    : `${batchGen.label}完成（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 成功）`
                  : `${batchGen.label}队列 ${batchGen.done}/${batchGen.total} · 正在生成「${batchGen.current}」`}
                {!batchGen.finished && (
                  <span className="block text-xs font-normal text-[var(--dim)]">
                    {generationCostHint(batchGen.total)} · 已用 {formatDurationMs(elapsed)}{eta != null ? ` · 预计还需 ${formatDurationMs(eta)}` : " · 第一张出来后显示预计时间"}
                  </span>
                )}
              </p>
              <button
                type="button"
                aria-label={queueExpanded ? "收起生成队列明细" : "展开生成队列明细"}
                aria-expanded={queueExpanded}
                onClick={() => setQueueExpanded((v) => !v)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
              >
                <ChevronDown size={15} className={`chevron-rotate ${queueExpanded ? "rotate-180" : ""}`} />
              </button>
              {!batchGen.finished && (
                <button
                  type="button"
                  aria-label="取消整个生成队列"
                  onClick={() => { batchCancelRef.current = true; }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium"
                >
                  <Square size={12} /> 取消队列
                </button>
              )}
              {batchGen.finished && failedItems.length > 0 && (
                <button
                  type="button"
                  aria-label="重试生成队列里失败的任务"
                  onClick={() => {
                    const jobs = failedItems.map((it) => ({
                      key: it.key, nodeId: it.nodeId, title: it.title,
                      instruction: it.instruction, orientation: it.orientation,
                      titleOverride: it.titleOverride,
                    }));
                    void runGenerationQueue(`${batchGen.label}重试`, jobs);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                >
                  <RefreshCw size={12} /> 重试失败 {failedItems.length}
                </button>
              )}
              {batchGen.finished && (
                <button
                  type="button"
                  aria-label="关闭生成队列"
                  onClick={() => setBatchGen(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${batchGen.total > 0 ? Math.round((batchGen.done / batchGen.total) * 100) : 0}%` }}
              />
            </div>
            {queueExpanded && (
              <ul className="mt-2 max-h-44 space-y-0.5 overflow-y-auto" aria-label="生成队列明细">
                {batchGen.items.map((it, idx) => (
                  <li key={it.key} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] hover:bg-[var(--surface-2)]">
                    <span className="w-5 shrink-0 text-center text-xs tabular-nums text-[var(--dim)]">{idx + 1}</span>
                    {it.status === "running"
                      ? <Spinner size={14} className="shrink-0 text-[var(--accent)]" />
                      : it.status === "done"
                        ? <Check size={14} className="shrink-0 text-[var(--success)]" />
                        : it.status === "failed"
                          ? <AlertTriangle size={14} className="shrink-0 text-[var(--danger)]" />
                          : <Clock size={14} className="shrink-0 text-[var(--dim)]" />}
                    <span className="min-w-0 flex-1 truncate">{it.title}</span>
                    <span className={`shrink-0 text-xs font-medium ${statusMeta[it.status].cls}`}>
                      {statusMeta[it.status].label}{it.attempts > 0 && it.status === "running" ? " · 自动重试中" : it.attempts > 0 && it.status === "failed" ? " · 已自动重试" : ""}
                    </span>
                    {!batchGen.finished && it.status === "waiting" && (
                      <button
                        type="button"
                        aria-label={`取消排队任务「${it.title}」`}
                        onClick={() => {
                          batchSkipRef.current.add(it.key);
                          setBatchGen((prev) => prev
                            ? { ...prev, items: prev.items.map((x) => x.key === it.key ? { ...x, status: "cancelled" as const } : x) }
                            : prev);
                        }}
                        className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                      >
                        取消
                      </button>
                    )}
                    {batchGen.finished && it.status === "failed" && (
                      <button
                        type="button"
                        aria-label={`重试失败任务「${it.title}」`}
                        onClick={() => void runGenerationQueue(`${batchGen.label}重试`, [{
                          key: it.key, nodeId: it.nodeId, title: it.title,
                          instruction: it.instruction, orientation: it.orientation,
                          titleOverride: it.titleOverride,
                        }])}
                        className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]"
                      >
                        重试
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          );
        })()}

        {/* Duplicate-image cleanup */}
        {duplicateGroups != null && (
          <aside
            aria-label="重复图片检测结果"
            className="glass-panel list-in absolute inset-x-3 top-[72px] z-40 flex max-h-[74%] flex-col rounded-[24px] sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[360px]"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
              <CopyCheck size={17} className="text-[#fb7185]" />
              <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
                重复图片
                <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                  {duplicateGroups.length} 组
                </span>
              </h2>
              <button
                type="button"
                aria-label="关闭重复图片面板"
                onClick={() => setDuplicateGroups(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
              >
                <X size={17} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {duplicateGroups.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm leading-relaxed text-[var(--dim)]">
                  没有发现重复图片，画布很干净。
                </p>
              ) : (
                duplicateGroups.map((group, gi) => {
                  // Precomputed once per group render instead of
                  // scanning every edge for every card in the sort.
                  const edgeCounts = new Map<number, number>();
                  for (const e of edges) {
                    edgeCounts.set(e.fromId, (edgeCounts.get(e.fromId) ?? 0) + 1);
                    if (e.toId !== e.fromId)
                      edgeCounts.set(e.toId, (edgeCounts.get(e.toId) ?? 0) + 1);
                  }
                  const edgeCountOf = (id: number) => edgeCounts.get(id) ?? 0;
                  const suggested = [...group].sort((a, b) =>
                    duplicateKeeperScore({ title: b.title, data: b.data, edgeCount: edgeCountOf(b.id) }) -
                    duplicateKeeperScore({ title: a.title, data: a.data, edgeCount: edgeCountOf(a.id) }),
                  )[0];
                  const keeperId = duplicateKeeper[gi] ?? suggested?.id ?? group[0]?.id;
                  return (
                  <div
                    key={gi}
                    className="mb-3 rounded-2xl bg-[var(--surface-2)] p-3"
                  >
                    <p className="text-xs font-medium text-[var(--dim)]">
                      第 {gi + 1} 组 · {group.length} 张相同/近似图片 · 点「保留」选合并到哪张
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.map((n) => (
                        <div key={n.id} className="w-[76px]">
                          <button
                            type="button"
                            aria-label={`定位到${n.title || "未命名"}`}
                            onClick={() => focusNode(n)}
                            className="block w-full text-left"
                          >
                            {n.imageUrl && (
                              <img
                                src={n.thumbUrl ?? n.imageUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className={`h-[72px] w-[72px] rounded-xl object-cover ${keeperId === n.id ? "ring-2 ring-[var(--accent)]" : ""}`}
                              />
                            )}
                            <span className="mt-1 block truncate text-[11px] text-[var(--dim)]">
                              {n.title || "未命名"}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`合并时保留「${n.title || "未命名"}」`}
                            aria-pressed={keeperId === n.id}
                            onClick={() => setDuplicateKeeper((prev) => ({ ...prev, [gi]: n.id }))}
                            className={`mt-1 w-full rounded-full px-2 py-1 text-[11px] font-semibold ${keeperId === n.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}
                            style={{ minHeight: 0 }}
                          >
                            {keeperId === n.id ? "保留这张" : "保留"}
                            {suggested?.id === n.id ? " · 推荐" : ""}
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label={`合并第 ${gi + 1} 组重复图片到保留卡`}
                      disabled={duplicateMerging}
                      onClick={() => void mergeDuplicateGroup(group, keeperId ?? group[0]?.id ?? 0)}
                      className="mt-2.5 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {duplicateMerging ? "合并中…" : `合并到保留卡（标签/字段/连线不丢，删其余 ${group.length - 1} 张）`}
                    </button>
                    <button
                      type="button"
                      aria-label={`不合并，直接删除第 ${gi + 1} 组其余重复卡`}
                      disabled={duplicateMerging}
                      onClick={() => {
                        const extras = group.filter((n) => n.id !== keeperId).map((n) => n.id);
                        deleteNodes.mutate(extras);
                        setDuplicateGroups((prev) =>
                          prev ? prev.filter((_, i) => i !== gi) : prev,
                        );
                      }}
                      className="mt-1.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--danger)] disabled:opacity-50"
                    >
                      不合并，直接删其余 {group.length - 1} 张
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Version history */}
        {showHistory && (
          <HistoryPanel
            snapshots={snapshotsQuery.data?.snapshots ?? []}
            loading={snapshotsQuery.isPending}
            loadError={snapshotsQuery.isError}
            onRetryLoad={() => void snapshotsQuery.refetch()}
            saving={createSnapshot.isPending}
            restoring={restoreSnapshot.isPending}
            onClose={() => setShowHistory(false)}
            onSaveManual={(name) => createSnapshot.mutate(name)}
            onRestore={(id) => restoreSnapshot.mutate(id)}
            onDelete={(id) => deleteSnapshot.mutate(id)}
            currentNodes={nodes.map((n) => ({
              id: n.id, title: n.title, kind: n.kind,
              x: n.x, y: n.y, w: n.w, h: n.h,
              hash: stableDataHash(n.data), imageBlobKey: n.imageBlobKey,
            }))}
          />
        )}

        {/* Image preview */}
        {previewId != null && (
          <ImagePreview
            nodes={nodes.filter((n) => hasCardImage(n))}
            currentId={previewId}
            onSelect={setPreviewId}
            onClose={() => setPreviewId(null)}
            onCopy={(n) => void copyNodePack(n)}
            onNotice={showNotice}
            onFocus={(n) => {
              setPreviewId(null);
              focusNode(n);
            }}
            onEdit={
              readOnly
                ? undefined
                : (n) => {
                    setPreviewId(null);
                    openImageEditor(n.id);
                  }
            }
            onExportPng={(n) => {
              setPreviewId(null);
              openPngExport(n.id);
            }}
          />
        )}

        {/* One-sentence AI project */}
        {showStory && (
          <StoryProjectDialog
            onClose={() => setShowStory(false)}
            showNotice={showNotice}
            onCreated={(id, name, nodeCount) => {
              setShowStory(false);
              invalidateBoard();
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              showNotice(
                `AI 已建好「${name}」：人物与分镜卡排好了（${nodeCount} 张），逐张检查改好再生成`,
              );
            }}
          />
        )}

        {/* Multi-variant picker */}
        {variantNodeId != null &&
          (() => {
            const target = nodeById.get(variantNodeId);
            if (!target) return null;
            return (
              <VariantPicker
                node={target}
                referenceNode={referenceNodeFor(target, nodes, edges)}
                initialInstruction={variantInstruction}
                locked={isLocked(target)}
                onClose={() => setVariantNodeId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onPlaced={(id) => setSelectedId(id)}
              />
            );
          })()}

        {batchDialog && selectedNodes.length > 1 && (
          <BatchEditDialog
            mode={batchDialog}
            nodes={selectedNodes}
            onClose={() => setBatchDialog(null)}
            onApply={(updates) => {
              batchUpdateNodes.mutate({ updates });
              showNotice(batchDialog === "rename" ? `已重命名 ${updates.length} 张卡` : `已更新 ${updates.length} 张卡的标签`);
              logClient(batchDialog === "rename" ? "批量重命名" : "批量打标签", `${updates.length} 张卡`);
            }}
          />
        )}
        {angleNodeId != null && (() => {
          const target = nodeById.get(angleNodeId);
          if (!target) return null;
          return (
            <MultiAngleDialog
              node={target}
              referenceNode={referenceNodeFor(target, nodes, edges)}
              onClose={() => setAngleNodeId(null)}
              onCreateSlots={() => void createAngleSlots(target)}
              onRun={(keys) => void runMultiAngle(target, keys)}
            />
          );
        })()}

        {/* Image editor */}
        {imageEditId != null &&
          (() => {
            const target = nodeById.get(imageEditId);
            if (!target || !target.imageUrl) return null;
            return (
              <ImageEditor
                key={`${target.id}-${imageEditTab}`}
                node={target}
                initialTab={imageEditTab}
                locked={isLocked(target)}
                onClose={() => setImageEditId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onSelectNode={(id) => setSelectedId(id)}
              />
            );
          })()}

        {/* Single-image PNG export / fine cutout */}
        {pngExportId != null &&
          (() => {
            const target = nodeById.get(pngExportId);
            if (!target || !target.imageUrl) return null;
            return (
              <PngExportDialog
                key={`${target.id}-${pngExportMode}`}
                node={target}
                initialMode={pngExportMode}
                canSave={!readOnly}
                onClose={() => setPngExportId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onSelectNode={(id) => setSelectedId(id)}
                onLog={logClient}
              />
            );
          })()}

        {/* Trash / activity / backup */}
        {dataPanel && (
          <DataPanel
            tab={dataPanel}
            onTab={setDataPanel}
            onClose={() => setDataPanel(null)}
            activeBoardId={activeBoardId}
            activeBoardName={activeBoard?.name ?? ""}
            showNotice={showNotice}
            invalidate={invalidateBoard}
            onSwitchBoard={(id) => {
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
            }}
            autoBackup={autoBackup}
            onAutoBackupChange={(patch) =>
              saveAutoBackup({ ...autoBackup, ...patch })
            }
            onBackupNow={() => {
              saveAutoBackup({
                ...autoBackup,
                lastAt: Date.now(),
                lastKey:
                  activeBoardId != null
                    ? `${activeBoardId}:${boardStateKey({ nodes: serverNodes, edges })}`
                    : autoBackup.lastKey,
              });
              logClient("手动备份", `「${activeBoard?.name ?? "项目"}」资产包 ZIP`);
              void exportZip();
            }}
            backupBusy={exportBusy != null}
            offlineQueueCount={offlineQueue.length}
            onSyncNow={() => void replayQueue()}
            perf={{
              openMs: boardOpenMs,
              nodeCount: nodes.length,
              imageCount: nodes.filter((n) => hasCardImage(n)).length,
              visibleCount: visibleNodes.length,
              smoothMode,
            }}
            onToggleSmoothMode={toggleSmoothMode}
            onDetectDuplicates={() => { setDataPanel(null); void detectDuplicates(); }}
          />
        )}

        {/* Saved card templates （更多工具 → 卡片模板） */}
        {showTemplates && (
          <CardTemplatesPanel
            activeBoardId={activeBoardId}
            templateSpot={() => {
              const c = centerWorld();
              return { x: c.x - 140, y: c.y - 160 };
            }}
            onApplied={(node) => {
              setSelectedId(node.id);
              markFreshNode(node.id);
              revealSpot(node.x, node.y, node.w, node.h);
            }}
            onClose={() => setShowTemplates(false)}
            invalidate={invalidateBoard}
            showNotice={showNotice}
          />
        )}

        {/* UI design mode: Figma-style editor + AI generate */}
        {uiEditorId != null && nodeById.get(uiEditorId)?.kind === "ui" && (
          <UiDesignEditor
            nodeId={uiEditorId}
            title={nodeById.get(uiEditorId)?.title ?? "UI 设计"}
            designJson={nodeById.get(uiEditorId)?.data.uiDesign ?? ""}
            readOnly={readOnly}
            flowTargets={nodes
              .filter((n) => n.kind === "ui" && n.id !== uiEditorId)
              .map((n) => ({ nodeId: n.id, title: n.title || "UI 画板" }))}
            onSave={async (design) => {
              const node = nodeById.get(uiEditorId);
              if (!node) return;
              await updateNode.mutateAsync({
                id: node.id,
                title: design.name.slice(0, 80) || node.title,
                data: { ...node.data, uiDesign: serializeDesign(design) },
                ...(node.w !== design.frame.w || node.h !== design.frame.h
                  ? { w: design.frame.w, h: design.frame.h }
                  : {}),
              });
            }}
            onClose={() => setUiEditorId(null)}
            showNotice={showNotice}
          />
        )}
        {showUiGenerate && (
          <UiGenerateDialog
            onCreated={(title, design) => {
              setShowUiGenerate(false);
              addNode("ui", undefined, {
                title: title.slice(0, 80) || "UI 设计",
                w: design.frame.w,
                h: design.frame.h,
                data: { uiDesign: serializeDesign(design) },
              });
              showNotice("UI 界面已生成，选中卡片点顶栏「UI 设计」打开编辑器");
            }}
            onClose={() => setShowUiGenerate(false)}
            showNotice={showNotice}
          />
        )}

        {/* Prototype preview: multi-board flow, tap to jump */}
        {prototypeStartId != null && (
          <PrototypePreview
            screens={nodes
              .filter((n) => n.kind === "ui")
              .map((n) => ({
                nodeId: n.id,
                title: n.title || "UI 画板",
                design: parseDesign(n.data.uiDesign),
              }))}
            startNodeId={prototypeStartId}
            flowEdges={edges
              .filter((e) =>
                nodeById.get(e.fromId)?.kind === "ui" &&
                nodeById.get(e.toId)?.kind === "ui",
              )
              .map((e) => ({ fromId: e.fromId, toId: e.toId, label: e.label ?? "" }))}
            onClose={() => setPrototypeStartId(null)}
            onLocate={(id) => {
              setPrototypeStartId(null);
              const target = nodeById.get(id);
              if (target) focusNode(target);
            }}
          />
        )}

        {/* Help */}
        {helpPresence.mounted && (
          <div
            className={`${helpPresence.leaving ? "backdrop-out leaving" : "backdrop-in"} absolute inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-6`}
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setShowHelp(false)}
          >
            <div
              role="dialog"
              aria-label="使用帮助"
              className={`glass-panel ${helpPresence.leaving ? "dialog-out" : "dialog-in"} max-h-[86%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-6 pb-safe-offset-6 pt-6 sm:rounded-[24px]`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold tracking-tight">怎么用这块画布</h2>
                <button
                  type="button"
                  aria-label="关闭帮助"
                  onClick={() => setShowHelp(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  aria-label="重新看三步新手引导"
                  onClick={() => {
                    setShowHelp(false);
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                  variant="primary"
                >
                  <MousePointerClick size={15} /> 三步新手引导
                </Button>
                <Button
                  type="button"
                  aria-label="打开全局搜索"
                  onClick={() => {
                    setShowHelp(false);
                    setShowSearch(true);
                  }}
                  variant="ghost"
                >
                  <Search size={15} /> 全局搜索
                  <span className="kbd">Ctrl K</span>
                </Button>
              </div>
              <div className="mt-2 divide-y divide-[var(--border)] text-sm leading-relaxed">
                <HelpSection title="图形、层级、音频、时间线、主体">
                  <p className="pb-3 text-[var(--dim)]">
                    图形：左侧工具条图形按钮建矩形/圆形/三角/菱形/线条/箭头，选中顶栏改类型、填充、描边、圆角、透明度和旋转，拖拽缩放，属性里可写图形内文字。
                    图层：选中一张卡，左下角图层按钮打开的是这张卡内部的图层——背景、图片、文字、图形、描边各一层，可显示隐藏、锁定、调透明度、拖动排序，点文字层直接改字、点图片层换图或抠图；还能添加独立的文字层和图形层，在卡上拖动定位，不烧进图片，导出时自动合并。没选中卡时同一面板是卡片列表，管画布上卡片的叠放顺序，也可拖动排序、隐藏、锁定卡片防误拖；选中卡顶栏「更多 → 卡片层级」也能移到最上/上移/下移/最下，点选卡片不会自动置顶。
                    音频：「更多工具 → 音频」上传配音/音效/配乐（也可拖文件进画布），卡上看波形、播放、时长；连到镜头卡或在镜头属性里点选引用，导出分镜表会带音频信息。
                    时间线：左下角时间线按钮打开底部三轨（视频/字幕/音频对齐），镜头按镜号排、宽度按时长，带转场与质检标记，拖动或左右箭头调序，点镜头定位画布，点预览按顺序播图片加字幕（连了音频会按混音音量一起播），轨头可导出字幕 SRT 和剪辑清单。图片动画：选中图片/人物/主体/镜头卡点顶栏播放图标，选推拉摇移、呼吸、弹跳等预设，调时长速度循环幅度，预览播放后导出 GIF、WebP 动图、MP4 短片或 Lottie JSON（预设转关键帧、图片内嵌）；一键动态表情包套弹跳透明 GIF，多选卡片可批量打包表情包 ZIP；设了动画的图在时间线预览里和字幕、音频同轨对齐播放，剪辑清单也会标注。Lottie：左侧「更多工具 → Lottie 动画」导入 AE Bodymovin / LottieFiles 的 .json（也可直接拖进画布），画布上自动播放，属性面板调速度与循环（循环/往返/单次），可导出 Lottie JSON 或 HTML 播放页；资产包 ZIP 收进 lottie/ 文件夹。UI 设计组件库有 Lottie 动画占位组件，导出代码带 lottie-web 播放器引用和占位 animation.json，换成自己的文件同名替换即可。
                    主体：「更多工具 → 主体」建主体卡，挂多张参考图、写一致性提示词并可锁定；资产管理「主体库」汇总所有项目的主体，镜头属性里点选引用或主体库里「引用到镜头」，生成和导出自动带主体提示词。
                  </p>
                </HelpSection>
                <HelpSection title="UI 设计（App / Web 界面）">
                  <p className="pb-3 text-[var(--dim)]">
                    左侧「更多工具 → UI 设计」建一张画板卡（手机 390×844 等尺寸），或「AI 生成 UI」一句话出界面（如「记账 App 首页深色」）。选中卡点顶栏「UI 设计」或双击卡片打开编辑器：左侧组件库 30 个模块（导航栏、表单、指标行、定价、聊天、表格等）和图层树，中间拖拽缩放元素，右侧改属性、主题令牌（主色/背景/圆角全局生效）、AI 改稿与品评（对比度/越界/点击区可一键修复），导出 HTML、React+Tailwind、设计令牌 CSS 和 design.json。编辑器里 Ctrl+Z 撤销、Delete 删除、Ctrl+D 复制、方向键微移。选中元素可切组件状态（默认/按下/禁用），一键生成三状态变体行并排评审，导出带 data-state 和 disabled。多画板流程：在编辑器属性里给按钮设置「点击跳转」目标画板，或在画布上用连线连两张 UI 画板，选中卡点顶栏「原型」预览，点蓝框区域跳转、可返回，底部流程条也能沿连线走。
                  </p>
                </HelpSection>
                <HelpSection title="全局搜索与最近使用">
                  <p className="pb-3 text-[var(--dim)]">
                    按 Ctrl+K（或点右上角搜索）打开全局搜索：卡片名、提示词、标签、项目名一起搜，
                    本项目和其他项目的卡都能找到，点结果直接飞过去并高亮；上下方向键选、回车打开。
                    空格分词多关键词一起匹配（如「小鹿 定稿」），#标签只搜标签（如「#定稿」），
                    -词排除（如「小鹿 -森林」），双引号包住的是完整短语、空格不拆词
                    （如「"小鹿 lumi"」只找连着写的，-「"完整短语"」排除整句）；
                    节点列表和资产库搜索同样支持。
                    不输入时显示最近搜索、最近用过的卡和收藏/置顶的常用卡。
                  </p>
                </HelpSection>
                <HelpSection title="反馈、撤销与防误操作">
                  <p className="pb-3 text-[var(--dim)]">
                    保存、生成、导出都有明确状态提示；操作失败会说明原因并给「重试」按钮。
                    删除卡片后提示里有「撤销」，点一下就恢复；删除项目、彻底删除回收站、
                    恢复旧版本这类危险操作都要二次确认，不会一碰就没。
                  </p>
                </HelpSection>
                <HelpSection title="画布操作">
                  <p className="pb-3 text-[var(--dim)]">
                    鼠标拖动空白处框选多张卡（Shift 加选）；左侧抓手工具（H）按住任意位置拖动画布，选择模式下按住空格或中键临时抓手，触摸拖动平移、双指捏合缩放；滚轮、双指捏合缩放；双击空白处在该位置新建卡片，右键打开菜单；拖卡片时粉色参考线吸附对齐，间距会吸附到 8/16/24/32 等常用值并标注与邻居的实时距离；拖到屏幕边缘画布平滑自动滚动，越往边越快；双击图片卡放大预览，可左右切换。
                  </p>
                </HelpSection>
                <HelpSection title="快捷键与批量操作">
                  <p className="pb-3 text-[var(--dim)]">
                    Ctrl+Z 撤销、Ctrl+Shift+Z 重做；Ctrl+C / Ctrl+V 复制粘贴卡片（也能直接粘贴剪贴板里的图片）；Ctrl+D
                    复制所选；Ctrl+A 全选；Delete 删除；方向键微调位置（Shift 加速）；F
                    把所选框成一组；0 适应全部；Tab 依次选卡、回车打开属性、? 打开快捷键面板；Ctrl+K 是搜索加命令面板（输入 &gt; 只看命令，如新建卡、图层、主题、导出）。框选后选区上方会出现批量顶栏，可批量出图、导出、分组、对齐（左/中/右/顶/中/底、横纵等距分布、横排/竖排等距 24）、删除，更多里有批量重命名（前缀加编号或查找替换）和批量打标签。
                  </p>
                </HelpSection>
                <HelpSection title="分组框、标签与收藏">
                  <p className="pb-3 text-[var(--dim)]">
                    选中几张卡点多选工具条「框成一组」或按 F，就能框成一组：拖分组框整组移动，选中分组框可单独导出这一组（ZIP / PNG /
                    Markdown）。每张卡在属性面板「属性」组里打标签（分类和标签在同一行），收藏在卡片顶栏「更多」菜单里；顶部「资产管理 → 画布资产」按分组和类型列出全部卡，可按类型、标签、收藏筛选，点结果会飞过去并高亮，点眼睛隐藏/显示。
                  </p>
                </HelpSection>
                <HelpSection title="版本历史">
                  <p className="pb-3 text-[var(--dim)]">
                    画布会自动保存版本快照（打开时和编辑过程中），点右上角「更多 → 版本历史」查看；也可以手动保存一个命名版本。每个版本可「预览对比」：看该版本图片缩略图，并与当前画布对比新增/删除/改动/移动，恢复前先看清会发生什么；选入两个版本还能互相对比。恢复旧版本前会自动备份当前状态，不怕恢复错。
                  </p>
                </HelpSection>
                <HelpSection title="人物资产怎么做">
                  <p className="pb-3 text-[var(--dim)]">
                    一张人物卡 = 一个角色的底稿：外貌、服装、气质写具体，点「AI
                    扩写英文提示词」生成一致性提示词，再上传或 AI
                    生成定妆参考图。之后每集生成视频，都粘贴同一段提示词、用同一张参考图，人物就不容易变脸。
                  </p>
                </HelpSection>
                <HelpSection title="镜头与连线">
                  <p className="pb-3 text-[var(--dim)]">
                    新建镜头卡写场景、动作、运镜；选中人物卡点「连线」再点镜头卡，复制镜头提示词时会自动带上出场人物和连线提示词卡的内容，检查器「首尾帧与视频提示词」里能预览拼好的全文。连线中间有关系标签（如「出场」「参考图」），点标签可改文字或删除连线。
                  </p>
                </HelpSection>
                <HelpSection title="IP-Adapter / InstantID 节点">
                  <p className="pb-3 text-[var(--dim)]">
                    点左侧工具条「更多工具」里的适配器可以加两种节点：IP-Adapter
                    用参考图锁人物外观、服装与风格；InstantID
                    用一张正脸图锁身份，仅支持 SDXL。把节点和人物卡连线，导出时会带上人物提示词；
                    多个适配器按画布上从左到右的顺序串联。节点上可以上传参考图预览，
                    参数（权重、强度、噪声等）选中后点顶栏属性图标，在面板里改。
                  </p>
                </HelpSection>
                <HelpSection title="卡片上直接生成">
                  <p className="pb-3 text-[var(--dim)]">
                    选中人物卡，点顶栏的生成图标打开生成面板，写想要的表情/动作（如「挥手打招呼」），按人物一致性提示词出图，结果自动落成新卡并连回来；镜头卡在生成面板点「生成分镜图」会拼出场人物和镜头字段。参考图卡没有备注框，在生成面板写一句想生成什么即可（不写就按卡名生成）。资产批量导入：左侧「更多工具 → 批量导入 / 导入文件夹」，或把多个文件、整个文件夹直接拖进画布（单批最多 60 个，图片/音频/Lottie 混选也行，不支持的自动跳过并计数），导入的卡按网格排在落点周围；复制多个文件粘贴进来同样批量导入。生成历史也在生成面板里，点一张可和本卡图对比、放回画布、设为本卡图或删记录；点两张的「对比」可并排选优，多版本挑选里同样可选两版并排对比。批量出图和多角度共用生成队列：顶部逐项显示排队/生成中/完成/失败、将消耗几次生成和预计剩余时间，排队的可单独取消，网络等临时失败会自动重试 1 次，再失败可单独或整批手动重试；「多版本 4 / 9」「换到本卡」「扩写提示词」收在生成面板的「高级设置」里。当前生成通道按文字提示词出图，不直接传参考图，提示词越具体越像。
                  </p>
                </HelpSection>
                <HelpSection title="模板与复用">
                  <p className="pb-3 text-[var(--dim)]">
                    点顶部项目名切换项目，名字旁的铅笔可改名；「新建画布」里可建空白画布、一句话
                    AI 建项目，或从「短剧项目 / IP 表情包 / 人物
                    IP」模板新建带预置卡片的项目。选中任意卡，在卡片顶栏「更多」菜单点「存为模板」，之后在左侧「更多工具
                    → 卡片模板」里一键放到任何项目，图片和字段一起带过去。
                  </p>
                </HelpSection>
                <HelpSection title="批注与只读预览">
                  <p className="pb-3 text-[var(--dim)]">
                    左侧工具条「更多工具 → 批注」或右键卡片「加批注」，把修改意见连到具体卡上，可标待处理/已解决。右上角「更多 → 只读预览」进入只读模式：只能平移、缩放、看图，选中卡还能加批注，演示时防误改；想发给别人看，导出资产包 ZIP 或画布 PNG。顶栏会显示同步状态；画布在别处被更新时会提示刷新，不会悄悄覆盖。
                  </p>
                </HelpSection>
                <HelpSection title="智能整理与性能">
                  <p className="pb-3 text-[var(--dim)]">
                    右上角「更多 → 智能整理」可按类型分列、按类型横排（人物一排、镜头一排）或网格排版，还能检测重复图片：选保留哪张（默认推荐信息最全的），合并时标签、字段和连线都并到保留卡再删多余的，不丢东西。上传的大图会自动压缩并生成缩略图，图片渐进加载（先模糊缩略图、大图淡入），卡片放大显示时才加载原图；卡很多时画布外面的卡不渲染。「更多 → 运行状态」有画布性能：打开耗时、卡/图片数、当前渲染数、页面内存（浏览器提供时）和流畅模式开关，画布偏重时还会主动提示。
                  </p>
                </HelpSection>
                <HelpSection title="视频分镜工作流">
                  <p className="pb-3 text-[var(--dim)]">
                    镜头卡有镜号、景别、机位、运镜、焦段、光线、节拍、时长、台词、音效/配乐、转场、运动方向、目标模型（可灵/即梦/Veo 等）和负面词，复制与导出时按目标模型格式自动拼提示词；检查器里有镜头质检清单（景别/运镜/光线/台词时长/主体/首尾帧/接缝方向），看完片段下通过/需修复/废弃结论。音频卡有说话人音色、开始偏移、音量 dB、淡入淡出和节拍点；图片卡有用途（首帧/尾帧/参考）、一致性锚点和衔接提示。右上角「更多 → 智能整理」里可一键给镜头编号；镜头检查器「首尾帧与视频提示词」里能挂首帧/尾帧图片卡（生成历史里也能一键设为首尾帧）。导出菜单「更多格式」里有分镜表
                    CSV 和逐镜提示词包，资产包 ZIP 里也会带上。
                  </p>
                </HelpSection>
                <HelpSection title="角色一致性与多角度槽位">
                  <p className="pb-3 text-[var(--dim)]">
                    人物卡面板可锁定参考图与一致性提示词：锁定后不能改，生成新表情和镜头出图时自动带上提示词、负面词和一致性备注。生成面板默认带参考图生成：自动用主体定稿图（或连线的主体图）锁定长相比例，开关就在生成按钮下面。卡片顶栏「多角度」可选正面/侧面/背面/俯视/表情集真生成，每个角度一张卡并自动填进资产槽；也可以只建槽位卡手动放图。镜头卡属性「首尾帧与视频提示词」里有导出视频包：缺首尾帧先带参考图自动生成，再把提示词、负面词、首尾帧和主体参考图打成 ZIP。
                  </p>
                </HelpSection>
                <HelpSection title="跨项目资产库">
                  <p className="pb-3 text-[var(--dim)]">
                    顶部「资产管理 → 全部资产」汇总所有项目的人物、参考图、提示词和镜头，按分类（背景/道具/场景/表情等）和关键词搜索；点「放入画布」或直接拖到画布上，就能在当前项目复用，原项目不受影响。图片卡在属性面板「属性」组里选素材分类，资产库里就按分类找。
                  </p>
                </HelpSection>
                <HelpSection title="书签视角、置顶与离线">
                  <p className="pb-3 text-[var(--dim)]">
                    左下角缩放条里的书签按钮可保存当前视角，常用区域一键跳回；小地图图标点一下开关小地图，小地图可点击或拖动跳转。重要卡在卡片顶栏「更多」菜单或右键菜单置顶，始终在最上面；分类、标签、标记色和封面图在属性面板「属性」组里改，收藏也在顶栏「更多」菜单里。网络断开时画布切到离线缓存，编辑已有卡片会保存在本机排队，恢复网络后自动同步（顶部横幅显示待同步数量）；新建卡、生成和上传需要联网。同一张卡在其他设备改过时，旧版本保存会被拦下并提示刷新，不会互相覆盖；没保存完的编辑也会留草稿，异常关闭后重开这张卡自动恢复。
                  </p>
                </HelpSection>
                <HelpSection title="AI 助手与一句话建项目">
                  <p className="pb-3 text-[var(--dim)]">
                    沉浸式全屏画布：顶部细栏左边是项目名和「资产管理」，右边是搜索、导出、更多（历史和主题收在「更多」里）；左侧浮动竖工具条是纯图标（悬停看名称）：选择、抓手、文字、图片、人物、镜头、连线、分组框、上传，更多工具里有便签、批注和适配器；左下角是缩放条，右下角是「与 AI 对话」。点「资产管理」，左侧展开独立的资产栏（不在画布里，画布自动让位）：画布资产按分组列缩略图和名称、点定位、点眼睛隐藏，全部资产汇总所有项目；收起后画布恢复全宽。选中卡片只出现蓝色描边和顶栏，不弹窗；点顶栏的属性图标才在右侧打开属性面板（名称、字段、分类标签，每组可折叠，左边缘可拖动调整宽度，双击恢复默认），点空白处收起。右下角「与 AI 对话」打开悬浮输入框：选中图片会自动作为引用出现在输入框上方（胶囊上也能看到缩略图），打字点发送，图和要求一起发到主对话，改好的新图放回画布新卡；引用可点叉去掉，换一张选中自动更新，多选带多张，没选中就是普通对话。选中一张卡时输入框里还有改提示词、想台词、拆镜头三个快捷标签，结果可一键写回卡片。深色是默认主题，顶部「更多」里可切浅色。手机上属性是底部面板，资产栏占满屏、点卡自动收起并飞过去。连线中间的加号可在两张卡之间插入新卡。改动会自动保存，顶部小字显示节点数和保存状态。动作都在选中卡片上方浮出的深色顶栏里，一排（悬停看名称）：生成、多角度、抠图、超清、编辑、导出、锁定、属性，人物卡多一个参考锁定（锁参考图和一致性提示词），镜头卡多一个首尾帧；点了哪个功能才出现对应面板或弹窗；复制、连线、收藏、替换/移除图片、存模板、置顶和删除收在顶栏「更多」菜单里，防误点；同一个功能只出现一处。选中框是蓝色，卡片名字显示在左上角；多选时顶栏变成批量操作（批量出图、批量导出、分组、对齐、锁定、删除），跟着选区走。空白画布上的「一句话
                    AI 建项目」，输入剧情梗概，人物卡和分镜卡会自动生成并排好。
                  </p>
                </HelpSection>
                <HelpSection title="批量生成与多版本挑选">
                  <p className="pb-3 text-[var(--dim)]">
                    框选多张镜头/人物卡，批量顶栏点批量出图图标排队逐个生成，顶部有进度，失败的可单独重试；右上角「更多 → 智能整理」里也能全部镜头批量出图。单张卡在生成面板「高级设置」里点「多版本 4 / 9」一次生成
                    4 或 9 版候选，九宫格里挑中意的放回画布或设为参考图。
                  </p>
                </HelpSection>
                <HelpSection title="图片编辑与标注">
                  <p className="pb-3 text-[var(--dim)]">
                    有图片的卡可点顶栏的编辑图标，做裁剪（可选比例）、文字（点图加字、添加图形、拖动定位、字体选择、弯曲字、字幕/标题/标注预设，保存为独立图层不烧进原图，导出时自动合并）、涂抹（画笔直接画、橡皮擦除）和局部重绘（涂抹选区加一句话，AI 只换涂抹区域）、圈注（在图上画圈写意见，可生成批注卡）；图层面板每层还能调混合模式和阴影，文字层可调描边颜色与宽度；画布上加文字点左侧工具条的 T（或按 T 键）再点任意位置，双击文字再编辑，选中后顶栏可改预设、字号、加粗、对齐、颜色、背景和描边，拖右下角改宽度、高度自动跟随；抠图点顶栏剪刀图标，超清（2
                    倍放大锐化）点顶栏超清图标，同一个功能只有一个入口。编辑结果点「应用」写回本卡，或「存为新卡」保留原图。单张保存到电脑点卡片顶栏的导出图标存原图 PNG，或点抠图图标（剪刀虚线）存透明 PNG（右键卡片或大图预览里也有）：抠图默认去贴纸描边（白色描边和阴影圈一起去掉），默认深色底预览检查白边；羽化、收边、去描边开关和擦除/补回笔刷收在「高级设置」里，再选原尺寸/1024/512
                    下载。多选图片卡后点多选顶栏的批量导出图标，批量抠图打包 ZIP。
                  </p>
                </HelpSection>
                <HelpSection title="回收站、操作记录、自动备份与运行状态">
                  <p className="pb-3 text-[var(--dim)]">
                    删除的卡片和整个项目先进回收站（右上角「更多」里），图片和连线可一起恢复，彻底删除才真正清理。「操作记录」能看谁改了什么（连线、版本、模板、书签、批量编辑都记）。「运行状态」看服务是否正常、待同步离线编辑、近一小时生成/AI 次数（防刷上限每分钟 60 次）、保存冲突和慢操作记录。自动备份开启后，画布有改动且到了间隔，会自动把资产包
                    ZIP 下载到你的设备；间隔和开关也在「更多」里设置。
                  </p>
                </HelpSection>
                <HelpSection title="手机手势">
                  <p className="pb-3 text-[var(--dim)]">
                    双指捏合缩放、单指拖动平移；长按卡片或空白处弹出菜单（和右键一样）；拖卡到屏幕边缘，画布会自动滚动，方便把卡拖到远处。左侧竖工具条是纯图标：选择、抓手、文字、图片、人物、镜头、连线、分组框、上传，便签、批注和适配器收在「更多工具」里。
                  </p>
                </HelpSection>
                <HelpSection title="导出与导入">
                  <p className="pb-3 text-[var(--dim)]">
                    右上角「导出」只列常用项：资产包 ZIP
                    把全部卡片图片、提示词文本和项目数据打包成一个压缩包，最适合存电脑备份；画布
                    PNG 把整块画布导成一张高清图；UI 代码包 ZIP
                    把 UI 设计画板导出为可编辑代码（选中画板只导该画板，选中图片卡只导这张图的
                    PNG / HTML 图片页，不会偷换成别的画板，没选中才导全部画板，每画板一个文件夹），含
                    HTML/CSS 单文件、React+Tailwind 组件、设计令牌 CSS 和
                    design.json，打开就能改；项目数据 JSON
                    是卡片、位置与连线的完整备份，选「导入项目
                    JSON」即可恢复成一个新项目（图片不随 JSON
                    恢复，按资产包里的 images 文件夹重新上传）。低频格式收在「更多格式」里：单文件
                    HTML、React、设计令牌、design.json、Markdown 资产包、CSV
                    资产清单、分镜表 CSV、逐镜提示词包和 ComfyUI 工作流
                    JSON（拖进 ComfyUI 即可导入，记得换成自己的底模和参考图，并先装好
                    ComfyUI_IPAdapter_plus / ComfyUI_InstantID
                    插件和对应模型）。所有导出文件名都带项目名和日期。
                  </p>
                </HelpSection>
              </div>
            </div>
          </div>
        )}

        {/* Notice: typed toast, optional 撤销/重试 action */}
        {notice && (
          <Toast notice={notice} leaving={noticeLeaving} onDismiss={dismissNotice} />
        )}

        {/* Onboarding guide */}
        {showGuide && !opening && (
          <OnboardingGuide
            step={guideStep}
            onStep={setGuideStep}
            onSkip={finishGuide}
            onFinish={finishGuide}
            onCreateCharacter={() => {
              finishGuide();
              if (!readOnly) addNode("character");
            }}
          />
        )}

        {showShortcuts && (
          <DialogShell onClose={() => setShowShortcuts(false)}>
            <div role="dialog" aria-label="快捷键面板" className="glass-panel dialog-in max-h-[88%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Keyboard size={19} className="text-[var(--accent)]" /> 快捷键</h2>
                <IconButton type="button" aria-label="关闭快捷键面板" onClick={() => setShowShortcuts(false)} variant="plain"><X size={18} /></IconButton>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                {[
                  ["Ctrl / Cmd + K", "全局搜索与命令面板（输入 > 只看命令）"],
                  ["?", "打开 / 关闭本面板"],
                  ["Tab / Shift + Tab", "依次选中下一张 / 上一张卡"],
                  ["Enter", "打开选中卡的属性面板"],
                  ["方向键（Shift 加速）", "移动选中卡 1px / 10px"],
                  ["Ctrl / Cmd + Z / Shift + Z", "撤销 / 重做"],
                  ["Ctrl / Cmd + C / V / D / A", "复制 / 粘贴 / 复制一份 / 全选"],
                  ["Delete / Backspace", "删除选中卡或连线（进回收站）"],
                  ["T", "文字工具，点画布任意位置加字"],
                  ["F", "把选中卡框成一组"],
                  ["+ / - / 0", "放大 / 缩小 / 适应全部"],
                  ["V / H", "选择工具 / 抓手工具（按住拖动画布）"],
                  ["空格 / 中键拖动", "临时抓手，平移画布"],
                  ["Esc", "关闭面板或取消选中"],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--surface-2)]">
                    <dt className="w-44 shrink-0"><span className="kbd">{key}</span></dt>
                    <dd className="min-w-0 flex-1 text-[var(--dim)]">{desc}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">键盘选中卡后，顶栏、图层方向键和属性面板都可用键盘操作；焦点环在深浅主题下都可见。</p>
            </div>
          </DialogShell>
        )}

        {/* Global search palette */}
        {showSearch && (
          <GlobalSearch
            nodes={nodes}
            boards={boards}
            activeBoardId={activeBoardId}
            recent={recentCards}
            readOnly={readOnly}
            onClose={() => setShowSearch(false)}
            onJump={jumpToCard}
            onSwitchBoard={(id) => {
              setShowSearch(false);
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              setConnectFromId(null);
            }}
            onInsert={(id) => {
              setShowSearch(false);
              void insertFromLibrary(id);
            }}
            commands={[
              { label: "新建 UI 设计画板", keywords: "ui design figma huaban jiemian 设计 界面 画板", run: () => addNode("ui") },
              { label: "原型预览（多画板流程跳转）", keywords: "prototype yuanxing liucheng tiaozhuan 原型 流程 跳转 预览", run: () => {
                const first = selected?.kind === "ui" ? selected : nodes.find((n) => n.kind === "ui");
                if (first) setPrototypeStartId(first.id);
                else showNotice("还没有 UI 画板，先建一张 UI 设计卡");
              } },
              { label: "AI 一句话生成 UI 界面", keywords: "ui ai generate figma jiemian 生成 界面", run: () => setShowUiGenerate(true) },
              { label: "新建主体卡", keywords: "subject zhuti 新建", run: () => addNode("subject") },
              { label: "新建人物卡", keywords: "character renwu 新建", run: () => addNode("character") },
              { label: "新建镜头卡", keywords: "shot jingtou 视频 新建", run: () => addNode("shot") },
              { label: "新建文字卡", keywords: "text wenzi 新建", run: () => addNode("text") },
              { label: "导入 Lottie 动画", keywords: "lottie donghua json bodymovin 动画 导入", run: () => pickLottieFor(null) },
              { label: "打开图层面板", keywords: "layers tuceng", run: () => { setShowAssets(false); setShowTimeline(false); setShowLayers(true); } },
              { label: "打开资产管理", keywords: "assets zichan", run: () => { setShowLayers(false); setShowTimeline(false); setShowAssets(true); } },
              { label: showMinimap ? "关闭小地图" : "打开小地图", keywords: "minimap xiaoditu", run: () => setShowMinimap((v) => !v) },
              { label: theme === "dark" ? "切换浅色主题" : "切换深色主题", keywords: "theme zhuti dark light", run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
              { label: "适应全部卡片", keywords: "fit quanbu 缩放", run: () => fitAll() },
              { label: "智能整理布局", keywords: "tidy zhengli 布局", run: () => tidyLayout() },
              { label: "导出 Markdown", keywords: "export daochu markdown", run: () => exportMarkdown() },
              { label: handTool ? "切换到选择工具" : "切换到抓手工具（拖动画布）", keywords: "hand grab pan zhuashou tuodong pingyi 抓手 平移", run: () => { const next = !handTool; setHandTool(next); if (next) { setConnectFromId(null); setTextToolArmed(false); } } },
              { label: "批量导入资产（多选图片/音频/Lottie）", keywords: "batch import piliang daoru 批量 导入 上传", run: () => batchInputRef.current?.click() },
              { label: "导入整个文件夹", keywords: "folder import wenjianjia 文件夹 导入", run: () => folderInputRef.current?.click() },
              { label: "打开时间线", keywords: "timeline shijianxian 时间线 镜头", run: () => { setShowAssets(false); setShowLayers(false); setShowTimeline(true); } },
              { label: "版本历史", keywords: "history versions banben 版本 历史 快照", run: () => setShowHistory(true) },
              { label: "回收站", keywords: "trash huishouzhan 回收站 删除 恢复", run: () => setDataPanel("trash") },
              { label: "运行状态与流畅模式", keywords: "ops perf liuchang 运行 状态 性能 流畅", run: () => setDataPanel("ops") },
              { label: smoothMode ? "关闭流畅模式" : "开启流畅模式（大画布更跟手）", keywords: "smooth liuchang 流畅 性能 卡顿", run: () => toggleSmoothMode(!smoothMode) },
              { label: "三步新手引导", keywords: "guide onboarding yindao 引导 新手", run: () => { setGuideStep(0); setShowGuide(true); } },
              { label: `关于 · 版本 v${APP_VERSION}`, keywords: "about version guanyu banben 关于 版本", run: () => showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`) },
              { label: "快捷键面板", keywords: "shortcuts kuaijiejian keyboard", run: () => setShowShortcuts(true) },
              { label: "使用帮助", keywords: "help bangzhu", run: () => setShowHelp(true) },
            ]}
          />
        )}
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="选择参考图文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onFileChosen(file);
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm"
        aria-label="选择音频文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onAudioChosen(file);
        }}
      />
      <input
        ref={lottieInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择 Lottie JSON 动画文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onLottieChosen(file);
        }}
      />
      <input
        ref={batchInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm,.json,application/json"
        aria-label="批量选择要导入的图片音频或 Lottie 文件"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={(el) => {
          folderInputRef.current = el;
          // webkitdirectory is not in React's attribute types.
          if (el) el.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        aria-label="选择要导入的整个文件夹"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择要导入的项目 JSON 文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onImportFile(file);
        }}
      />
    </div>
  );
}


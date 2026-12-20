// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import type { MenuKey } from "./useCanvasUiState";
import { type BoardStateSnapshot, type ContextMenuState } from "../lib/app-shared";
import { classifyImportFile } from "../lib/core";
import { KIND_META } from "../lib/kind-meta";
import { frameMembers, isLayerLocked } from "../lib/node-utils";
import { type UseMutationResult } from "@tanstack/react-query";
import { useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../lib/types";
import { isMinimapToggleKey, shortcutActionOf } from "../lib/shortcuts";
import {
  nextFocusZone,
  shouldYieldNativeKey,
  type FocusZone,
  type KeyTargetInfo,
} from "../lib/keyboard-yield";
import { readShortcuts } from "../lib/prefs";

export function useKeyboardShortcuts(props: {
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  clipboardRef: RefObject<BoardStateSnapshot | null>;
  closeMenus: (except?: MenuKey | undefined) => void;
  contextMenu: ContextMenuState | null;
  copySelectionToClipboard: () => boolean;
  createFrameAround: (targets: CanvasNode[]) => void;
  deleteEdge: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  finishGuide: () => void;
  fitAll: (animate?: boolean) => void;
  zoomToSelection: () => void;
  toggleMinimap: () => void;
  handTool: boolean;
  importFiles: (files: File[], origin?: { x: number; y: number; } | undefined) => Promise<void>;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  openPanel: { kind: "generate" | "inspector"; nodeId: number; } | null;
  pasteClipboard: () => void;
  previewId: number | null;
  readOnly: boolean;
  redo: () => void;
  revealSpot: (x: number, y: number, w: number, h: number) => void;
  selectedEdgeId: number | null;
  selectedId: number | null;
  selectedIds: number[];
  selectedNodes: CanvasNode[];
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setHandTool: (v: boolean) => void;
  setOpenPanel: Dispatch<SetStateAction<{ kind: "generate" | "inspector"; nodeId: number; } | null>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setPreviewId: Dispatch<SetStateAction<number | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setShowAiChat: Dispatch<SetStateAction<boolean>>;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowHelp: Dispatch<SetStateAction<boolean>>;
  setShowHistory: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  setShowShortcuts: Dispatch<SetStateAction<boolean>>;
  setShowTemplates: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setSpaceDown: Dispatch<SetStateAction<boolean>>;
  setTextToolArmed: Dispatch<SetStateAction<boolean>>;
  showAiChat: boolean;
  showAssets: boolean;
  showBatchAlign: boolean;
  showBatchMore: boolean;
  showBoards: boolean;
  showBookmarks: boolean;
  showExportMenu: boolean;
  showGuide: boolean;
  showHelp: boolean;
  showHistory: boolean;
  showLayers: boolean;
  showMoreTools: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showSearch: boolean;
  showShapeMenu: boolean;
  showShortcuts: boolean;
  showTemplates: boolean;
  showTimeline: boolean;
  showTopMore: boolean;
  spaceDownRef: RefObject<boolean>;
  textToolArmed: boolean;
  undo: () => void;
  zoomStep: (factor: number) => void;
}) {
  const {
    batchUpdateNodes, clipboardRef, closeMenus, contextMenu, copySelectionToClipboard, createFrameAround,
    deleteEdge, deleteSelection, duplicateSelection, finishGuide, fitAll, zoomToSelection, toggleMinimap, handTool,
    importFiles, nodeById, nodes, openPanel, pasteClipboard, previewId,
    readOnly, redo, revealSpot, selectedEdgeId, selectedId, selectedIds,
    selectedNodes, setConnectFromId, setContextMenu, setHandTool, setOpenPanel, setOverrides,
    setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, setShowAiChat, setShowAssets,
    setShowHelp, setShowHistory, setShowLayers, setShowSearch, setShowShortcuts, setShowTemplates,
    setShowTimeline, setSpaceDown, setTextToolArmed, showAiChat, showAssets, showBatchAlign,
    showBatchMore, showBoards, showBookmarks, showExportMenu, showGuide, showHelp,
    showHistory, showLayers, showMoreTools, showNotice, showSearch, showShapeMenu,
    showShortcuts, showTemplates, showTimeline, showTopMore, spaceDownRef, textToolArmed,
    undo, zoomStep,
  } = props;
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
      // v1.6.8 keyboard contract: Tab/Space/Enter/arrows belong
      // to the focused control / dialog / menu first; the canvas
      // claims them only from canvas focus with no overlay open
      // (lib/keyboard-yield.ts shouldYieldNativeKey).
      const interactiveEl = target?.closest?.(
        'button,a[href],input,textarea,select,summary,[contenteditable="true"],[role="button"],[role="link"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[role="slider"],[role="spinbutton"],[role="listbox"],[role="option"],[role="combobox"],[role="textbox"],[role="searchbox"]',
      ) as HTMLElement | null | undefined;
      const keyInfo: KeyTargetInfo = {
        tagName: interactiveEl?.tagName ?? target?.tagName,
        role: interactiveEl?.getAttribute?.("role") ?? target?.getAttribute?.("role"),
        isContentEditable: target?.isContentEditable ?? false,
        inDialog: target?.closest?.('[role="dialog"]') != null,
        inMenu: target?.closest?.('[role="menu"]') != null,
        isCard: target?.closest?.(".node-card") != null,
      };
      const overlayOpen =
        contextMenu != null || openPanel != null || previewId != null ||
        showSearch || showHistory || showAiChat || showShortcuts ||
        showHelp || showTemplates || showTimeline || showLayers ||
        showAssets || showBookmarks || showShapeMenu || showBoards ||
        showExportMenu || showTopMore || showMoreTools ||
        showBatchMore || showBatchAlign;
      const yieldNative = shouldYieldNativeKey(e.key, keyInfo, overlayOpen);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setShowSearch((v) => !v);
        return;
      }
      if (e.code === "Space" && !typing && !yieldNative) {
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
      if (e.key === "?" && !typing && !keyInfo.inDialog && !keyInfo.inMenu) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      // F6 / Shift+F6 (review 147): rotate focus top bar -> left
      // rail -> canvas, so chrome is keyboard-reachable even
      // though Tab from the canvas cycles cards. Once focus is on
      // a chrome button, Tab walks it natively (yield rule).
      if (e.key === "F6" && !typing && !keyInfo.inDialog && !keyInfo.inMenu) {
        e.preventDefault();
        const zoneEls: Partial<Record<FocusZone, HTMLElement | null>> = {
          topbar: document.querySelector<HTMLElement>("header.chrome-top"),
          rail: document.querySelector<HTMLElement>('nav[aria-label="添加卡片"]'),
          canvas: document.querySelector<HTMLElement>('[role="application"]'),
        };
        const available = (Object.keys(zoneEls) as FocusZone[]).filter(
          (z) => zoneEls[z] != null,
        );
        const current: FocusZone | null = target?.closest?.("header.chrome-top")
          ? "topbar"
          : target?.closest?.('nav[aria-label="添加卡片"]')
            ? "rail"
            : target?.closest?.('[role="application"]')
              ? "canvas"
              : null;
        const zone = nextFocusZone(available, current, e.shiftKey);
        const root = zone ? zoneEls[zone] : null;
        if (root && zone === "canvas") {
          root.tabIndex = -1;
          root.focus({ preventScroll: true });
        } else if (root) {
          root
            .querySelector<HTMLElement>(
              'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
            )
            ?.focus({ preventScroll: true });
        }
        return;
      }
      if (e.key === "Tab" && !typing && !yieldNative && previewId == null && nodes.length > 0) {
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
      if (e.key === "Enter" && !typing && !yieldNative && selectedId != null && previewId == null) {
        e.preventDefault();
        setOpenPanel({ kind: "inspector", nodeId: selectedId });
        return;
      }
      if (typing || previewId != null) return;
      // Shift+2 zoom to selection (Figma): e.code, not e.key —
      // Shift+2 types "@" on US layouts and "2" on others.
      // Before the readOnly guard: looking is allowed read-only,
      // same as fit / zoom. No selection falls back to fit-all
      // inside zoomToSelection.
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.code === "Digit2") {
        e.preventDefault();
        zoomToSelection();
        return;
      }
      // Alt+M minimap toggle (v1.6.2): same switch + persistence
      // as the zoom-capsule button; typing/composition already
      // returned above, read-only may still look around.
      if (isMinimapToggleKey(e)) {
        e.preventDefault();
        toggleMinimap();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // Plain tool keys never fire behind a dialog/menu.
      if ((keyInfo.inDialog || keyInfo.inMenu) && !mod) return;
      // Custom tool keys: resolved per press so a rebind in the
      // shortcut panel applies immediately.
      const toolAction = mod ? null : shortcutActionOf(readShortcuts(), e.key);
      if (
        readOnly &&
        toolAction !== "zoomIn" &&
        toolAction !== "zoomOut" &&
        toolAction !== "fit"
      ) {
        return;
      }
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
      } else if ((e.key === "Delete" || e.key === "Backspace") && !keyInfo.inDialog && !keyInfo.inMenu) {
        if (selectedEdgeId != null) {
          e.preventDefault();
          deleteEdge.mutate(selectedEdgeId);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (toolAction === "select" && !readOnly) {
        setHandTool(false);
        setTextToolArmed(false);
        setConnectFromId(null);
      } else if (toolAction === "hand" && !readOnly) {
        const next = !handTool;
        setHandTool(next);
        if (next) {
          setTextToolArmed(false);
          setConnectFromId(null);
          showNotice("抓手模式：按住任意位置拖动画布");
        }
      } else if (toolAction === "text" && !readOnly) {
        setHandTool(false);
        setTextToolArmed(true);
      } else if (toolAction === "frame" && selectedNodes.length > 0) {
        createFrameAround(selectedNodes);
      } else if (toolAction === "zoomIn") {
        zoomStep(1.25);
      } else if (toolAction === "zoomOut") {
        zoomStep(1 / 1.25);
      } else if (toolAction === "fit") {
        fitAll();
      } else if (e.key.startsWith("Arrow") && !yieldNative && selectedNodes.length > 0) {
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
  }, [
    previewId, contextMenu, showHistory, showSearch, showGuide, finishGuide,
    showBookmarks, showShapeMenu, showBoards, showExportMenu, showTopMore,
    showMoreTools, showBatchMore, showBatchAlign, showTimeline, showLayers,
    showAssets, showHelp, showTemplates, closeMenus, showAiChat, showShortcuts, selectedId, nodes, revealSpot,
    textToolArmed, readOnly, handTool, setHandTool,
    openPanel,
    selectedIds, selectedEdgeId,
    selectedNodes, nodeById, undo, redo, copySelectionToClipboard,
    pasteClipboard, duplicateSelection, deleteSelection, createFrameAround,
    zoomStep, fitAll, zoomToSelection, toggleMinimap, batchUpdateNodes, deleteEdge, setSelection,
    setSelectedId, showNotice,
  ]);

}

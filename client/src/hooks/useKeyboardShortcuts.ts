
import { applyPosOverrides, type BoardStateSnapshot, type ContextMenuState, type ShowNotice, type BatchUpdateNodesMutation, type SetSelectedId, type SetIdState, type RevealSpot, type SetBoolState, type Setter, type VoidFn, type SetOverridesFn, type SetSelectionFn, type PanelRef, type CloseMenusFn, type SetContextMenuFn, type DeleteEdgeMutation, type NodesFn, type FitAllFn, type ZoomStepFn, type BoolFn, type MoveLayerFn } from "../lib/app-shared";
import { classifyImportFile, isDotLottieFile } from "../lib/import-files";
import { KIND_META } from "../lib/kind-meta";
import { frameMembers, isLayerLocked } from "../lib/node-utils";

import { useEffect, type RefObject } from "react";
import type { CanvasNode, NodeMap, Point } from "../lib/types";
import { alignShortcutOf, groupShortcutOf, isMinimapToggleKey, layerShortcutOf, lockHideShortcutOf, shortcutActionOf, zoomShortcutOf } from "../lib/shortcuts";
import { groupIdOf } from "../lib/canvas-groups";
import type { AlignMode } from "../lib/layout-smart";
import type { StackMode } from "../lib/canvas-appearance";
import { type FlipAxis, flipKeyAxis } from "../lib/card-flip";
import { isComposingKey, isTypingTarget, nextFocusZone, shouldYieldNativeKey, type FocusZone, type KeyTargetInfo } from "../lib/keyboard-yield";
import { cycleReadingSelection } from "../lib/search-hits";
import { selectionAnnounce } from "../lib/i18n";
import { readShortcuts } from "../lib/prefs";

export function useKeyboardShortcuts(props: {
  batchUpdateNodes: BatchUpdateNodesMutation;
  canRedo: boolean;
  canUndo: boolean;
  historyBusy: boolean;
  cancelGesture: () => boolean;
  clipboardRef: RefObject<BoardStateSnapshot | null>;
  closeMenus: CloseMenusFn;
  contextMenu: ContextMenuState | null;
  copySelectionToClipboard: () => boolean;
  createFrameAround: NodesFn;
  deleteEdge: DeleteEdgeMutation;
  deleteSelection: VoidFn;
  duplicateSelection: VoidFn;
  finishGuide: VoidFn;
  flipSelection: (axis: FlipAxis) => void;
  alignSelection: (mode: AlignMode) => void;
  moveLayer: MoveLayerFn;
  stackSelection: (targets: CanvasNode[], mode: StackMode) => void;
  fitAll: FitAllFn;
  zoomToSelection: VoidFn;
  zoomActual: VoidFn;
  toggleMinimap: VoidFn;
  toggleLayerLocks: NodesFn;
  toggleHidden: NodesFn;
  groupSelection: NodesFn;
  ungroupSelection: NodesFn;
  handTool: boolean;
  selectAllWhole: VoidFn;
  importFiles: (files: File[], origin?: Point | undefined) => Promise<void>;
  nodeById: NodeMap;
  nodes: CanvasNode[];
  openPanel: PanelRef | null;
  pasteClipboard: VoidFn;
  previewId: number | null;
  readOnly: boolean;
  redo: VoidFn;
  revealSpot: RevealSpot;
  selectedEdgeId: number | null;
  selectedId: number | null;
  selectedIds: number[];
  selectedNodes: CanvasNode[];
  setConnectFromId: SetIdState;
  setContextMenu: SetContextMenuFn;
  setHandTool: BoolFn;
  setOpenPanel: Setter<PanelRef | null>;
  setOverrides: SetOverridesFn;
  setPreviewId: SetIdState;
  setSelectedEdgeId: SetIdState;
  setSelectedId: SetSelectedId;
  setSelection: SetSelectionFn;
  setShowAiChat: SetBoolState;
  setShowAssets: SetBoolState;
  setShowHelp: SetBoolState;
  setShowHistory: SetBoolState;
  setShowLayers: SetBoolState;
  setShowSearch: SetBoolState;
  setShowShortcuts: SetBoolState;
  setShowTemplates: SetBoolState;
    setSpaceDown: SetBoolState;
  setTextToolArmed: SetBoolState;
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
  showNotice: ShowNotice;
  showSearch: boolean;
  showShapeMenu: boolean;
  showShortcuts: boolean;
  showTemplates: boolean;
    showTopMore: boolean;
  spaceDownRef: RefObject<boolean>;
  textToolArmed: boolean;
  undo: VoidFn;
  zoomStep: ZoomStepFn;
}) {
  const {
    batchUpdateNodes, canRedo, canUndo, cancelGesture, clipboardRef, closeMenus, contextMenu, copySelectionToClipboard, createFrameAround, historyBusy,
    deleteEdge, deleteSelection, duplicateSelection, finishGuide, flipSelection, alignSelection, moveLayer, stackSelection, fitAll, zoomToSelection, zoomActual, toggleMinimap, toggleLayerLocks, toggleHidden, groupSelection, ungroupSelection, handTool, selectAllWhole,
    importFiles, nodeById, nodes, openPanel, pasteClipboard, previewId,
    readOnly, redo, revealSpot, selectedEdgeId, selectedId, selectedIds,
    selectedNodes, setConnectFromId, setContextMenu, setHandTool, setOpenPanel, setOverrides,
    setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, setShowAiChat, setShowAssets,
    setShowHelp, setShowHistory, setShowLayers, setShowSearch, setShowShortcuts, setShowTemplates,
    setSpaceDown, setTextToolArmed, showAiChat, showAssets, showBatchAlign,
    showBatchMore, showBoards, showBookmarks, showExportMenu, showGuide, showHelp,
    showHistory, showLayers, showMoreTools, showNotice, showSearch, showShapeMenu,
    showShortcuts, showTemplates, showTopMore, spaceDownRef, textToolArmed,
    undo, zoomStep,
  } = props;
  // ---- Keyboard shortcuts (Figma-style) ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // IME composition owns the key (incl. Ctrl+K / Escape /
      // Enter): no canvas shortcut, no preventDefault.
      if (isComposingKey(e)) return;
      const target = e.target as HTMLElement | null;
      // canvas claims them only from canvas focus with no overlay open (lib/keyboard-yield.ts
      // shouldYieldNativeKey).
      const interactiveEl = target?.closest?.(
        'button,a[href],input,textarea,select,summary,[contenteditable="true"],[role="button"],[role="link"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="checkbox"],[role="radio"],[role="switch"],[role="slider"],[role="spinbutton"],[role="listbox"],[role="option"],[role="combobox"],[role="textbox"],[role="searchbox"]',
      ) as HTMLElement | null | undefined;
      const keyInfo: KeyTargetInfo = {
        tagName: interactiveEl?.tagName ?? target?.tagName,
        role: interactiveEl?.getAttribute?.("role") ?? target?.getAttribute?.("role"),
        isContentEditable: target?.isContentEditable ?? false,
        inDialog: target?.closest?.('[role="dialog"]') != null,
        inMenu: target?.closest?.('[role="menu"]') != null,
        isCard: target?.closest?.(".node-card") != null,
      };
      const typing = isTypingTarget(keyInfo);
      const overlayOpen =
        contextMenu != null || openPanel != null || previewId != null ||
        showSearch || showHistory || showAiChat || showShortcuts ||
        showHelp || showTemplates || showLayers ||
        showAssets || showBookmarks || showShapeMenu || showBoards ||
        showExportMenu || showTopMore || showMoreTools ||
        showBatchMore || showBatchAlign;
      const yieldNative = shouldYieldNativeKey(e.key, keyInfo, overlayOpen);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Toggle: a held key must not flicker the palette.
        if (!e.repeat) {
          closeMenus();
          setShowSearch((v) => !v);
        }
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
        // Held Escape closes one layer, not every layer in turn.
        if (e.repeat) return;
        // In-flight drag/connect cancels first; typing/dialog keeps its Escape.
        if (!typing && !keyInfo.inDialog && cancelGesture()) return;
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
          showBookmarks || showShapeMenu || showBoards || showExportMenu || showTopMore || showMoreTools ||
          showBatchMore ||
          showBatchAlign
        )
          closeMenus();
        else if (showTemplates) setShowTemplates(false);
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
        if (!e.repeat) setShowShortcuts((v) => !v);
        return;
      }
      // F6 zones: Tab cycles cards from canvas, walks chrome natively once focus is there.
      if (e.key === "F6" && !typing && !keyInfo.inDialog && !keyInfo.inMenu) {
        e.preventDefault();
        const zoneEls: Partial<Record<FocusZone, HTMLElement | null>> = {
          topbar: document.querySelector<HTMLElement>("header.chrome-top"),
          rail: document.querySelector<HTMLElement>('nav[aria-label="添加卡片"]'),
          canvas: document.querySelector<HTMLElement>('[role="application"]'),
        };
        const available = (Object.keys(zoneEls) as FocusZone[]).filter((z) => zoneEls[z] != null,);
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
          root .querySelector<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',)
            ?.focus({ preventScroll: true });
        }
        return;
      }
      // Tab cycles cards in reading order; empty board lets Tab move focus natively.
      if (e.key === "Tab" && !typing && !yieldNative && previewId == null) {
        const next = cycleReadingSelection(nodes, selectedId, e.shiftKey ? -1 : 1);
        if (!next) {
          showNotice(selectionAnnounce("", "", "", 0, 0));
          return;
        }
        e.preventDefault();
        setSelectedId(next.item.id);
        setSelectedEdgeId(null);
        revealSpot(next.item.x, next.item.y, next.item.w, next.item.h);
        showNotice(selectionAnnounce(next.item.kind, KIND_META[next.item.kind].label, next.item.title, next.index, next.total, readOnly ? "readOnly" : isLayerLocked(next.item) ? "locked" : undefined));
        return;
      }
      if (e.key === "Enter" && !e.repeat && !typing && !yieldNative && !readOnly && selectedId != null && previewId == null) {
        e.preventDefault();
        setOpenPanel({ kind: "inspector", nodeId: selectedId });
        return;
      }
      if (typing || previewId != null) return;
      // Figma zoom trio Shift+1/2/0 (lib/shortcuts zoomShortcutOf);
      // zoomToSelection falls back to fit-all with no selection.
      const zoomKey = zoomShortcutOf(e);
      if (zoomKey) {
        e.preventDefault();
        if (zoomKey === "fit") fitAll();
        else if (zoomKey === "selection") zoomToSelection();
        else zoomActual();
        return;
      }
      if (isMinimapToggleKey(e)) {
        e.preventDefault();
        if (!e.repeat) toggleMinimap();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      // Plain tool keys never fire behind a dialog/menu.
      if ((keyInfo.inDialog || keyInfo.inMenu) && !mod) return;
      // Shift+H/V flip, before tool keys (Shift+H is not plain H).
      const flipAxis = flipKeyAxis(e);
      if (flipAxis) {
        e.preventDefault();
        if (!e.repeat) flipSelection(flipAxis);
        return;
      }
      // Align Alt+A/D/W/S/H/V: same alignSelection as the menu; unclaimed without selection.
      const alignMode = alignShortcutOf(e);
      const alignClaimed = alignMode != null && selectedNodes.length > 0;
      // Layer order: single=moveLayer four modes, multi=top/bottom only; unclaimed without selection.
      const layerMode = layerShortcutOf(e);
      const layerClaimed = layerMode != null && selectedNodes.length > 0 &&
        !keyInfo.inDialog && !keyInfo.inMenu;
      // Lock/hide Ctrl/Cmd+Shift+L/H: bars'/eyes' batch toggles.
      const lockHide = lockHideShortcutOf(e);
      const lockHideClaimed = lockHide != null && selectedNodes.length > 0 &&
        !keyInfo.inDialog && !keyInfo.inMenu;
      // Group/ungroup Ctrl/Cmd+G / +Shift+G: menu's groupSelection/
      // ungroupSelection; claimed only when it can act (group needs
      // 2+ cards, ungroup a grouped card), else the key stays free.
      const groupKey = groupShortcutOf(e);
      const groupClaimed = groupKey != null && !keyInfo.inDialog && !keyInfo.inMenu &&
        (groupKey === "group" ? selectedNodes.length >= 2
          : selectedNodes.some((n) => groupIdOf(n) !== ""));
      // Custom tool keys: resolved per press so a rebind in the shortcut panel applies immediately.
      const toolAction = mod || e.altKey ? null : shortcutActionOf(readShortcuts(), e.key);
      if (
        readOnly &&
        toolAction != null &&
        toolAction !== "zoomIn" &&
        toolAction !== "zoomOut" &&
        toolAction !== "fit"
      ) {
        return;
      }
      // Read-only: mutating keys stop with a notice; copy/select-all/zoom stay live.
      const mutatingKey =
        alignClaimed || layerClaimed || lockHideClaimed || groupClaimed ||
        (mod && ["z", "y", "v", "d"].includes(key)) ||
        ((e.key === "Delete" || e.key === "Backspace") &&
          !keyInfo.inDialog && !keyInfo.inMenu) ||
        (e.key.startsWith("Arrow") && !yieldNative &&
          selectedNodes.length > 0);
      if (readOnly && mutatingKey) {
        e.preventDefault();
        if (!e.repeat) showNotice("只读模式不能改卡，先退出只读");
        return;
      }
      if (alignClaimed && alignMode) {
        e.preventDefault();
        if (!e.repeat) alignSelection(alignMode);
      } else if (layerClaimed && layerMode) {
        e.preventDefault();
        const only = selectedNodes[0];
        if (selectedNodes.length === 1 && only) moveLayer(only, layerMode);
        else if (layerMode === "top" || layerMode === "bottom")
          stackSelection(selectedNodes, layerMode === "top" ? "front" : "back");
        else if (!e.repeat)
          showNotice("多选只能移到最上/最下，上移/下移一层请单选一张卡");
      } else if (groupClaimed && groupKey) {
        e.preventDefault();
        // Held key must not re-group / re-ungroup repeatedly.
        if (!e.repeat)
          (groupKey === "group" ? groupSelection : ungroupSelection)(selectedNodes);
      } else if (lockHideClaimed && lockHide) {
        e.preventDefault();
        // Held key must not toggle back and forth.
        if (!e.repeat)
          (lockHide === "lock" ? toggleLayerLocks : toggleHidden)(selectedNodes);
      } else if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        // Same gate as the top/zoom bars (disabled there):
        // nothing to undo or history busy explains itself.
        if (!canUndo || historyBusy) { if (!e.repeat) showNotice("没有可撤销的操作"); }
        else undo();
      } else if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        if (!canRedo || historyBusy) { if (!e.repeat) showNotice("没有可重做的操作"); }
        else redo();
      } else if (mod && key === "c" && !e.repeat) {
        const textSel = window.getSelection()?.toString() ?? "";
        if (!textSel && copySelectionToClipboard()) {
          e.preventDefault();
          showNotice(`已复制 ${selectedIds.length} 张卡，Ctrl+V 粘贴`);
        }
      } else if (mod && key === "v" && !e.repeat) {
        if (clipboardRef.current) {
          e.preventDefault();
          pasteClipboard();
        }
      } else if (mod && key === "d" && !e.repeat) {
        e.preventDefault();
        if (selectedNodes.length === 0) showNotice("先选中一张卡再复制");
        else duplicateSelection();
      } else if (mod && key === "a" && !e.repeat) {
        e.preventDefault();
        selectAllWhole();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !e.repeat && !keyInfo.inDialog && !keyInfo.inMenu) {
        if (selectedEdgeId != null) {
          e.preventDefault();
          deleteEdge.mutate(selectedEdgeId);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (toolAction === "select" && !e.repeat && !readOnly) {
        setHandTool(false);
        setTextToolArmed(false);
        setConnectFromId(null);
      } else if (toolAction === "hand" && !e.repeat && !readOnly) {
        const next = !handTool;
        setHandTool(next);
        if (next) {
          setTextToolArmed(false);
          setConnectFromId(null);
          showNotice("抓手模式：按住任意位置拖动画布");
        }
      } else if (toolAction === "text" && !e.repeat && !readOnly) {
        setHandTool(false);
        setTextToolArmed(true);
      } else if (toolAction === "frame" && !e.repeat) {
        if (selectedNodes.length === 0) showNotice("先选中卡片再框成一组");
        else createFrameAround(selectedNodes);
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
          return n && !isLayerLocked(n) ? [{ id, x: n.x + dx, y: n.y + dy }] : [];
        });
        if (updates.length === 0) {
          showNotice("卡片已锁定，点顶栏锁图标解锁后再移动");
          return;
        }
        applyPosOverrides(setOverrides, nodeById, updates);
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
      if (target && isTypingTarget({ tagName: target.tagName, isContentEditable: target.isContentEditable })) return;
      const pasted = Array.from(e.clipboardData?.files ?? []).filter(
        (f) => classifyImportFile(f.name, f.type) != null || isDotLottieFile(f.name),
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
    showMoreTools, showBatchMore, showBatchAlign, showLayers,
    showAssets, showHelp, showTemplates, closeMenus, showAiChat, showShortcuts, selectedId, nodes, revealSpot,
    textToolArmed, readOnly, handTool, setHandTool,
    openPanel,
    canRedo, canUndo, historyBusy, selectedIds, selectedEdgeId,
    selectedNodes, nodeById, undo, redo, copySelectionToClipboard,
    pasteClipboard, duplicateSelection, deleteSelection, createFrameAround, flipSelection, alignSelection, moveLayer, stackSelection,
    zoomStep, fitAll, zoomToSelection, zoomActual, toggleMinimap, toggleLayerLocks, toggleHidden, groupSelection, ungroupSelection, batchUpdateNodes, deleteEdge, setSelection,
    setSelectedId, showNotice,
  ]);

}

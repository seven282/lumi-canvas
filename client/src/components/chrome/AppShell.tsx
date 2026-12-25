// App composition layers (split from App.tsx, #523): App keeps
// hook wiring order; CanvasStage owns the canvas surface JSX,
// OverlayLayer owns chrome/dialog JSX. Props arrive as one
// typed bag per layer (intersection of child prop types), so
// no prop is renamed or dropped in the move. BoardDialogs is
// lazy (#516): board-view/batch-image dialogs are low-frequency
// and only mount when opened.
import { Suspense, lazy, type ComponentProps, type Dispatch, type PointerEventHandler, type ReactNode, type SetStateAction } from "react";
import { collectDroppedFiles } from "../../lib/drop-files";
import { gridSpacing, type GridDensity } from "../../lib/shortcuts";
import { canvasBgOf } from "../../lib/canvas-appearance";
import type { UpdateNodeMutation, CanvasRef, SetBoolState, AsyncVoidFn } from "../../lib/app-shared";
import type { CanvasNode } from "../../lib/types";
import { isEditorNode } from "../../lib/studio";
import { ZoomBar } from "./ZoomBar";
import { TopBar } from "./TopBar";
import { LeftRail } from "./LeftRail";
import { CanvasEmptyState } from "./CanvasEmptyState";
import { CanvasBanners } from "./CanvasBanners";
import { SearchNavCapsule } from "./SearchNavCapsule";
import { AiChatCapsule } from "./AiChatCapsule";
import { PresentationBar } from "./PresentationBar";
import { AppOverlays } from "./AppOverlays";
import { MultiSelectBar } from "./MultiSelectBar";
import { CanvasWorld } from "./CanvasWorld";
import { TimelineDock } from "./TimelineDock";
import { RightPanels } from "./RightPanels";
import { DotGridLayer } from "./DotGridLayer";

const BoardDialogsLazy = lazy(() =>
  import("./BoardDialogs").then((m) => ({ default: m.BoardDialogs })),
);
export type BatchImageTool = { kind: "watermark" | "compress"; targets: CanvasNode[] } | null;

export function AppShell(p: { panning: boolean; children: ReactNode }) {
  return (
    <div data-app-mounted="true" data-panning={p.panning ? "1" : undefined}
      className="app-shell flex overflow-hidden bg-bg text-text">{p.children}</div>
  );
}

type StageProps = Omit<ComponentProps<typeof CanvasWorld>, "onResizeBy"> &
  Omit<ComponentProps<typeof MultiSelectBar>, "onBatchImageTool"> & ComponentProps<typeof CanvasEmptyState> & {
    canvasRef: CanvasRef; panning: boolean;
    handTool: boolean; spaceDown: boolean; textToolArmed: boolean; canvasBg: string;
    gridDensity: GridDensity;
    onCanvasPointerDown: PointerEventHandler<HTMLDivElement>;
    onCanvasPointerMove: PointerEventHandler<HTMLDivElement>;
    endPointer: PointerEventHandler<HTMLDivElement>;
    importFiles: (files: File[], spot: { x: number; y: number }) => unknown;
    insertFromLibrary: (id: number, spot: { x: number; y: number }) => unknown;
    updateNode: UpdateNodeMutation;
    setBatchImageTool: Dispatch<SetStateAction<BatchImageTool>>;
  };
export function CanvasStage(p: StageProps) {
  const {
    activeBoardId, activeLayerId, canvasSize, commitTextEdit, connectFromId, connectPreview,
    copyNodePack, deleteEdge, deleteNode, deleteNodes, draggingId, duplicateNode,
    edgeInsertId, edgeLabelDraft, edgePath, editingTextId, exportCanvasPng, exportLottieCard,
    exportMarkdown, exportWorkflow, exportZip, flushInspector, freshEdgeId, freshNodeId,
    generatingId, groupScopeOf, handToolRef, highlightId, lockedGuides, insertOnEdge,
    layoutAnimating, marquee, moveLayer, nodeById, nodes, onNodePointerDown,
    onResizePointerDown, openImageEditor, openPanel, openPngExport, patchOverlayLayer, pickAudioFor,
    pickImageFor, pickLottieFor, readOnly, removeNodeImage, saveNodeTemplate, screenToWorld,
    selectCardLayer, selectedEdge, selectedEdgeGeom, selectedEdgeId, selectedId, selectedIds,
    setAngleNodeId, setRefineNodeId, setConnectFromId, setContextMenu, setEdgeInsertId, setEdgeLabelDraft,
    setEditingTextId, setInspectorFocus, setOpenPanel, setPreviewId, setPrototypeStartId, setSelectedEdgeId,
    setSelectedId, setSelectedIdState, setUiEditorId, showNotice, snapGuides, spaceDownRef,
    staggerBoardId, toggleFavorite, toggleLayerLock, toggleLock, togglePin, updateEdgeLabel,
    updateShapeStyle, updateTextStyle, viewport, visibleEdges, visibleNodes, onStudioAction,
    alignSelection, flipSelection, batchBarRef, closeMenus, createFrameAround, deleteSelection, duplicateSelection,
    exportAnimatedZip, groupSelection, ungroupSelection, exportTransparentZip, runBatchGenerate, runBatchVariants,
    runBatchOutpaint, runBatchStyleUnify, selectedNodes, setBatchDialog, setShowBatchAlign, setShowBatchMore,
    showBatchAlign, showBatchMore, stackSelection, toggleLayerLocks, setCardStatus, setGenSize, setCardDue,
    addNode, batchInputRef, openError, opening, retryOpen, setGuideStep,
    setShowGuide, setShowStory, slowOpen, canvasRef, panning, handTool,
    spaceDown, textToolArmed, canvasBg, gridDensity, onCanvasPointerDown, onCanvasPointerMove, endPointer,
    importFiles, insertFromLibrary, updateNode, setBatchImageTool,   } = p;
  return (
    <>
  <div
    ref={canvasRef}
    role="application"
    aria-label="无限画布：选择工具拖空白框选，抓手工具或按住空格拖动画布，滚轮或双指缩放，拖动卡片移动位置"
    className={`no-touch-action absolute inset-0 select-none ${panning ? "cursor-grabbing" : connectFromId != null || textToolArmed ? "cursor-crosshair" : handTool || spaceDown ? "cursor-grab" : "cursor-default"}`}
    style={{ backgroundColor: canvasBgOf(canvasBg).bg ?? "var(--canvas)" }}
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
      const hasItems = Array.from(e.dataTransfer.items ?? []).some((it) => it.kind === "file",);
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
    onLostPointerCapture={endPointer}
    onDoubleClick={(e) => {
      if (readOnly || handToolRef.current) return;
      // Only blank canvas opens the create menu, not chrome.
      if ((e.target as Element).closest(
        "button, [role='button'], a, input, textarea, select, [contenteditable]",
      )) return;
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
    {gridDensity !== "off" && (
      <DotGridLayer viewport={viewport} spacing={gridSpacing(gridDensity)} dot={canvasBgOf(canvasBg).dot} panning={panning} />
    )}
    <div
      className="absolute left-0 top-0"
      style={{
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.k})`,
        transformOrigin: "0 0",
        // Promote only while panning; a permanent will-change would pin a huge layer on old phones.
        willChange: panning ? "transform" : undefined,
      }}
    >
      <CanvasWorld
        {...{
          activeBoardId, activeLayerId, canvasSize, commitTextEdit, connectFromId, connectPreview, copyNodePack, deleteEdge,
          deleteNode, deleteNodes, draggingId, duplicateNode, edgeInsertId, edgeLabelDraft, edgePath, editingTextId,
          exportCanvasPng, exportLottieCard, exportMarkdown, exportWorkflow, exportZip, flushInspector, freshEdgeId, freshNodeId,
          generatingId, groupScopeOf, handToolRef, highlightId, lockedGuides, insertOnEdge, layoutAnimating, marquee,
          moveLayer, nodeById, nodes, onNodePointerDown, onResizePointerDown, openImageEditor, openPanel, openPngExport,
          patchOverlayLayer, pickAudioFor, pickImageFor, pickLottieFor, readOnly, removeNodeImage, saveNodeTemplate, screenToWorld,
          selectCardLayer, selectedEdge, selectedEdgeGeom, selectedEdgeId, selectedId, selectedIds, setAngleNodeId, setRefineNodeId,
          setConnectFromId, setContextMenu, setEdgeInsertId, setEdgeLabelDraft, setEditingTextId, setInspectorFocus, setOpenPanel, setPreviewId,
          setPrototypeStartId, setSelectedEdgeId, setSelectedId, setSelectedIdState, setUiEditorId, showNotice, snapGuides, spaceDownRef,
          staggerBoardId, toggleFavorite, toggleLayerLock, toggleLock, togglePin, flipSelection, updateEdgeLabel, updateShapeStyle, updateTextStyle,
          viewport, visibleEdges, visibleNodes, onStudioAction,
        }}
        onResizeBy={(node, dw, dh) => updateNode.mutate({ id: node.id, w: Math.min(3000, Math.max(40, node.w + dw)), h: Math.min(3000, Math.max(24, node.h + dh)) })}
      />
      <MultiSelectBar
        {...{
          alignSelection, flipSelection, batchBarRef, canvasSize, closeMenus, createFrameAround, deleteSelection, duplicateSelection, exportAnimatedZip,
          groupSelection, ungroupSelection, exportTransparentZip, readOnly, runBatchGenerate, runBatchVariants, runBatchOutpaint, runBatchStyleUnify,
          selectedIds, selectedNodes, setBatchDialog, setSelectedId, setShowBatchAlign, setShowBatchMore, showBatchAlign, showBatchMore,
          stackSelection, toggleFavorite, toggleLayerLocks, togglePin, setCardStatus, setGenSize, setCardDue, viewport,
        }}
        onBatchImageTool={(kind, targets) => setBatchImageTool({ kind, targets })}
      />
    </div>

    <CanvasEmptyState

      {...{

        addNode, batchInputRef, nodes, openError, opening, pickImageFor, retryOpen, setGuideStep,

        setShowGuide, setShowStory, slowOpen,

      }}

    />
  </div>

    </>
  );
}

type OverlayProps = Omit<ComponentProps<typeof TopBar>, "onGridDensity" | "onCanvasBg" | "onStartPresentation"> &
  ComponentProps<typeof CanvasBanners> & ComponentProps<typeof LeftRail> &
  ComponentProps<typeof ZoomBar> & Omit<ComponentProps<typeof TimelineDock>, "onUndo" | "onRedo" | "onOpenAi" | "editorNode" | "boardName"> &
  ComponentProps<typeof RightPanels> & Omit<ComponentProps<typeof AppOverlays>, "lockedGuideCount"> & {
    presenting: boolean; presentIndex: number;
    presentOrder: { title: string }[];
    stepPresentation: ComponentProps<typeof PresentationBar>["onStep"];
    setPresenting: SetBoolState;
    startPresentation: () => void;
    assetsPresence: ComponentProps<typeof SearchNavCapsule>["assetsPresence"];
    cardSearchNav: ComponentProps<typeof SearchNavCapsule>["cardSearchNav"];
    setCardSearchNav: ComponentProps<typeof SearchNavCapsule>["setCardSearchNav"];
    stepCardSearch: ComponentProps<typeof SearchNavCapsule>["stepCardSearch"];
    openPanel: ComponentProps<typeof AiChatCapsule>["openPanel"];
    showAiChat: boolean; setShowAiChat: SetBoolState;
    onStudioAction: ComponentProps<typeof TimelineDock>["onStudioAction"];
    batchImageTool: BatchImageTool;
    setBoardView: Dispatch<SetStateAction<ComponentProps<typeof TopBar>["boardView"]>>;
    setBatchImageTool: Dispatch<SetStateAction<BatchImageTool>>;
    backupReminderLabel: string | null; onOpenBackup: () => void;
    onDismissBackupReminder: () => void;
    cardReminderLabel: string | null; onDismissCardReminder: () => void;
    lockedGuides: ComponentProps<typeof AppOverlays>["lockedGuideCount"] extends number ? { length: number } : never;
    syncConflictNodeCount: number | null; syncConflictUpdatedAt: string;
    onSyncRefresh: AsyncVoidFn; onSyncDismiss: () => void;
  };
export function OverlayLayer(p: OverlayProps) {
  const {
    activeBoard, activeBoardId, autoBackup, boards, boardsPresence, closeMenus,
    closePanels, codeTarget, detectDuplicates, duplicateBusy, exportBusy, exportCanvasPng,
    exportCsv, exportEditList, exportEdl, exportFcpxml, exportOtio, exportXmeml,
    exportLottieCard, exportMarkdown, exportPresence, exportProjectJson, exportJsonCanvas, exportQcReport,
    exportSelectedImageHtml, exportSelection, exportShotPack, exportStoryboard, exportSubtitles, exportUiCode,
    exportWorkflow, exportZip, canRedo, canUndo, historyBusy, importInputRef,
    invalidateWorkspace, isOnline, mutating, nodes, numberShots, offlineQueue,
    openError, openPngExport, perfNow, boardView, lastDataTab, readOnly,
    readOnlyManual, redo, runBatchGenerate, selectedUiFrame, setBoardId, setConnectFromId,
    setContextMenu, setDataPanel, gridDensity, canvasBg, setReadOnly, onOpenKanban,
    onOpenCalendar, onOpenGantt, setSelectedEdgeId, setSelectedId, setShowAssets, setShowBoards,
    setShowExportMenu, setShowExportMore, onOpenHelp, onOpenHistory, setShowLayers, setShowSearch,
    onOpenShortcuts, setShowStory, setShowTidyMenu, setShowTimeline, setShowTopMore, onToggleTheme,
    showAssets, showBoards, showExportMenu, showExportMore, showHistory, showNotice,
    showSearch, showTidyMenu, showTopMore, syncConflict, syncQuery, theme,
    tidyLayout, topMorePresence, uiFrameNodes, undo, usingCache, bannerNode,
    bannerPresence, replayQueue, retryOpen, setTextToolArmed, textToolArmed, addNode,
    batchInputRef, connectFromId, createFrameAround, folderInputRef, handTool, moreToolsPresence,
    pickAudioFor, pickImageFor, pickLottieFor, selected, selectedNodes, setHandTool,
    setShowMoreTools, setShowShapeMenu, setShowTemplates, setShowUiGenerate, showMoreTools, showShapeMenu,
    animateViewport, bookmarksPresence, fitAll, zoomToSelection, setShowBookmarks, showBookmarks,
    showLayers, showMinimap, showTimeline, toggleMinimap, viewport, zoomStep,
    showZoomMenu, setShowZoomMenu, canvasRef, canvasSize, edges, batchUpdateNodes,
    exportStoryboardBatch, exportSubtitlesAss, focusNode, updateNode, reorderShots, selectedId,
    selectedIds, setTimelinePreview, timelinePreview, runGenerationQueue, logClient, videoFocus,
    generatingId, inspectorFocus, inspectorNode, inspectorWidth, selectedImageRefs, addCommentFor,
    aiPresence, generatePresence, inspectorPresence, renderAiChat, renderGeneratePanel, renderInspector,
    contextMenu, copyNodePack, deleteEdge, deleteSelection, duplicateSelection, exportTransparentZip,
    generateFromCard, groupScopeOf, lockGuidesFor, clearLockedGuides, moveLayer, nodeById,
    openImageEditor, pasteClipboard, setPreviewId, setSelection, selectAllWhole, setVariantInstruction, setVariantNodeId,
    toggleFavorite, toggleLayerLock, togglePin, setCardStatus, setCardDue, uploadSpotRef,
    batchCancelRef, batchGen, batchSkipRef, queueExpanded, queueNow, setBatchGen,
    setQueueExpanded, deleteNodes, duplicateGroups, duplicateKeeper, duplicateMerging, mergeDuplicateGroup,
    setDuplicateGroups, setDuplicateKeeper, angleNodeId, refineNodeId, setRefineNodeId, batchDialog,
    boardOpenMs, centerWorld, createAngleSlots, createSnapshot, dataPanel, deleteSnapshot,
    imageEditId, imageEditTab, invalidateBoard, patchBoard, markFreshNode, pngExportId,
    pngExportMode, previewId, prototypeStartId, restoreSnapshot, revealSpot, runMultiAngle,
    saveAutoBackup, serverNodes, setAngleNodeId, setBatchDialog, setImageEditId, setPngExportId,
    setPrototypeStartId, setShowHistory, setUiEditorId, showStory, showTemplates, smoothMode,
    showUiGenerate, snapshotsQuery, toggleSmoothMode, uiEditorId, variantInstruction, variantNodeId,
    visibleNodes, helpPresence, setGuideStep, setShowGuide, setShowHelp, dismissNotice,
    finishGuide, guideStep, insertFromLibrary, jumpToCard, notice, noticeLeaving,
    opening, recentCards, setShowMinimap, setShowShortcuts, setTheme, showGuide,
    showShortcuts, setGridDensity, setCanvasBg, presenting, presentIndex, presentOrder,
    stepPresentation, setPresenting, startPresentation, assetsPresence, cardSearchNav, setCardSearchNav,
    stepCardSearch, openPanel, showAiChat, setShowAiChat, onStudioAction, batchImageTool,
    setBoardView, setBatchImageTool, backupReminderLabel, onOpenBackup, onDismissBackupReminder, cardReminderLabel,
    onDismissCardReminder, syncConflictNodeCount, syncConflictUpdatedAt, onSyncRefresh, onSyncDismiss, lockedGuides,   } = p;
  return (
    <>
<div className={presenting ? "hidden" : "contents"}>
<TopBar
  {...{
    activeBoard, activeBoardId, autoBackup, boards, boardsPresence, closeMenus, closePanels, codeTarget,
    detectDuplicates, duplicateBusy, exportBusy, exportCanvasPng, exportCsv, exportEditList, exportEdl, exportFcpxml,
    exportOtio, exportXmeml, exportLottieCard, exportMarkdown, exportPresence, exportProjectJson, exportJsonCanvas, exportQcReport, exportSelectedImageHtml,
    exportSelection, exportShotPack, exportStoryboard, exportSubtitles, exportUiCode, exportWorkflow, exportZip, canRedo,
    canUndo, historyBusy, importInputRef, invalidateWorkspace, isOnline, mutating, nodes, numberShots,
    offlineQueue, openError, openPngExport, perfNow, boardView, lastDataTab, readOnly, readOnlyManual,
    redo, runBatchGenerate, selectedUiFrame, setBoardId, setConnectFromId, setContextMenu, setDataPanel, gridDensity,
    canvasBg, setReadOnly, onOpenKanban, onOpenCalendar, onOpenGantt, setSelectedEdgeId, setSelectedId, setShowAssets,
    setShowBoards, setShowExportMenu, setShowExportMore, onOpenHelp, onOpenHistory, setShowLayers, setShowSearch, onOpenShortcuts,
    setShowStory, setShowTidyMenu, setShowTimeline, setShowTopMore, onToggleTheme, showAssets, showBoards, showExportMenu,
    showExportMore, showHistory, showNotice, showSearch, showTidyMenu, showTopMore, syncConflict, syncQuery,
    theme, tidyLayout, topMorePresence, uiFrameNodes, undo, usingCache,
  }}
  onGridDensity={setGridDensity} onCanvasBg={setCanvasBg} onStartPresentation={startPresentation}
/>
  <CanvasBanners
    {...{
      bannerNode, bannerPresence, isOnline, offlineQueue, replayQueue, retryOpen, setConnectFromId, setTextToolArmed,
      textToolArmed, usingCache, onOpenCalendar,
    }}
    backupReminderLabel={backupReminderLabel}
    onOpenBackup={onOpenBackup}
    onDismissBackupReminder={onDismissBackupReminder}
    cardReminderLabel={cardReminderLabel}
    onDismissCardReminder={onDismissCardReminder}
    syncConflictNodeCount={syncConflictNodeCount} syncConflictUpdatedAt={syncConflictUpdatedAt}
    onSyncRefresh={onSyncRefresh} onSyncDismiss={onSyncDismiss}
  />
  <LeftRail
    {...{
      addNode, batchInputRef, closeMenus, closePanels, connectFromId, createFrameAround, folderInputRef, handTool,
      moreToolsPresence, pickAudioFor, pickImageFor, pickLottieFor, readOnly, selected, selectedNodes, setConnectFromId,
      setHandTool, setShowMoreTools, setShowShapeMenu, setShowTemplates, setShowUiGenerate, setTextToolArmed, showMoreTools, showNotice,
      showShapeMenu, textToolArmed,
    }}
  />
  <SearchNavCapsule
    activeBoardId={activeBoardId} assetsPresence={assetsPresence} cardSearchNav={cardSearchNav} setCardSearchNav={setCardSearchNav} stepCardSearch={stepCardSearch}
  />
  <ZoomBar
    {...{
      activeBoardId, animateViewport, bookmarksPresence, closeMenus, closePanels, fitAll, zoomToSelection, canRedo,
      canUndo, historyBusy, redo, setShowAssets, setShowBookmarks, setShowLayers, setShowTimeline, showBookmarks,
      showLayers, showMinimap, showNotice, showTimeline, toggleMinimap, undo, viewport, zoomStep,
      showZoomMenu, setShowZoomMenu, readOnly,
    }}
    aiOpen={showAiChat} onOpenAi={() => setShowAiChat(true)}
  />
  <TimelineDock
    {...{
      addNode, animateViewport, canvasRef, canvasSize, edges, batchUpdateNodes, exportEditList, exportStoryboardBatch,
      showNotice, exportSubtitles, exportSubtitlesAss, focusNode, nodes, updateNode, readOnly, reorderShots,
      selectedId, selectedIds, setShowTimeline, setTimelinePreview, showMinimap, toggleMinimap, zoomStep, showTimeline, timelinePreview, viewport,
      runGenerationQueue, logClient, videoFocus, mutating, canUndo, canRedo, deleteNodes,
    }}
    onUndo={() => void undo()} onRedo={() => void redo()} setSelectedId={setSelectedId}
    onOpenAi={() => setShowAiChat(true)} onStudioAction={onStudioAction}
    aiOpen={showAiChat}
    editorNode={nodes.find(isEditorNode) ?? null}
    boardName={activeBoard?.name ?? ""}
  />
  <RightPanels
    {...{
      activeBoardId, edges, generatingId, inspectorFocus, inspectorNode, inspectorWidth, nodes, readOnly,
      selectedIds, selectedImageRefs, addCommentFor, aiPresence, generatePresence, inspectorPresence, readOnlyManual, renderAiChat,
      renderGeneratePanel, renderInspector, selected,
    }}
  />
  <AiChatCapsule openPanel={openPanel} selectedImageRefs={selectedImageRefs} setShowAiChat={setShowAiChat} showAiChat={showAiChat} />
  <AppOverlays
    {...{
    addCommentFor, addNode, canvasRef, canvasSize, contextMenu, copyNodePack, createFrameAround, deleteEdge,
    deleteSelection, detectDuplicates, duplicateSelection, edges, exportTransparentZip, exportZip, fitAll, generateFromCard,
    groupScopeOf, lockGuidesFor, clearLockedGuides, moveLayer, nodeById, nodes, openImageEditor, openPngExport,
    pasteClipboard, pickImageFor, runBatchGenerate, selectedIds, selectedNodes, setConnectFromId, setContextMenu, setDataPanel,
    setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, selectAllWhole, setShowStory, setVariantInstruction, setVariantNodeId, showNotice,
    tidyLayout, toggleFavorite, toggleLayerLock, togglePin, setCardStatus, setCardDue, uploadSpotRef, batchCancelRef,
    batchGen, batchSkipRef, queueExpanded, queueNow, runGenerationQueue, setBatchGen, setQueueExpanded, deleteNodes,
    duplicateGroups, duplicateKeeper, duplicateMerging, focusNode, mergeDuplicateGroup, setDuplicateGroups, setDuplicateKeeper, activeBoard,
    activeBoardId, angleNodeId, refineNodeId, setRefineNodeId, autoBackup, batchDialog, batchUpdateNodes, boardOpenMs,
    centerWorld, createAngleSlots, createSnapshot, dataPanel, deleteSnapshot, exportBusy, imageEditId, imageEditTab,
    invalidateBoard, invalidateWorkspace, patchBoard, logClient, markFreshNode, offlineQueue, pngExportId, pngExportMode,
    previewId, prototypeStartId, readOnly, replayQueue, restoreSnapshot, revealSpot, runMultiAngle, saveAutoBackup,
    serverNodes, setAngleNodeId, setBatchDialog, setBoardId, setImageEditId, setPngExportId, setPrototypeStartId, setShowHistory,
    setShowTemplates, setShowUiGenerate, setUiEditorId, showHistory, showStory, showTemplates, smoothMode, showUiGenerate,
    snapshotsQuery, toggleSmoothMode, uiEditorId, updateNode, variantInstruction, variantNodeId, visibleNodes, helpPresence,
    setGuideStep, setShowGuide, setShowHelp, setShowSearch, batchInputRef, boards, dismissNotice, exportMarkdown,
    finishGuide, zoomToSelection, folderInputRef, guideStep, handTool, insertFromLibrary, jumpToCard, notice,
    noticeLeaving, opening, pickLottieFor, recentCards, selected, setHandTool, setShowAssets, setShowLayers,
    setShowMinimap, setShowShortcuts, setShowTimeline, setTextToolArmed, setTheme, showGuide, showMinimap, showSearch,
    showShortcuts, theme, gridDensity, setGridDensity, canvasBg, setCanvasBg,
      lockedGuideCount: lockedGuides.length, aiOpen: showAiChat,
    }}
  />
  {(boardView || batchImageTool) && (
    <Suspense fallback={null}>
      <BoardDialogsLazy
        boardView={boardView} batchImageTool={batchImageTool} nodes={nodes}
        readOnly={readOnly} boardName={activeBoard?.name ?? ""}
        onCloseBoardView={() => setBoardView(null)}
        onCloseBatchImageTool={() => setBatchImageTool(null)}
        onLocate={(node) => { setBoardView(null); focusNode(node); }}
        onSetStatus={(node, status) => setCardStatus([node], status)}
        onSetDue={(node, due) => setCardDue([node], due)}
        onSetData={(node, patch) => updateNode.mutate({ id: node.id, data: { ...node.data, ...patch } })}
        showNotice={showNotice}
      />
    </Suspense>
  )}
</div>
{presenting && (
  <PresentationBar
    index={presentIndex}
    total={presentOrder.length}
    title={presentOrder[presentIndex]?.title ?? ""}
    onStep={stepPresentation}
    onExit={() => setPresenting(false)}
  />
)}
    </>
  );
}

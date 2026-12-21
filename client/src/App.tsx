import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { t } from "./lib/i18n";
import { useLocale } from "./hooks/useLocale";
// App.tsx is the composition layer only: primitives, panels,
// hooks, lib logic and tokens live in their own modules
// (docs/COMPONENTS.md).

import { collectDroppedFiles } from "./lib/drop-files";
import { gridSpacing } from "./lib/shortcuts";
import { canvasBgOf } from "./lib/canvas-appearance";
import { ZoomBar } from "./components/chrome/ZoomBar";
import { TopBar } from "./components/chrome/TopBar";
import { LeftRail } from "./components/chrome/LeftRail";
import { ContextMenu } from "./components/chrome/ContextMenu";
import { HelpDialog } from "./components/chrome/HelpDialog";
import { AssetColumn } from "./components/chrome/AssetColumn";
import { CanvasEmptyState } from "./components/chrome/CanvasEmptyState";
import { CanvasBanners } from "./components/chrome/CanvasBanners";
import { SearchNavCapsule } from "./components/chrome/SearchNavCapsule";
import { AiChatCapsule } from "./components/chrome/AiChatCapsule";
import { PresentationBar } from "./components/chrome/PresentationBar";
import { BoardDialogs } from "./components/chrome/BoardDialogs";
import { useState } from "react";
import { MultiSelectBar } from "./components/chrome/MultiSelectBar";
import { CanvasWorld } from "./components/chrome/CanvasWorld";
import { GenerationQueue } from "./components/chrome/GenerationQueue";
import { DuplicateCleanup } from "./components/chrome/DuplicateCleanup";
import { CanvasDialogs } from "./components/chrome/CanvasDialogs";
import { TimelineDock } from "./components/chrome/TimelineDock";
import { RightPanels } from "./components/chrome/RightPanels";
import { DotGridLayer } from "./components/chrome/DotGridLayer";
import { TailOverlays } from "./components/chrome/TailOverlays";
import { FileInputs } from "./components/chrome/FileInputs";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useCanvasPointer } from "./hooks/useCanvasPointer";
import { useExports } from "./hooks/useExports";
import { useReliability } from "./hooks/useReliability";
import { useHistory } from "./hooks/useHistory";
import { useLayers } from "./hooks/useLayers";
import { useBoardActions } from "./hooks/useBoardActions";
import { useGenerationQueue } from "./hooks/useGenerationQueue";
import { useBatchGeneration } from "./hooks/useBatchGeneration";
import { useSelectionActions } from "./hooks/useSelectionActions";
import { useTimelineActions } from "./hooks/useTimelineActions";
import { useAudioUpload } from "./hooks/useAudioUpload";
import { useLottieAndImport } from "./hooks/useLottieAndImport";
import { useLibraryActions } from "./hooks/useLibraryActions";
import { useImageUpload } from "./hooks/useImageUpload";
import { useCanvasDerived } from "./hooks/useCanvasDerived";
import { useRightPanelRenderers } from "./hooks/useRightPanelRenderers";
import { useAnimatedViewport } from "./hooks/useAnimatedViewport";
import { useAutoSnapshots } from "./hooks/useAutoSnapshots";
import { useWorkspaceData } from "./hooks/useWorkspaceData";
import { useViewportSync } from "./hooks/useViewportSync";
import { useCanvasUiState } from "./hooks/useCanvasUiState";
import { usePresentation } from "./hooks/usePresentation";
import { useMenuArrowKeys } from "./hooks/useMenuArrowKeys";
import { useAppReminders } from "./hooks/useAppReminders";


setFailureNoticeText(() => t("actionFailed"));

export function App() {
  // Locale switch re-renders the whole tree (dates/formats),
  // then the i18n DOM layer re-applies the glossary (lib/i18n).
  useLocale();
  useMenuArrowKeys();
  const {
    queryClient, mutating, boardId, setBoardId, viewport, setViewport,
    selectedId, setSelectedIdState, selectedIds, setSelectedId, setSelection, selectedEdgeId,
    setSelectedEdgeId, openPanel, setOpenPanel, inspectorWidth, setInspectorWidth, registerInspectorFlush,
    flushInspector, highlightId, setHighlightId, spaceDown, setSpaceDown, spaceDownRef,
    handTool, handToolRef, setHandTool, panning, setPanning, marquee,
    setMarquee, snapGuides, setSnapGuides, lockedGuides, lockGuidesFor, clearLockedGuides, contextMenu, setContextMenu, previewId,
    setPreviewId, showHistory, setShowHistory, edgeLabelDraft, setEdgeLabelDraft, historyBusy,
    setHistoryBusy, setHistoryVersion, clipboardRef, pasteCountRef, connectFromId, setConnectFromId,
    textToolArmed, setTextToolArmed, editingTextId, setEditingTextId, notice, noticeLeaving,
    freshNodeId, setFreshNodeId, freshEdgeId, setFreshEdgeId, draggingId, setDraggingId,
    layoutAnimating, setLayoutAnimating, staggerBoardId, setStaggerBoardId, showAssets, setShowAssets,
    assetsTab, setAssetsTab, cardSearchNav, setCardSearchNav, showLayers, setShowLayers,
    activeLayerId, setActiveLayerId, showTimeline, setShowTimeline, timelinePreview, setTimelinePreview,
    showMinimap, setShowMinimap, toggleMinimap, theme, setTheme, gridDensity, setGridDensity, canvasBg, setCanvasBg, edgeInsertId,
    setEdgeInsertId, showTopMore, setShowTopMore, showMoreTools, setShowMoreTools, showShapeMenu,
    setShowShapeMenu, showBatchMore, setShowBatchMore, showBatchAlign, setShowBatchAlign, batchBarRef,
    showHelp, setShowHelp, showGuide, setShowGuide, guideStep, setGuideStep,
    showSearch, setShowSearch, recentCards, setRecentCards, pendingFocusRef, finishGuide,
    showBoards, setShowBoards, showExportMenu, setShowExportMenu, showExportMore, setShowExportMore,
    exportBusy, setExportBusy, showTidyMenu, setShowTidyMenu, readOnlyManual, setReadOnly,
    showBookmarks, setShowBookmarks, showZoomMenu, setShowZoomMenu, closeMenus, closePanels, boardView, setBoardView, onOpenKanban, onOpenCalendar, onOpenGantt, onToggleTheme, onOpenHistory, onOpenHelp, onOpenShortcuts, isOnline, generatingId,
    setGeneratingId, showStory, setShowStory, variantNodeId, setVariantNodeId, angleNodeId, refineNodeId, setRefineNodeId,
    setAngleNodeId, batchDialog, setBatchDialog, showShortcuts, setShowShortcuts, variantInstruction,
    setVariantInstruction, imageEditId, setImageEditId, imageEditTab, pngExportId, setPngExportId,
    pngExportMode, showAiChat, setShowAiChat, presenting, setPresenting, presentIndex, setPresentIndex, inspectorFocus, setInspectorFocus, openImageEditor,
    openPngExport, dataPanel, setDataPanel, lastDataTab, showTemplates, setShowTemplates, uiEditorId,
    setUiEditorId, prototypeStartId, setPrototypeStartId, showUiGenerate, setShowUiGenerate, batchGen,
    setBatchGen, batchCancelRef, batchSkipRef, queueExpanded, setQueueExpanded, queueNow,
    setQueueNow, autoBackup, saveAutoBackup, duplicateGroups, setDuplicateGroups, duplicateBusy,
    setDuplicateBusy, duplicateKeeper, setDuplicateKeeper, duplicateMerging, setDuplicateMerging, smoothMode,
    toggleSmoothMode, boardOpenMs, setBoardOpenMs, boardOpenStartRef, perfHintBoardRef, canvasSize,
    overrides, setOverrides, pointerWorld, setPointerWorld, canvasRef, fileInputRef,
    audioInputRef, lottieInputRef, lottieTargetRef, audioTargetRef, importInputRef, batchInputRef,
    folderInputRef, importingRef, uploadTargetRef, uploadSpotRef, fittedBoardsRef, dismissNotice,
    showNotice, showError,
  } = useCanvasUiState();
  const { viewportRef, viewportAnimRef, cancelViewportAnim, animateViewport } = useAnimatedViewport({ setViewport, viewport });
  const {
    offlineQueue, offlineQueueRef, persistQueue, boards, activeBoard, activeBoardId,
    boardQuery, syncQuery, setSyncDismissedAt, syncConflict, usingCache, opening,
    openError, readOnly, slowOpen, retryOpen, serverNodes, edges,
    nodes, nodeById, selected, boardsPresence, exportPresence, topMorePresence,
    moreToolsPresence, bookmarksPresence, assetsPresence, helpPresence, inspectorPresence, generatePresence,
    aiPresence, bannerPresence, inspectorNode, bannerNode,
  } = useWorkspaceData({
    boardId, boardOpenMs, boardOpenStartRef, connectFromId, isOnline, mutating,
    openPanel, overrides, readOnlyManual, selectedId, selectedIds, setBoardId,
    setBoardOpenMs, setOpenPanel, setOverrides, setShowGuide, showAiChat, showAssets,
    showBoards, showBookmarks, showExportMenu, showHelp, showMoreTools, showNotice,
    showTopMore,
  });
  // Pan-settle viewport merge (v1.6.55): visible rect re-read
  // + reconcile; whole-board load/undo/import unchanged.
  useViewportSync({
    activeBoardId, boardLoaded: boardQuery.data != null, canvasSize,
    hasOverrides: Object.keys(overrides).length > 0, isOnline, mutating,
    panning, queryClient, queuedEdits: offlineQueue.length, viewport,
  });
  const {
    invalidateBoard, invalidateWorkspace, patchBoard, runEdit, replayQueue, lastSavedUpdatedAtRef, markFreshNode,
  } = useReliability({
    activeBoardId, isOnline, offlineQueueRef, persistQueue, queryClient, setFreshNodeId,
    showNotice,
  });
  const {
    canUndo, canRedo, lastStateRef, undo, redo, undoDelete,
  } = useHistory({
    activeBoardId, boardQuery, edges, historyBusy, invalidateBoard, selectedEdgeId,
    selectedIds, serverNodes, setHistoryBusy, setHistoryVersion, setSelectedEdgeId, setSelection,
    showNotice,
  });
  const {
    snapshotsQuery, createNode, updateNode, deleteNode, duplicateNode, removeNodeImage,
    saveNodeTemplate, createEdge, deleteEdge, uploadImage, generateFromCard, batchUpdateNodes,
    deleteNodes, cloneNodes, updateEdgeLabel, createSnapshot, restoreSnapshot, deleteSnapshot,
    centerWorld, findFreeSpot, revealSpot, addNode, commitTextEdit, updateTextStyle,
    fitAll, zoomToSelection, tidyLayout, detectDuplicates, logClient, mergeDuplicateGroup, focusNode,
    jumpToCard, stepCardSearch,
  } = useBoardActions({
    activeBoardId, animateViewport, boardQuery, canvasRef, cardSearchNav, connectFromId,
    duplicateMerging, edges, fittedBoardsRef, flushInspector, invalidateBoard, patchBoard, lastSavedUpdatedAtRef,
    markFreshNode, nodeById, nodes, pendingFocusRef, queryClient, runEdit,
    selectedId, selectedIds, setBoardId, setCardSearchNav, setConnectFromId, setDuplicateBusy,
    setDuplicateGroups, setDuplicateMerging, setEditingTextId, setFreshEdgeId, setGeneratingId, setHighlightId,
    setLayoutAnimating, setOverrides, setRecentCards, setSelectedEdgeId, setSelectedId, setSelection,
    setShowAssets, setShowSearch, setShowTopMore, setStaggerBoardId, setViewport, showError,
    showHistory, showNotice, syncQuery, undo, undoDelete, viewport,
  });
  useAutoSnapshots({ activeBoardId, boardQuery, edges, lastStateRef, logClient, queryClient, serverNodes, showNotice });
  const {
    screenToWorld, zoomStep, onCanvasPointerDown, onNodePointerDown, onResizePointerDown, onCanvasPointerMove,
    endPointer,
  } = useCanvasPointer({
    activeBoardId, addNode, animateViewport, batchUpdateNodes, cancelViewportAnim, canvasRef,
    closeMenus, connectFromId, createEdge, handToolRef, lockedGuides, nodeById, nodes,
    overrides, readOnly, selectedIds, setConnectFromId, setContextMenu, setDraggingId,
    setLayoutAnimating, setMarquee, setOverrides, setPanning, setPointerWorld, setSelectedEdgeId,
    setSelectedId, setSelectedIdState, setSelection, setSnapGuides, setTextToolArmed, setViewport,
    showNotice, spaceDownRef, textToolArmed, updateNode, viewport, viewportAnimRef,
    viewportRef,
  });
  const {
    pickImageFor, onFileChosen,
  } = useImageUpload({
    activeBoardId, centerWorld, fileInputRef, findFreeSpot, invalidateBoard, patchBoard, markFreshNode,
    revealSpot, setSelectedId, showNotice, uploadImage, uploadSpotRef, uploadTargetRef,
  });
  const {
    linkedCharactersOf, linkedAudioOf, linkedPromptsOf, copyNodePack, exportMarkdown, exportWorkflow,
    exportCsv, exportStoryboard, exportShotPack, exportSubtitles, exportEditList, exportEdl, exportFcpxml, exportOtio, exportXmeml, exportQcReport,
    exportProjectJson, exportSubtitlesAss, exportStoryboardBatch, uiFrameNodes, exportSelection, codeTarget, selectedUiFrame, exportSelectedImageHtml,
    exportUiCode, exportCanvasPng, exportZip, onImportFile, exportTransparentZip, exportAnimatedZip,
    exportVideoPack,
  } = useExports({
    activeBoard, activeBoardId, autoBackup, edges, exportBusy, invalidateBoard, invalidateWorkspace, patchBoard,
    logClient, nodeById, nodes, readOnly, saveAutoBackup, selectedIds,
    serverNodes, setBoardId, setConnectFromId, setExportBusy, setSelectedEdgeId, setSelectedId,
    showNotice,
  });
  const {
    runGenerationQueue, runBatchGenerate, runBatchVariants,
  } = useGenerationQueue({
    batchCancelRef, batchGen, batchSkipRef, edges, invalidateBoard, patchBoard, logClient,
    markFreshNode, nodeById, nodes, setBatchGen, setGeneratingId, setQueueExpanded,
    setQueueNow, showNotice,
  });
  const { runBatchOutpaint, runPromptAb, runBatchStyleUnify } = useBatchGeneration({ batchCancelRef, batchGen, runGenerationQueue, logClient, showNotice });
  const {
    selectedNodes, selectedImageRefs, copySelectionToClipboard, pasteClipboard, duplicateSelection, deleteSelection,
    toggleFavorite, togglePin, toggleLock, toggleHidden, groupSelection, ungroupSelection, stackSelection, setCardStatus, setGenSize, setCardDue,
  } = useSelectionActions({
    activeBoardId, batchBarRef, clipboardRef, cloneNodes, deleteNode, deleteNodes,
    edges, nodeById, nodes, pasteCountRef, selectedId, selectedIds, setActiveLayerId,
    setSelectedId, setShowBatchAlign, setShowBatchMore, showBatchAlign, showBatchMore, showNotice,
    updateNode,
  });
  const {
    layerOrder, moveLayer, reorderLayersTopFirst, toggleLayerLocks, toggleLayerLock, saveCardLayerData,
    patchBuiltinLayer, patchOverlayLayer, addOverlayLayer, deleteOverlayLayer, duplicateOverlayLayer, reorderCardLayers,
    selectCardLayer,
  } = useLayers({
    batchUpdateNodes, flushInspector, nodeById, nodes, setActiveLayerId, setSelectedId,
    setShowAssets, setShowLayers, setShowTimeline, showNotice, updateNode,
  });
  const {
    reorderShots, moveShotInTimeline, toggleShotLink, updateShapeStyle,
  } = useTimelineActions({
    activeBoardId, batchUpdateNodes, edges, invalidateBoard, patchBoard, nodes, showNotice,
    updateNode,
  });
  const {
    pickAudioFor, onAudioChosen,
  } = useAudioUpload({
    activeBoardId, audioInputRef, audioTargetRef, centerWorld, findFreeSpot, invalidateBoard, patchBoard,
    markFreshNode, revealSpot, setSelectedId, showNotice,
  });
  const {
    pickLottieFor, onLottieChosen, importFiles, exportLottieCard,
  } = useLottieAndImport({
    activeBoardId, audioTargetRef, centerWorld, findFreeSpot, importingRef, invalidateBoard, patchBoard,
    logClient, lottieInputRef, lottieTargetRef, markFreshNode, onAudioChosen, onFileChosen,
    readOnly, revealSpot, setSelectedId, showNotice, uploadTargetRef,
  });
  const {
    numberShots, insertFromLibrary, insertSubjectAndLink, applySubjectAsset, createAngleSlots, runMultiAngle, createFrameAround,
    addCommentFor, groupScopeOf, alignSelection,
  } = useLibraryActions({
    activeBoardId, addNode, batchCancelRef, batchGen, batchUpdateNodes, centerWorld,
    createNode, edges, invalidateBoard, patchBoard, logClient, markFreshNode, nodeById,
    nodes, readOnly, revealSpot, runGenerationQueue, selected, selectedNodes,
    setOverrides, setSelectedId, showNotice, updateNode,
  });
  useKeyboardShortcuts({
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
  });
  const {
    edgePath, selectedEdge, selectedEdgeGeom, connectPreview, visibleNodes, perfNow,
    visibleEdges, insertOnEdge,
  } = useCanvasDerived({
    activeBoardId, canvasSize, connectFromId, draggingId, edges, highlightId,
    invalidateBoard, patchBoard, markFreshNode, nodeById, nodes, opening, perfHintBoardRef,
    pointerWorld, readOnly, selectedEdgeId, selectedIds, setEdgeInsertId, setEdgeLabelDraft,
    setSelectedEdgeId, setSelectedId, showNotice, smoothMode, toggleSmoothMode, viewport,
  });
  const {
    renderInspector, renderGeneratePanel, renderAiChat,
  } = useRightPanelRenderers({
    activeBoardId, aiPresence, createAngleSlots, edges, exportVideoPack, flushInspector,
    generateFromCard, generatePresence, generatingId, inspectorFocus, inspectorNode, inspectorPresence,
    inspectorWidth, invalidateBoard, patchBoard, lastSavedUpdatedAtRef, linkedAudioOf, linkedCharactersOf, linkedPromptsOf,
    nodes, pickLottieFor, readOnly, registerInspectorFlush, selected, selectedIds,
    selectedImageRefs, setInspectorWidth, setOpenPanel, setSelectedId, setShowAiChat, setUiEditorId,
    setVariantInstruction, setVariantNodeId, showNotice, toggleShotLink, updateNode, runPromptAb,
  });
  const { presentOrder, startPresentation, stepPresentation } =
    usePresentation({
      nodes, selectedId, presentIndex, setPresenting, setPresentIndex,
      setSelectedId, focusNode, closeMenus, closePanels, showNotice,
    });
  const [batchImageTool, setBatchImageTool] = useState<{ kind: "watermark" | "compress"; targets: typeof nodes } | null>(null);
  const reminders = useAppReminders({ nodes, autoBackup, showNotice });
  return (
    <div
      data-app-mounted="true"
      data-panning={panning ? "1" : undefined}
      className="app-shell flex overflow-hidden bg-bg text-text"
    >
      <AssetColumn
        edges={edges}
        activeBoardId={activeBoardId} activeLayerId={activeLayerId} addNode={addNode} addOverlayLayer={addOverlayLayer} assetsPresence={assetsPresence}
        assetsTab={assetsTab} cardSearchNav={cardSearchNav} deleteOverlayLayer={deleteOverlayLayer} duplicateOverlayLayer={duplicateOverlayLayer} focusNode={focusNode}
        insertFromLibrary={insertFromLibrary} insertSubjectAndLink={insertSubjectAndLink} applySubjectAsset={applySubjectAsset} layerOrder={layerOrder} moveLayer={moveLayer} nodes={nodes}
        openImageEditor={openImageEditor} openPngExport={openPngExport} patchBuiltinLayer={patchBuiltinLayer} patchOverlayLayer={patchOverlayLayer} pickImageFor={pickImageFor}
        readOnly={readOnly} reorderCardLayers={reorderCardLayers} reorderLayersTopFirst={reorderLayersTopFirst} saveCardLayerData={saveCardLayerData} selected={selected}
        selectedId={selectedId} selectedIds={selectedIds} setActiveLayerId={setActiveLayerId} setAssetsTab={setAssetsTab} setCardSearchNav={setCardSearchNav}
        setPreviewId={setPreviewId} setShowAssets={setShowAssets} setShowLayers={setShowLayers} showLayers={showLayers} stepCardSearch={stepCardSearch}
        toggleFavorite={toggleFavorite} toggleHidden={toggleHidden} toggleLayerLock={toggleLayerLock}
      />
      {/* Canvas area: chrome floats above it (top bar / left rail /
          on-demand right panels / zoom / AI capsule). */}
      <main className="relative min-w-0 flex-1">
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
          {gridDensity !== "off" && (
            <DotGridLayer viewport={viewport} spacing={gridSpacing(gridDensity)} dot={canvasBgOf(canvasBg).dot} panning={panning} />
          )}
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.k})`,
              transformOrigin: "0 0",
              // Promote only while panning (item 7); a permanent
              // will-change would pin a huge layer on old phones.
              willChange: panning ? "transform" : undefined,
            }}
          >
            <CanvasWorld
              activeBoardId={activeBoardId} activeLayerId={activeLayerId} canvasSize={canvasSize} commitTextEdit={commitTextEdit} connectFromId={connectFromId}
              connectPreview={connectPreview} copyNodePack={copyNodePack} deleteEdge={deleteEdge} deleteNode={deleteNode} deleteNodes={deleteNodes}
              draggingId={draggingId} duplicateNode={duplicateNode} edgeInsertId={edgeInsertId} edgeLabelDraft={edgeLabelDraft} edgePath={edgePath}
              editingTextId={editingTextId} exportCanvasPng={exportCanvasPng} exportLottieCard={exportLottieCard} exportMarkdown={exportMarkdown} exportWorkflow={exportWorkflow}
              exportZip={exportZip} flushInspector={flushInspector} freshEdgeId={freshEdgeId} freshNodeId={freshNodeId} generatingId={generatingId}
              groupScopeOf={groupScopeOf} handToolRef={handToolRef} highlightId={highlightId} lockedGuides={lockedGuides} insertOnEdge={insertOnEdge} layoutAnimating={layoutAnimating}
              marquee={marquee} moveLayer={moveLayer} nodeById={nodeById} nodes={nodes} onNodePointerDown={onNodePointerDown}
              onResizePointerDown={onResizePointerDown} onResizeBy={(node, dw, dh) => updateNode.mutate({ id: node.id, w: Math.min(3000, Math.max(40, node.w + dw)), h: Math.min(3000, Math.max(24, node.h + dh)) })} openImageEditor={openImageEditor} openPanel={openPanel} openPngExport={openPngExport} patchOverlayLayer={patchOverlayLayer}
              pickAudioFor={pickAudioFor} pickImageFor={pickImageFor} pickLottieFor={pickLottieFor} readOnly={readOnly} removeNodeImage={removeNodeImage}
              saveNodeTemplate={saveNodeTemplate} screenToWorld={screenToWorld} selectCardLayer={selectCardLayer} selectedEdge={selectedEdge} selectedEdgeGeom={selectedEdgeGeom}
              selectedEdgeId={selectedEdgeId} selectedId={selectedId} selectedIds={selectedIds} setAngleNodeId={setAngleNodeId} setRefineNodeId={setRefineNodeId} setConnectFromId={setConnectFromId}
              setContextMenu={setContextMenu} setEdgeInsertId={setEdgeInsertId} setEdgeLabelDraft={setEdgeLabelDraft} setEditingTextId={setEditingTextId} setInspectorFocus={setInspectorFocus}
              setOpenPanel={setOpenPanel} setPreviewId={setPreviewId} setPrototypeStartId={setPrototypeStartId} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId}
              setSelectedIdState={setSelectedIdState} setUiEditorId={setUiEditorId} showNotice={showNotice} snapGuides={snapGuides} spaceDownRef={spaceDownRef}
              staggerBoardId={staggerBoardId} toggleFavorite={toggleFavorite} toggleLayerLock={toggleLayerLock} toggleLock={toggleLock} togglePin={togglePin}
              updateEdgeLabel={updateEdgeLabel} updateShapeStyle={updateShapeStyle} updateTextStyle={updateTextStyle} viewport={viewport} visibleEdges={visibleEdges}
              visibleNodes={visibleNodes}
            />
            <MultiSelectBar
              alignSelection={alignSelection} batchBarRef={batchBarRef} canvasSize={canvasSize} closeMenus={closeMenus} createFrameAround={createFrameAround}
              deleteSelection={deleteSelection} duplicateSelection={duplicateSelection} exportAnimatedZip={exportAnimatedZip} groupSelection={groupSelection} ungroupSelection={ungroupSelection} exportTransparentZip={exportTransparentZip} readOnly={readOnly}
              runBatchGenerate={runBatchGenerate} runBatchVariants={runBatchVariants} runBatchOutpaint={runBatchOutpaint} runBatchStyleUnify={runBatchStyleUnify} selectedIds={selectedIds} selectedNodes={selectedNodes} setBatchDialog={setBatchDialog} setSelectedId={setSelectedId}
              setShowBatchAlign={setShowBatchAlign} setShowBatchMore={setShowBatchMore} showBatchAlign={showBatchAlign} showBatchMore={showBatchMore} stackSelection={stackSelection} toggleFavorite={toggleFavorite}
              toggleLayerLocks={toggleLayerLocks} togglePin={togglePin} setCardStatus={setCardStatus} setGenSize={setGenSize} viewport={viewport} onBatchImageTool={(kind, targets) => setBatchImageTool({ kind, targets })}
            />
          </div>

          <CanvasEmptyState
            addNode={addNode} batchInputRef={batchInputRef} nodes={nodes} openError={openError} opening={opening}
            pickImageFor={pickImageFor} retryOpen={retryOpen} setGuideStep={setGuideStep} setShowGuide={setShowGuide} setShowStory={setShowStory}
            slowOpen={slowOpen}
          />
        </div>

      <div className={presenting ? "hidden" : "contents"}>
      <TopBar
        activeBoard={activeBoard} activeBoardId={activeBoardId} autoBackup={autoBackup} boards={boards} boardsPresence={boardsPresence}
        closeMenus={closeMenus} closePanels={closePanels} codeTarget={codeTarget} detectDuplicates={detectDuplicates} duplicateBusy={duplicateBusy}
        exportBusy={exportBusy} exportCanvasPng={exportCanvasPng} exportCsv={exportCsv} exportEditList={exportEditList} exportEdl={exportEdl} exportFcpxml={exportFcpxml} exportOtio={exportOtio} exportXmeml={exportXmeml} exportLottieCard={exportLottieCard}
        exportMarkdown={exportMarkdown} exportPresence={exportPresence} exportProjectJson={exportProjectJson} exportQcReport={exportQcReport} exportSelectedImageHtml={exportSelectedImageHtml}
        exportSelection={exportSelection} exportShotPack={exportShotPack} exportStoryboard={exportStoryboard} exportSubtitles={exportSubtitles} exportUiCode={exportUiCode}
        exportWorkflow={exportWorkflow} exportZip={exportZip} canRedo={canRedo} canUndo={canUndo} historyBusy={historyBusy} importInputRef={importInputRef}
        invalidateWorkspace={invalidateWorkspace} isOnline={isOnline} mutating={mutating} nodes={nodes} numberShots={numberShots}
        offlineQueue={offlineQueue} openError={openError} openPngExport={openPngExport} perfNow={perfNow} boardView={boardView} lastDataTab={lastDataTab}
        readOnly={readOnly} readOnlyManual={readOnlyManual} redo={redo} runBatchGenerate={runBatchGenerate} selectedUiFrame={selectedUiFrame}
        setBoardId={setBoardId} setConnectFromId={setConnectFromId} setContextMenu={setContextMenu} setDataPanel={setDataPanel} gridDensity={gridDensity} onGridDensity={setGridDensity} canvasBg={canvasBg} onCanvasBg={setCanvasBg}
        setReadOnly={setReadOnly} onStartPresentation={startPresentation} onOpenKanban={onOpenKanban} onOpenCalendar={onOpenCalendar} onOpenGantt={onOpenGantt} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId} setShowAssets={setShowAssets} setShowBoards={setShowBoards}
        setShowExportMenu={setShowExportMenu} setShowExportMore={setShowExportMore} onOpenHelp={onOpenHelp} onOpenHistory={onOpenHistory}
        setShowLayers={setShowLayers} setShowSearch={setShowSearch} onOpenShortcuts={onOpenShortcuts} setShowStory={setShowStory} setShowTidyMenu={setShowTidyMenu} setShowTimeline={setShowTimeline}
        setShowTopMore={setShowTopMore} onToggleTheme={onToggleTheme} showAssets={showAssets} showBoards={showBoards} showExportMenu={showExportMenu}
        showExportMore={showExportMore} showHistory={showHistory} showNotice={showNotice} showSearch={showSearch} showTidyMenu={showTidyMenu}
        showTopMore={showTopMore} syncConflict={syncConflict} syncQuery={syncQuery} theme={theme} tidyLayout={tidyLayout}
        topMorePresence={topMorePresence} uiFrameNodes={uiFrameNodes} undo={undo} usingCache={usingCache}
      />
        <CanvasBanners
          bannerNode={bannerNode} bannerPresence={bannerPresence} isOnline={isOnline} offlineQueue={offlineQueue} replayQueue={replayQueue}
          retryOpen={retryOpen} setConnectFromId={setConnectFromId} setTextToolArmed={setTextToolArmed} textToolArmed={textToolArmed} usingCache={usingCache}
          backupReminderLabel={reminders.backupReminderLabel}
          onOpenBackup={() => setDataPanel("backup")}
          onDismissBackupReminder={reminders.dismissBackupReminder}
          cardReminderLabel={reminders.cardReminderLabel}
          onOpenCalendar={onOpenCalendar}
          onDismissCardReminder={reminders.dismissCardReminder}
          syncConflictNodeCount={syncConflict && syncQuery.data ? syncQuery.data.nodeCount : null} syncConflictUpdatedAt={syncQuery.data?.updatedAt ?? ""}
          onSyncRefresh={() => { setSyncDismissedAt(syncQuery.data?.updatedAt ?? ""); void boardQuery.refetch(); void syncQuery.refetch(); showNotice("已刷新到最新版"); }} onSyncDismiss={() => setSyncDismissedAt(syncQuery.data?.updatedAt ?? "")}
        />
        <LeftRail
          addNode={addNode} batchInputRef={batchInputRef} closeMenus={closeMenus} closePanels={closePanels} connectFromId={connectFromId}
          createFrameAround={createFrameAround} folderInputRef={folderInputRef} handTool={handTool} moreToolsPresence={moreToolsPresence} pickAudioFor={pickAudioFor}
          pickImageFor={pickImageFor} pickLottieFor={pickLottieFor} readOnly={readOnly} selected={selected} selectedNodes={selectedNodes}
          setConnectFromId={setConnectFromId} setHandTool={setHandTool} setShowMoreTools={setShowMoreTools}
          setShowShapeMenu={setShowShapeMenu} setShowTemplates={setShowTemplates} setShowUiGenerate={setShowUiGenerate} setTextToolArmed={setTextToolArmed}
          showMoreTools={showMoreTools} showNotice={showNotice} showShapeMenu={showShapeMenu} textToolArmed={textToolArmed}
        />
        <SearchNavCapsule
          activeBoardId={activeBoardId} assetsPresence={assetsPresence} cardSearchNav={cardSearchNav} setCardSearchNav={setCardSearchNav} stepCardSearch={stepCardSearch}
        />
        <ZoomBar
          activeBoardId={activeBoardId} animateViewport={animateViewport} bookmarksPresence={bookmarksPresence} closeMenus={closeMenus} closePanels={closePanels}
          fitAll={fitAll} zoomToSelection={zoomToSelection} canRedo={canRedo} canUndo={canUndo} historyBusy={historyBusy} redo={redo}
          setShowAssets={setShowAssets} setShowBookmarks={setShowBookmarks} setShowLayers={setShowLayers} setShowTimeline={setShowTimeline} showBookmarks={showBookmarks}
          showLayers={showLayers} showMinimap={showMinimap} showNotice={showNotice} showTimeline={showTimeline} toggleMinimap={toggleMinimap}
          undo={undo} viewport={viewport} zoomStep={zoomStep} showZoomMenu={showZoomMenu} setShowZoomMenu={setShowZoomMenu}
        />
        <TimelineDock
          addNode={addNode} animateViewport={animateViewport} canvasRef={canvasRef} canvasSize={canvasSize} edges={edges}
          batchUpdateNodes={batchUpdateNodes} boardName={activeBoard?.name ?? ""} exportEditList={exportEditList} exportStoryboardBatch={exportStoryboardBatch} showNotice={showNotice} exportSubtitles={exportSubtitles} exportSubtitlesAss={exportSubtitlesAss} focusNode={focusNode} moveShotInTimeline={moveShotInTimeline} nodes={nodes} updateNode={updateNode}
          readOnly={readOnly} reorderShots={reorderShots} selectedId={selectedId} selectedIds={selectedIds} setShowTimeline={setShowTimeline}
          setTimelinePreview={setTimelinePreview} showMinimap={showMinimap} showTimeline={showTimeline} timelinePreview={timelinePreview} viewport={viewport}
          runGenerationQueue={runGenerationQueue} logClient={logClient}
        />
        <RightPanels
          activeBoardId={activeBoardId} edges={edges} generatingId={generatingId} inspectorFocus={inspectorFocus}
          inspectorNode={inspectorNode} inspectorWidth={inspectorWidth} nodes={nodes} readOnly={readOnly}
          selectedIds={selectedIds} selectedImageRefs={selectedImageRefs}
          addCommentFor={addCommentFor} aiPresence={aiPresence} generatePresence={generatePresence} inspectorPresence={inspectorPresence}
          readOnlyManual={readOnlyManual} renderAiChat={renderAiChat} renderGeneratePanel={renderGeneratePanel} renderInspector={renderInspector} selected={selected}
        />
        <AiChatCapsule openPanel={openPanel} selectedImageRefs={selectedImageRefs} setShowAiChat={setShowAiChat} showAiChat={showAiChat} />
        <ContextMenu
          addCommentFor={addCommentFor} addNode={addNode} canvasRef={canvasRef} canvasSize={canvasSize} contextMenu={contextMenu}
          copyNodePack={copyNodePack} createFrameAround={createFrameAround} deleteEdge={deleteEdge} deleteSelection={deleteSelection} detectDuplicates={detectDuplicates}
          duplicateSelection={duplicateSelection} edges={edges} exportTransparentZip={exportTransparentZip} exportZip={exportZip} fitAll={fitAll}
          generateFromCard={generateFromCard} groupScopeOf={groupScopeOf} lockGuidesFor={lockGuidesFor} clearLockedGuides={clearLockedGuides} lockedGuideCount={lockedGuides.length} moveLayer={moveLayer} nodeById={nodeById} nodes={nodes}
          openImageEditor={openImageEditor} openPngExport={openPngExport} pasteClipboard={pasteClipboard} pickImageFor={pickImageFor} runBatchGenerate={runBatchGenerate}
          selectedIds={selectedIds} selectedNodes={selectedNodes} setConnectFromId={setConnectFromId} setContextMenu={setContextMenu} setDataPanel={setDataPanel}
          setPreviewId={setPreviewId} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId} setSelection={setSelection} setShowStory={setShowStory}
          setVariantInstruction={setVariantInstruction} setVariantNodeId={setVariantNodeId} showNotice={showNotice} tidyLayout={tidyLayout} toggleFavorite={toggleFavorite}
          toggleLayerLock={toggleLayerLock} togglePin={togglePin} setCardStatus={setCardStatus} setCardDue={setCardDue} uploadSpotRef={uploadSpotRef}
        />
        <GenerationQueue
          batchCancelRef={batchCancelRef} batchGen={batchGen} batchSkipRef={batchSkipRef} queueExpanded={queueExpanded} queueNow={queueNow}
          runGenerationQueue={runGenerationQueue} setBatchGen={setBatchGen} setQueueExpanded={setQueueExpanded}
        />
        <DuplicateCleanup
          deleteNodes={deleteNodes} duplicateGroups={duplicateGroups} duplicateKeeper={duplicateKeeper} duplicateMerging={duplicateMerging} edges={edges}
          focusNode={focusNode} mergeDuplicateGroup={mergeDuplicateGroup} setDuplicateGroups={setDuplicateGroups} setDuplicateKeeper={setDuplicateKeeper}
        />
        <CanvasDialogs
          activeBoard={activeBoard} activeBoardId={activeBoardId} addNode={addNode} angleNodeId={angleNodeId} refineNodeId={refineNodeId} setRefineNodeId={setRefineNodeId} autoBackup={autoBackup}
          batchDialog={batchDialog} batchUpdateNodes={batchUpdateNodes} boardOpenMs={boardOpenMs} centerWorld={centerWorld} copyNodePack={copyNodePack}
          createAngleSlots={createAngleSlots} createSnapshot={createSnapshot} dataPanel={dataPanel} deleteSnapshot={deleteSnapshot} detectDuplicates={detectDuplicates}
          edges={edges} exportBusy={exportBusy} exportZip={exportZip} focusNode={focusNode} imageEditId={imageEditId}
          imageEditTab={imageEditTab} invalidateBoard={invalidateBoard} invalidateWorkspace={invalidateWorkspace} patchBoard={patchBoard} logClient={logClient} markFreshNode={markFreshNode} nodeById={nodeById}
          nodes={nodes} offlineQueue={offlineQueue} openImageEditor={openImageEditor} openPngExport={openPngExport} pngExportId={pngExportId}
          pngExportMode={pngExportMode} previewId={previewId} prototypeStartId={prototypeStartId} readOnly={readOnly} replayQueue={replayQueue}
          restoreSnapshot={restoreSnapshot} revealSpot={revealSpot} runMultiAngle={runMultiAngle} saveAutoBackup={saveAutoBackup} selectedNodes={selectedNodes}
          serverNodes={serverNodes} setAngleNodeId={setAngleNodeId} setBatchDialog={setBatchDialog} setBoardId={setBoardId} setDataPanel={setDataPanel}
          setImageEditId={setImageEditId} setPngExportId={setPngExportId} setPreviewId={setPreviewId} setPrototypeStartId={setPrototypeStartId} setSelectedEdgeId={setSelectedEdgeId}
          setSelectedId={setSelectedId} setShowHistory={setShowHistory} setShowStory={setShowStory} setShowTemplates={setShowTemplates} setShowUiGenerate={setShowUiGenerate}
          setUiEditorId={setUiEditorId} setVariantNodeId={setVariantNodeId} showHistory={showHistory} showNotice={showNotice} showStory={showStory}
          showTemplates={showTemplates} smoothMode={smoothMode} showUiGenerate={showUiGenerate} snapshotsQuery={snapshotsQuery} toggleSmoothMode={toggleSmoothMode}
          uiEditorId={uiEditorId} updateNode={updateNode} variantInstruction={variantInstruction} variantNodeId={variantNodeId} visibleNodes={visibleNodes}
        />
        <HelpDialog
          helpPresence={helpPresence} setGuideStep={setGuideStep} setShowGuide={setShowGuide} setShowHelp={setShowHelp} setShowSearch={setShowSearch}
        />
        <TailOverlays
          activeBoardId={activeBoardId} addNode={addNode} batchInputRef={batchInputRef} boards={boards} dismissNotice={dismissNotice}
          exportMarkdown={exportMarkdown} finishGuide={finishGuide} fitAll={fitAll} zoomToSelection={zoomToSelection} folderInputRef={folderInputRef} guideStep={guideStep}
          handTool={handTool} insertFromLibrary={insertFromLibrary} jumpToCard={jumpToCard} nodes={nodes} notice={notice}
          noticeLeaving={noticeLeaving} opening={opening} pickLottieFor={pickLottieFor} readOnly={readOnly} recentCards={recentCards}
          selected={selected} setBoardId={setBoardId} setConnectFromId={setConnectFromId} setDataPanel={setDataPanel} setGuideStep={setGuideStep}
          setHandTool={setHandTool} setPrototypeStartId={setPrototypeStartId} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId} setShowAssets={setShowAssets}
          setShowGuide={setShowGuide} setShowHelp={setShowHelp} setShowHistory={setShowHistory} setShowLayers={setShowLayers} setShowMinimap={setShowMinimap}
          setShowSearch={setShowSearch} setShowShortcuts={setShowShortcuts} setShowTimeline={setShowTimeline} setShowUiGenerate={setShowUiGenerate} setTextToolArmed={setTextToolArmed}
          setTheme={setTheme} showGuide={showGuide} showMinimap={showMinimap} showNotice={showNotice} showSearch={showSearch}
          showShortcuts={showShortcuts} smoothMode={smoothMode} theme={theme} gridDensity={gridDensity} setGridDensity={setGridDensity} canvasBg={canvasBg} setCanvasBg={setCanvasBg} tidyLayout={tidyLayout} toggleSmoothMode={toggleSmoothMode}
        />
        <BoardDialogs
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
      </main>

      <FileInputs
        audioInputRef={audioInputRef} batchInputRef={batchInputRef} fileInputRef={fileInputRef} folderInputRef={folderInputRef} importFiles={importFiles}
        importInputRef={importInputRef} lottieInputRef={lottieInputRef} onAudioChosen={onAudioChosen} onFileChosen={onFileChosen} onImportFile={onImportFile}
        onLottieChosen={onLottieChosen}
      />
    </div>
  );
}

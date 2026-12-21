import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { t } from "./lib/i18n";
import { useLocale } from "./hooks/useLocale";
// (docs/COMPONENTS.md).

import { collectDroppedFiles } from "./lib/drop-files";
import { gridSpacing } from "./lib/shortcuts";
import { canvasBgOf } from "./lib/canvas-appearance";
import { ZoomBar } from "./components/chrome/ZoomBar";
import { TopBar } from "./components/chrome/TopBar";
import { LeftRail } from "./components/chrome/LeftRail";
import { AssetColumn } from "./components/chrome/AssetColumn";
import { CanvasEmptyState } from "./components/chrome/CanvasEmptyState";
import { CanvasBanners } from "./components/chrome/CanvasBanners";
import { SearchNavCapsule } from "./components/chrome/SearchNavCapsule";
import { AiChatCapsule } from "./components/chrome/AiChatCapsule";
import { PresentationBar } from "./components/chrome/PresentationBar";
import { BoardDialogs } from "./components/chrome/BoardDialogs";
import { AppOverlays } from "./components/chrome/AppOverlays";
import { useState } from "react";
import { MultiSelectBar } from "./components/chrome/MultiSelectBar";
import { CanvasWorld } from "./components/chrome/CanvasWorld";
import { TimelineDock } from "./components/chrome/TimelineDock"; import { isEditorNode } from "./lib/studio";
import { RightPanels } from "./components/chrome/RightPanels";
import { DotGridLayer } from "./components/chrome/DotGridLayer";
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
import { useStudioActions, type VideoFocus } from "./hooks/useStudioActions";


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
  // Pan-settle viewport merge: visible rect re-read + reconcile; whole-board load/undo/import unchanged.
  useViewportSync({
    activeBoardId, boardLoaded: boardQuery.data != null,
    boardRev: boardQuery.data?.rev ?? 0,
    boardTruncated: boardQuery.data?.truncated ?? false, canvasSize,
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
    exportProjectJson, exportJsonCanvas, exportSubtitlesAss, exportStoryboardBatch, uiFrameNodes, exportSelection, codeTarget, selectedUiFrame, exportSelectedImageHtml,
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
    reorderShots, toggleShotLink, updateShapeStyle,
  } = useTimelineActions({
    activeBoardId, batchUpdateNodes, edges, invalidateBoard, patchBoard, nodes, showNotice,
    updateNode,
  });
  const [videoFocus, setVideoFocus] = useState<VideoFocus | null>(null);
  const onStudioAction = useStudioActions({
    nodes, readOnly, batchUpdateNodes, updateNode, invalidateBoard, patchBoard,
    pickImageFor, setSelectedId, setShowTimeline, setVideoFocus, showNotice,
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
        {...{
          edges, activeBoardId, activeLayerId, addNode, addOverlayLayer, assetsPresence, assetsTab, cardSearchNav,
          deleteOverlayLayer, duplicateOverlayLayer, focusNode, insertFromLibrary, insertSubjectAndLink, applySubjectAsset, layerOrder, moveLayer,
          nodes, openImageEditor, openPngExport, patchBuiltinLayer, patchOverlayLayer, pickImageFor, readOnly, reorderCardLayers,
          reorderLayersTopFirst, saveCardLayerData, selected, selectedId, selectedIds, setActiveLayerId, setAssetsTab, setCardSearchNav,
          setPreviewId, setShowAssets, setShowLayers, showLayers, stepCardSearch, toggleFavorite, toggleHidden, toggleLayerLock,
        }}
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
                staggerBoardId, toggleFavorite, toggleLayerLock, toggleLock, togglePin, updateEdgeLabel, updateShapeStyle, updateTextStyle,
                viewport, visibleEdges, visibleNodes, onStudioAction,
              }}
              onResizeBy={(node, dw, dh) => updateNode.mutate({ id: node.id, w: Math.min(3000, Math.max(40, node.w + dw)), h: Math.min(3000, Math.max(24, node.h + dh)) })}
            />
            <MultiSelectBar
              {...{
                alignSelection, batchBarRef, canvasSize, closeMenus, createFrameAround, deleteSelection, duplicateSelection, exportAnimatedZip,
                groupSelection, ungroupSelection, exportTransparentZip, readOnly, runBatchGenerate, runBatchVariants, runBatchOutpaint, runBatchStyleUnify,
                selectedIds, selectedNodes, setBatchDialog, setSelectedId, setShowBatchAlign, setShowBatchMore, showBatchAlign, showBatchMore,
                stackSelection, toggleFavorite, toggleLayerLocks, togglePin, setCardStatus, setGenSize, viewport,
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
          backupReminderLabel={reminders.backupReminderLabel}
          onOpenBackup={() => setDataPanel("backup")}
          onDismissBackupReminder={reminders.dismissBackupReminder}
          cardReminderLabel={reminders.cardReminderLabel}
          onDismissCardReminder={reminders.dismissCardReminder}
          syncConflictNodeCount={syncConflict && syncQuery.data ? syncQuery.data.nodeCount : null} syncConflictUpdatedAt={syncQuery.data?.updatedAt ?? ""}
          onSyncRefresh={async () => { const [b, s2] = await Promise.all([boardQuery.refetch(), syncQuery.refetch()]); if (b.isError || s2.isError) { showNotice("刷新失败，画布仍是旧版，检查网络后再试", { kind: "error" }); return; } setSyncDismissedAt(s2.data?.updatedAt ?? syncQuery.data?.updatedAt ?? ""); showNotice("已刷新到最新版"); }} onSyncDismiss={() => setSyncDismissedAt(syncQuery.data?.updatedAt ?? "")}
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
            showZoomMenu, setShowZoomMenu,
          }}
        />
        <TimelineDock
          {...{
            addNode, animateViewport, canvasRef, canvasSize, edges, batchUpdateNodes, exportEditList, exportStoryboardBatch,
            showNotice, exportSubtitles, exportSubtitlesAss, focusNode, nodes, updateNode, readOnly, reorderShots,
            selectedId, selectedIds, setShowTimeline, setTimelinePreview, showMinimap, showTimeline, timelinePreview, viewport,
            runGenerationQueue, logClient, videoFocus, mutating, canUndo, canRedo,
          }}
          onUndo={() => void undo()} onRedo={() => void redo()} setSelectedId={setSelectedId}
          onOpenAi={() => setShowAiChat(true)} onStudioAction={onStudioAction}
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
          setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, setShowStory, setVariantInstruction, setVariantNodeId, showNotice,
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
            lockedGuideCount: lockedGuides.length,
          }}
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

        {...{

          audioInputRef, batchInputRef, fileInputRef, folderInputRef, importFiles, importInputRef, lottieInputRef, onAudioChosen,

          onFileChosen, onImportFile, onLottieChosen,

        }}

      />
    </div>
  );
}

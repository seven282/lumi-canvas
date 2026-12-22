import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { t } from "./lib/i18n";
import { useLocale } from "./hooks/useLocale";
// Composition layers: components/chrome/AppShell.tsx (docs/COMPONENTS.md).
import { AssetColumn } from "./components/chrome/AssetColumn";
import { AppShell, CanvasStage, OverlayLayer, type BatchImageTool } from "./components/chrome/AppShell";
import { useState } from "react";
import { FileInputs } from "./components/chrome/FileInputs";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts"; import { useCanvasPointer } from "./hooks/useCanvasPointer";
import { useExports } from "./hooks/useExports"; import { useReliability } from "./hooks/useReliability";
import { useHistory } from "./hooks/useHistory"; import { useLayers } from "./hooks/useLayers";
import { useBoardActions } from "./hooks/useBoardActions"; import { useGenerationQueue } from "./hooks/useGenerationQueue";
import { useBatchGeneration } from "./hooks/useBatchGeneration"; import { useSelectionActions } from "./hooks/useSelectionActions";
import { useTimelineActions } from "./hooks/useTimelineActions"; import { useAudioUpload } from "./hooks/useAudioUpload";
import { useLottieAndImport } from "./hooks/useLottieAndImport"; import { useLibraryActions } from "./hooks/useLibraryActions";
import { useImageUpload } from "./hooks/useImageUpload"; import { useCanvasDerived } from "./hooks/useCanvasDerived";
import { useRightPanelRenderers } from "./hooks/useRightPanelRenderers"; import { useAnimatedViewport } from "./hooks/useAnimatedViewport";
import { useAutoSnapshots } from "./hooks/useAutoSnapshots"; import { useWorkspaceData } from "./hooks/useWorkspaceData";
import { useViewportSync } from "./hooks/useViewportSync"; import { useCanvasUiState } from "./hooks/useCanvasUiState";
import { usePresentation } from "./hooks/usePresentation"; import { useMenuArrowKeys } from "./hooks/useMenuArrowKeys";
import { useAppReminders } from "./hooks/useAppReminders"; import { useSelectAllWhole } from "./hooks/useSelectAllWhole"; import { useStudioActions, type VideoFocus } from "./hooks/useStudioActions";
setFailureNoticeText(() => t("actionFailed"));

export function App() {
  // Locale switch re-renders the tree; i18n DOM layer re-applies glossary.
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
    showTopMore, viewport, canvasSize, setViewport,
  });
  useViewportSync({
    activeBoardId, boardLoaded: boardQuery.data != null,
    boardRev: boardQuery.data?.rev ?? 0,
    boardTruncated: boardQuery.data?.truncated ?? false, canvasSize,
    hasOverrides: Object.keys(overrides).length > 0, isOnline, mutating,
    panning, queryClient, queuedEdits: offlineQueue.length, viewport,
    keepIds: [...selectedIds, editingTextId, draggingId, connectFromId,
      openPanel?.nodeId].filter((v): v is number => v != null),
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
    endPointer, cancelGesture,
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
    addCommentFor, groupScopeOf, alignSelection, flipSelection,
  } = useLibraryActions({
    activeBoardId, addNode, batchCancelRef, batchGen, batchUpdateNodes, centerWorld,
    createNode, edges, invalidateBoard, patchBoard, logClient, markFreshNode, nodeById,
    nodes, readOnly, revealSpot, runGenerationQueue, selected, selectedNodes,
    setOverrides, setSelectedId, showNotice, updateNode,
  });
  const selectAllWhole = useSelectAllWhole({
    activeBoardId, boardData: boardQuery.data, nodes, queryClient, setSelection, showNotice,
  });
  useKeyboardShortcuts({
    batchUpdateNodes, cancelGesture, clipboardRef, closeMenus, contextMenu, copySelectionToClipboard, createFrameAround,
    deleteEdge, deleteSelection, duplicateSelection, finishGuide, fitAll, zoomToSelection, toggleMinimap, handTool, selectAllWhole, flipSelection,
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
  const [batchImageTool, setBatchImageTool] = useState<BatchImageTool>(null);
  const reminders = useAppReminders({ nodes, autoBackup, showNotice });
  return (
    <AppShell panning={panning}>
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
        <CanvasStage
          {...{
          activeBoardId, activeLayerId, canvasSize, commitTextEdit, connectFromId, connectPreview, copyNodePack,
          deleteEdge, deleteNode, deleteNodes, draggingId, duplicateNode, edgeInsertId, edgeLabelDraft,
          edgePath, editingTextId, exportCanvasPng, exportLottieCard, exportMarkdown, exportWorkflow, exportZip,
          flushInspector, freshEdgeId, freshNodeId, generatingId, groupScopeOf, handToolRef, highlightId,
          lockedGuides, insertOnEdge, layoutAnimating, marquee, moveLayer, nodeById, nodes,
          onNodePointerDown, onResizePointerDown, openImageEditor, openPanel, openPngExport, patchOverlayLayer, pickAudioFor,
          pickImageFor, pickLottieFor, readOnly, removeNodeImage, saveNodeTemplate, screenToWorld, selectCardLayer,
          selectedEdge, selectedEdgeGeom, selectedEdgeId, selectedId, selectedIds, setAngleNodeId, setRefineNodeId,
          setConnectFromId, setContextMenu, setEdgeInsertId, setEdgeLabelDraft, setEditingTextId, setInspectorFocus, setOpenPanel,
          setPreviewId, setPrototypeStartId, setSelectedEdgeId, setSelectedId, setSelectedIdState, setUiEditorId, showNotice,
          snapGuides, spaceDownRef, staggerBoardId, toggleFavorite, toggleLayerLock, toggleLock, togglePin,
          updateEdgeLabel, updateShapeStyle, updateTextStyle, viewport, visibleEdges, visibleNodes, onStudioAction,
          alignSelection, flipSelection, batchBarRef, closeMenus, createFrameAround, deleteSelection, duplicateSelection, exportAnimatedZip,
          groupSelection, ungroupSelection, exportTransparentZip, runBatchGenerate, runBatchVariants, runBatchOutpaint, runBatchStyleUnify,
          selectedNodes, setBatchDialog, setShowBatchAlign, setShowBatchMore, showBatchAlign, showBatchMore, stackSelection,
          toggleLayerLocks, setCardStatus, setGenSize, setCardDue, addNode, batchInputRef, openError, opening,
          retryOpen, setGuideStep, setShowGuide, setShowStory, slowOpen, canvasRef, panning,
          handTool, spaceDown, canvasBg, gridDensity, onCanvasPointerDown, onCanvasPointerMove, endPointer,
          importFiles, insertFromLibrary, updateNode, setBatchImageTool, textToolArmed,
          }}
        />
        <OverlayLayer
          {...{
          activeBoard, activeBoardId, autoBackup, boards, boardsPresence, closeMenus, closePanels,
          codeTarget, detectDuplicates, duplicateBusy, exportBusy, exportCanvasPng, exportCsv, exportEditList,
          exportEdl, exportFcpxml, exportOtio, exportXmeml, exportLottieCard, exportMarkdown, exportPresence,
          exportProjectJson, exportJsonCanvas, exportQcReport, exportSelectedImageHtml, exportSelection, exportShotPack, exportStoryboard,
          exportSubtitles, exportUiCode, exportWorkflow, exportZip, canRedo, canUndo, historyBusy,
          importInputRef, invalidateWorkspace, isOnline, mutating, nodes, numberShots, offlineQueue,
          openError, openPngExport, perfNow, boardView, lastDataTab, readOnly, readOnlyManual,
          redo, runBatchGenerate, selectedUiFrame, setBoardId, setConnectFromId, setContextMenu, setDataPanel,
          gridDensity, canvasBg, setReadOnly, onOpenKanban, onOpenCalendar, onOpenGantt, setSelectedEdgeId,
          setSelectedId, setShowAssets, setShowBoards, setShowExportMenu, setShowExportMore, onOpenHelp, onOpenHistory,
          setShowLayers, setShowSearch, onOpenShortcuts, setShowStory, setShowTidyMenu, setShowTimeline, setShowTopMore,
          onToggleTheme, showAssets, showBoards, showExportMenu, showExportMore, showHistory, showNotice,
          showSearch, showTidyMenu, showTopMore, syncConflict, syncQuery, theme, tidyLayout,
          topMorePresence, uiFrameNodes, undo, usingCache, bannerNode, bannerPresence, replayQueue,
          retryOpen, setTextToolArmed, textToolArmed, addNode, batchInputRef, connectFromId, createFrameAround,
          folderInputRef, handTool, moreToolsPresence, pickAudioFor, pickImageFor, pickLottieFor, selected,
          selectedNodes, setHandTool, setShowMoreTools, setShowShapeMenu, setShowTemplates, setShowUiGenerate, showMoreTools,
          showShapeMenu, animateViewport, bookmarksPresence, fitAll, zoomToSelection, setShowBookmarks, showBookmarks,
          showLayers, showMinimap, showTimeline, toggleMinimap, viewport, zoomStep, showZoomMenu,
          setShowZoomMenu, canvasRef, canvasSize, edges, batchUpdateNodes, exportStoryboardBatch, exportSubtitlesAss,
          focusNode, updateNode, reorderShots, selectedId, selectedIds, setTimelinePreview, timelinePreview,
          runGenerationQueue, logClient, videoFocus, generatingId, inspectorFocus, inspectorNode, inspectorWidth,
          selectedImageRefs, addCommentFor, aiPresence, generatePresence, inspectorPresence, renderAiChat, renderGeneratePanel,
          renderInspector, contextMenu, copyNodePack, deleteEdge, deleteSelection, duplicateSelection, exportTransparentZip,
          generateFromCard, groupScopeOf, lockGuidesFor, clearLockedGuides, moveLayer, nodeById, openImageEditor,
          pasteClipboard, setPreviewId, setSelection, selectAllWhole, setVariantInstruction, setVariantNodeId, toggleFavorite, toggleLayerLock,
          togglePin, setCardStatus, setCardDue, uploadSpotRef, batchCancelRef, batchGen, batchSkipRef,
          queueExpanded, queueNow, setBatchGen, setQueueExpanded, deleteNodes, duplicateGroups, duplicateKeeper,
          duplicateMerging, mergeDuplicateGroup, setDuplicateGroups, setDuplicateKeeper, angleNodeId, refineNodeId, setRefineNodeId,
          batchDialog, boardOpenMs, centerWorld, createAngleSlots, createSnapshot, dataPanel, deleteSnapshot,
          imageEditId, imageEditTab, invalidateBoard, patchBoard, markFreshNode, pngExportId, pngExportMode,
          previewId, prototypeStartId, restoreSnapshot, revealSpot, runMultiAngle, saveAutoBackup, serverNodes,
          setAngleNodeId, setBatchDialog, setImageEditId, setPngExportId, setPrototypeStartId, setShowHistory, setUiEditorId,
          showStory, showTemplates, smoothMode, showUiGenerate, snapshotsQuery, toggleSmoothMode, uiEditorId,
          variantInstruction, variantNodeId, visibleNodes, helpPresence, setGuideStep, setShowGuide, setShowHelp,
          dismissNotice, finishGuide, guideStep, insertFromLibrary, jumpToCard, notice, noticeLeaving,
          opening, recentCards, setShowMinimap, setShowShortcuts, setTheme, showGuide, showShortcuts,
          setGridDensity, setCanvasBg, presenting, presentIndex, presentOrder, stepPresentation, setPresenting,
          startPresentation, assetsPresence, cardSearchNav, setCardSearchNav, stepCardSearch, openPanel, showAiChat,
          setShowAiChat, onStudioAction, batchImageTool, setBoardView, setBatchImageTool, lockedGuides,
            backupReminderLabel: reminders.backupReminderLabel,
            onOpenBackup: () => setDataPanel("backup"),
            onDismissBackupReminder: reminders.dismissBackupReminder,
            cardReminderLabel: reminders.cardReminderLabel,
            onDismissCardReminder: reminders.dismissCardReminder,
            syncConflictNodeCount: syncConflict && syncQuery.data ? syncQuery.data.nodeCount : null,
            syncConflictUpdatedAt: syncQuery.data?.updatedAt ?? "",
            onSyncRefresh: async () => { const [b, s2] = await Promise.all([boardQuery.refetch(), syncQuery.refetch()]); if (b.isError || s2.isError) { showNotice("刷新失败，画布仍是旧版，检查网络后再试", { kind: "error" }); return; } setSyncDismissedAt(s2.data?.updatedAt ?? syncQuery.data?.updatedAt ?? ""); showNotice("已刷新到最新版"); },
            onSyncDismiss: () => setSyncDismissedAt(syncQuery.data?.updatedAt ?? ""),
          }}
        />
      </main>
      <FileInputs

        {...{

          audioInputRef, batchInputRef, fileInputRef, folderInputRef, importFiles, importInputRef, lottieInputRef, onAudioChosen,

          onFileChosen, onImportFile, onLottieChosen,

        }}

      />
    </AppShell>
  );
}

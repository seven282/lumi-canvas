// dialogs and tail overlays split from App so the composition
// root stays under the size cap and its fan-out shrinks.
import { memo, type ComponentProps } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { ContextMenu } from "./ContextMenu";
import { GenerationQueue } from "./GenerationQueue";
import { DuplicateCleanup } from "./DuplicateCleanup";
import { CanvasDialogs } from "./CanvasDialogs";
import { HelpDialog } from "./HelpDialog";
import { TailOverlays } from "./TailOverlays";

type AppOverlaysProps = ComponentProps<typeof ContextMenu> &
  ComponentProps<typeof GenerationQueue> & ComponentProps<typeof DuplicateCleanup> &
  ComponentProps<typeof CanvasDialogs> & ComponentProps<typeof HelpDialog> &
  ComponentProps<typeof TailOverlays>;

// #538 memo: pan/zoom re-renders App every frame; overlays take no
// viewport prop, so chromePropsEqual (callbacks ignored, data by
// identity/value) lets the whole overlay tree skip those frames.
export const AppOverlays = memo(function AppOverlays(p: AppOverlaysProps) {
  const {
    addCommentFor, addNode, canvasRef, canvasSize, clipboardEmpty, contextMenu, copyNodePack, createFrameAround, deleteEdge, generatingId,
    deleteSelection, detectDuplicates, duplicateSelection, edges, exportTransparentZip, exportZip, fitAll, generateFromCard,
    groupScopeOf, lockGuidesFor, clearLockedGuides, lockedGuideCount, moveLayer, nodeById, nodes, openImageEditor,
    openPngExport, pasteClipboard, pickImageFor, runBatchGenerate, selectedIds, selectedNodes, setConnectFromId, setContextMenu,
    setDataPanel, setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, selectAllWhole, setShowStory, setVariantInstruction, setVariantNodeId,
    showNotice, tidyLayout, toggleFavorite, toggleLayerLock, togglePin, setCardStatus, setCardDue, uploadSpotRef,
    batchCancelRef, batchGen, batchSkipRef, queueExpanded, queueNow, runGenerationQueue, setBatchGen, setQueueExpanded,
    deleteNodes, duplicateGroups, duplicateKeeper, duplicateMerging, focusNode, mergeDuplicateGroup, setDuplicateGroups, setDuplicateKeeper,
    activeBoard, activeBoardId, angleNodeId, refineNodeId, setRefineNodeId, autoBackup, batchDialog, batchUpdateNodes,
    boardOpenMs, centerWorld, createAngleSlots, createSnapshot, dataPanel, deleteSnapshot, exportBusy, imageEditId,
    imageEditTab, invalidateBoard, invalidateWorkspace, patchBoard, logClient, markFreshNode, offlineQueue, pngExportId,
    pngExportMode, previewId, prototypeStartId, readOnly, replayQueue, restoreSnapshot, revealSpot, runMultiAngle,
    saveAutoBackup, serverNodes, setAngleNodeId, setBatchDialog, setBoardId, setImageEditId, setPngExportId, setPrototypeStartId,
    setShowHistory, setShowTemplates, setShowUiGenerate, setUiEditorId, showHistory, showStory, showTemplates, smoothMode,
    showUiGenerate, snapshotsQuery, toggleSmoothMode, uiEditorId, updateNode, variantInstruction, variantNodeId, visibleNodes,
    helpPresence, setGuideStep, setShowGuide, setShowHelp, setShowSearch, batchInputRef, boards, dismissNotice,
    exportMarkdown, finishGuide, zoomToSelection, zoomActual, folderInputRef, guideStep, handTool, insertFromLibrary, jumpToCard,
    notice, noticeLeaving, opening, pickLottieFor, recentCards, selected, setHandTool, setShowAssets,
    setShowLayers, setShowMinimap, setShowShortcuts, setTextToolArmed, setTheme, showGuide, showMinimap,
    showSearch, showShortcuts, theme, gridDensity, setGridDensity, canvasBg, setCanvasBg, aiOpen,
  } = p;
  return (
    <>
      <ContextMenu
        addCommentFor={addCommentFor} addNode={addNode} canvasRef={canvasRef} canvasSize={canvasSize} clipboardEmpty={clipboardEmpty} contextMenu={contextMenu} generatingId={generatingId}
        copyNodePack={copyNodePack} createFrameAround={createFrameAround} deleteEdge={deleteEdge} deleteSelection={deleteSelection} detectDuplicates={detectDuplicates}
        duplicateSelection={duplicateSelection} edges={edges} exportTransparentZip={exportTransparentZip} exportZip={exportZip} fitAll={fitAll}
        generateFromCard={generateFromCard} groupScopeOf={groupScopeOf} lockGuidesFor={lockGuidesFor} clearLockedGuides={clearLockedGuides} lockedGuideCount={lockedGuideCount} moveLayer={moveLayer} nodeById={nodeById} nodes={nodes}
        openImageEditor={openImageEditor} openPngExport={openPngExport} pasteClipboard={pasteClipboard} pickImageFor={pickImageFor} runBatchGenerate={runBatchGenerate}
        selectedIds={selectedIds} selectedNodes={selectedNodes} setConnectFromId={setConnectFromId} setContextMenu={setContextMenu} setDataPanel={setDataPanel}
        setPreviewId={setPreviewId} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId} setSelection={setSelection} selectAllWhole={selectAllWhole} setShowStory={setShowStory}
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
        exportMarkdown={exportMarkdown} finishGuide={finishGuide} fitAll={fitAll} zoomToSelection={zoomToSelection} zoomActual={zoomActual} folderInputRef={folderInputRef} guideStep={guideStep}
        handTool={handTool} insertFromLibrary={insertFromLibrary} jumpToCard={jumpToCard} nodes={nodes} notice={notice}
        noticeLeaving={noticeLeaving} opening={opening} pickLottieFor={pickLottieFor} readOnly={readOnly} recentCards={recentCards}
        selected={selected} setBoardId={setBoardId} setConnectFromId={setConnectFromId} setDataPanel={setDataPanel} setGuideStep={setGuideStep}
        setHandTool={setHandTool} setPrototypeStartId={setPrototypeStartId} setSelectedEdgeId={setSelectedEdgeId} setSelectedId={setSelectedId} setShowAssets={setShowAssets}
        setShowGuide={setShowGuide} setShowHelp={setShowHelp} setShowHistory={setShowHistory} setShowLayers={setShowLayers} setShowMinimap={setShowMinimap}
        setShowSearch={setShowSearch} setShowShortcuts={setShowShortcuts} setShowUiGenerate={setShowUiGenerate} setTextToolArmed={setTextToolArmed}
        setTheme={setTheme} showGuide={showGuide} showMinimap={showMinimap} showNotice={showNotice} showSearch={showSearch}
        showShortcuts={showShortcuts} smoothMode={smoothMode} theme={theme} gridDensity={gridDensity} setGridDensity={setGridDensity} canvasBg={canvasBg} setCanvasBg={setCanvasBg} tidyLayout={tidyLayout} toggleSmoothMode={toggleSmoothMode} aiOpen={aiOpen}
      />
    </>
  );
}, chromePropsEqual);

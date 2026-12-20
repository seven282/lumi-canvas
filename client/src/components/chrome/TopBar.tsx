// Top bar (review items 80-85/90/91/94): project identity on
// the left (name + assets + 版本历史 + sync status), actions on
// the right via TopBarActions. Prop contract lives in
// TopBarProps.ts; each menu receives only its Pick<> fields,
// explicitly, and only mounts while its presence is mounted —
// closed menus no longer execute on every canvas pan frame.
import { memo } from "react";
import { ChevronDown, History, LayoutGrid } from "lucide-react";
import { localeTag } from "../../lib/i18n";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { BoardMenu } from "../panels/BoardMenu";
import { IconButton, ToggleChip } from "../ui";
import { TopBarActions } from "./TopBarActions";
import { TopBarExportMenu } from "./TopBarExportMenu";
import { TopBarMoreMenu } from "./TopBarMoreMenu";
import type { TopBarProps } from "./TopBarProps";

export type { TopBarProps } from "./TopBarProps";

export const TopBar = memo(function TopBar(props: TopBarProps) {
  const {
    activeBoard, activeBoardId, boards, boardsPresence, closeMenus,
    closePanels, exportPresence, invalidateWorkspace, isOnline, mutating,
    nodes, onOpenHistory, openError, setBoardId, setConnectFromId,
    setSelectedEdgeId, setSelectedId, setShowAssets, setShowBoards,
    setShowLayers, setShowStory, setShowTimeline, showAssets, showBoards,
    showHistory, showNotice, syncConflict, syncQuery, topMorePresence,
    usingCache,
  } = props;
  return (
    <header className="chrome-top pointer-events-none absolute inset-x-0 top-0 z-panel flex items-start justify-between gap-2 px-3 pt-safe-offset-3 sm:px-4">
      <div className="glass-panel pointer-events-auto relative flex min-w-0 items-center gap-0.5 rounded-full p-1">
        <ToggleChip
          data-popup
          aria-label="切换项目"
          aria-haspopup="menu"
          aria-expanded={showBoards}
          onClick={() => {
            closeMenus("boards");
            closePanels();
            setShowBoards((v) => !v);
          }}
          active={showBoards} tone="surface" inactive="transparent" size="sm" className="max-w-[24vw] justify-start text-left sm:max-w-60"
        >
          <span className="truncate text-body font-semibold tracking-tight" title={activeBoard?.name ?? (openError ? "没打开" : "加载中…")} data-i18n-ignore={activeBoard?.name ? true : undefined}>
            {activeBoard?.name ?? (openError ? "没打开" : "加载中…")}
          </span>
          <ChevronDown size={15} className="chevron-rotate shrink-0 text-dim" />
        </ToggleChip>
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
            invalidateWorkspace={invalidateWorkspace}
            showNotice={showNotice}
            onOpenStory={() => {
              setShowBoards(false);
              setShowStory(true);
            }}
          />
        )}
        <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border" />
        <IconButton
          variant="plain"
          type="button"
          aria-label="资产管理：画布资产与全部资产"
          aria-pressed={showAssets}
          title="资产"
          onClick={() => {
            closeMenus();
            setShowLayers(false);
            setShowTimeline(false);
            setShowAssets((v) => !v);
          }}
          className={showAssets ? "bg-surface-2 text-accent" : ""}
        >
          <LayoutGrid size={17} />
        </IconButton>
        {/* 版本历史 beside the project name (item 85, desktop):
            the recovery entry lives with file identity; mobile
            keeps the 更多 menu row (sm:hidden there). */}
        <IconButton
          variant="plain"
          type="button"
          aria-label="版本历史"
          aria-pressed={showHistory}
          title="版本历史"
          onClick={() => {
            closeMenus();
            onOpenHistory();
          }}
          className={`hidden sm:flex ${showHistory ? "bg-surface-2 text-accent" : ""}`}
        >
          <History size={17} />
        </IconButton>
        <span className="hidden shrink-0 items-center gap-1.5 border-l border-border pl-2.5 pr-1 text-caption tabular-nums text-dim md:flex">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${mutating > 0 ? "save-dot-busy bg-[var(--warning)]" : "bg-[var(--success)]"}`}
          />
          {nodes.length} 节点 ·{" "}
          {!isOnline || usingCache
            ? "离线缓存"
            : mutating > 0
              ? "保存中…"
              : syncConflict
                ? "别处有更新"
                : syncQuery.data
                  ? `已同步 ${new Date(syncQuery.data.serverTime).toLocaleTimeString(localeTag(), { hour: "2-digit", minute: "2-digit", hour12: false })}`
                  : "已保存"}
        </span>
      </div>
      <TopBarActions
        canUndo={props.canUndo}
        closeMenus={closeMenus}
        closePanels={closePanels}
        exportBusy={props.exportBusy}
        historyBusy={props.historyBusy}
        onStartPresentation={props.onStartPresentation}
        onToggleTheme={props.onToggleTheme}
        readOnly={props.readOnly}
        readOnlyManual={props.readOnlyManual}
        setReadOnly={props.setReadOnly}
        setShowExportMenu={props.setShowExportMenu}
        setShowExportMore={props.setShowExportMore}
        setShowSearch={props.setShowSearch}
        setShowTopMore={props.setShowTopMore}
        showExportMenu={props.showExportMenu}
        showNotice={showNotice}
        showSearch={props.showSearch}
        showTopMore={props.showTopMore}
        theme={props.theme}
        undo={props.undo}
        exportMenu={
          exportPresence.mounted ? (
            <TopBarExportMenu
              activeBoard={activeBoard}
              codeTarget={props.codeTarget}
              exportBusy={props.exportBusy}
              exportCanvasPng={props.exportCanvasPng}
              exportCsv={props.exportCsv}
              exportEditList={props.exportEditList}
              exportEdl={props.exportEdl}
              exportFcpxml={props.exportFcpxml}
              exportOtio={props.exportOtio} exportXmeml={props.exportXmeml}
              exportLottieCard={props.exportLottieCard}
              exportMarkdown={props.exportMarkdown}
              exportPresence={exportPresence}
              exportProjectJson={props.exportProjectJson}
              exportQcReport={props.exportQcReport}
              exportSelectedImageHtml={props.exportSelectedImageHtml}
              exportSelection={props.exportSelection}
              exportShotPack={props.exportShotPack}
              exportStoryboard={props.exportStoryboard}
              exportSubtitles={props.exportSubtitles}
              exportUiCode={props.exportUiCode}
              exportWorkflow={props.exportWorkflow}
              exportZip={props.exportZip}
              importInputRef={props.importInputRef}
              nodes={nodes}
              openPngExport={props.openPngExport}
              selectedUiFrame={props.selectedUiFrame}
              setSelectedId={setSelectedId}
              setShowExportMenu={props.setShowExportMenu}
              setShowExportMore={props.setShowExportMore}
              showExportMore={props.showExportMore}
              showNotice={showNotice}
              uiFrameNodes={props.uiFrameNodes}
            />
          ) : null
        }
        moreMenu={
          topMorePresence.mounted ? (
            <TopBarMoreMenu
              autoBackup={props.autoBackup}
              boardView={props.boardView}
              canRedo={props.canRedo}
              canvasBg={props.canvasBg}
              detectDuplicates={props.detectDuplicates}
              duplicateBusy={props.duplicateBusy}
              gridDensity={props.gridDensity}
              historyBusy={props.historyBusy}
              lastDataTab={props.lastDataTab}
              nodes={nodes}
              numberShots={props.numberShots}
              offlineQueue={props.offlineQueue}
              onCanvasBg={props.onCanvasBg}
              onGridDensity={props.onGridDensity}
              onOpenCalendar={props.onOpenCalendar}
              onOpenGantt={props.onOpenGantt}
              onOpenHelp={props.onOpenHelp}
              onOpenHistory={onOpenHistory}
              onOpenKanban={props.onOpenKanban}
              onOpenShortcuts={props.onOpenShortcuts}
              onStartPresentation={props.onStartPresentation}
              onToggleTheme={props.onToggleTheme}
              perfNow={props.perfNow}
              readOnly={props.readOnly}
              readOnlyManual={props.readOnlyManual}
              redo={props.redo}
              runBatchGenerate={props.runBatchGenerate}
              setConnectFromId={setConnectFromId}
              setContextMenu={props.setContextMenu}
              setDataPanel={props.setDataPanel}
              setReadOnly={props.setReadOnly}
              setShowTidyMenu={props.setShowTidyMenu}
              setShowTopMore={props.setShowTopMore}
              showHistory={showHistory}
              showNotice={showNotice}
              showTidyMenu={props.showTidyMenu}
              theme={props.theme}
              tidyLayout={props.tidyLayout}
              topMorePresence={topMorePresence}
              usingCache={usingCache}
            />
          ) : null
        }
      />
    </header>
  );
}, chromePropsEqual);

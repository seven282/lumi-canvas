// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ExportScope, type BoardStateSnapshot, type ContextMenuState } from "../../lib/app-shared";
import { type OfflineQueueEntry, type CodeExportTarget, type PerfAssessment } from "../../lib/core";
import { BoardMenu } from "../panels/BoardMenu";
import { Spinner } from "../ui";
import { type UseQueryResult } from "@tanstack/react-query";
import { ChevronDown, LayoutGrid, Search, Download, MoreHorizontal } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

import { TopBarExportMenu } from "./TopBarExportMenu";
import { TopBarMoreMenu } from "./TopBarMoreMenu";

export interface TopBarProps {
  activeBoard: { id: number; name: string; nodeCount: number; updatedAt: string; } | null;
  activeBoardId: number | null;
  autoBackup: { enabled: boolean; intervalMin: number; lastAt: number; lastKey: string; };
  boards: { id: number; name: string; nodeCount: number; updatedAt: string; }[];
  boardsPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: string | undefined) => void;
  closePanels: () => void;
  codeTarget: CodeExportTarget<CanvasNode>;
  detectDuplicates: () => Promise<void>;
  duplicateBusy: boolean;
  exportBusy: string | null;
  exportCanvasPng: (scope?: ExportScope | undefined) => Promise<void>;
  exportCsv: (scope?: ExportScope | undefined) => Promise<void>;
  exportEditList: () => Promise<void>;
  exportLottieCard: (node: CanvasNode, format?: "json" | "html") => Promise<void>;
  exportMarkdown: (scope?: ExportScope | undefined) => Promise<void>;
  exportPresence: { mounted: boolean; leaving: boolean; };
  exportProjectJson: (scope?: ExportScope | undefined) => Promise<void>;
  exportQcReport: () => Promise<void>;
  exportSelectedImageHtml: (node: CanvasNode) => Promise<void>;
  exportSelection: CanvasNode[];
  exportShotPack: () => Promise<void>;
  exportStoryboard: () => Promise<void>;
  exportSubtitles: () => Promise<void>;
  exportUiCode: (kind: "html" | "react" | "tokens" | "design" | "package") => Promise<void>;
  exportWorkflow: (scope?: ExportScope | undefined) => Promise<void>;
  exportZip: (scope?: ExportScope | undefined, opts?: { directDownload?: boolean | undefined; } | undefined) => Promise<void>;
  futureRef: RefObject<BoardStateSnapshot[]>;
  historyBusy: boolean;
  importInputRef: RefObject<HTMLInputElement | null>;
  invalidateBoard: () => void;
  isOnline: boolean;
  mutating: number;
  nodes: CanvasNode[];
  numberShots: () => void;
  offlineQueue: OfflineQueueEntry[];
  openError: boolean;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  pastRef: RefObject<BoardStateSnapshot[]>;
  perfNow: PerfAssessment;
  readOnly: boolean;
  readOnlyManual: boolean;
  redo: () => void;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  selectedUiFrame: CanvasNode | null;
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setDataPanel: Dispatch<SetStateAction<"trash" | "activity" | "backup" | "ops" | null>>;
  setGuideStep: Dispatch<SetStateAction<number>>;
  setReadOnly: Dispatch<SetStateAction<boolean>>;
  onStartPresentation: () => void;
  onOpenKanban: () => void;
  onOpenCalendar: () => void;
  onOpenGantt: () => void;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowBoards: Dispatch<SetStateAction<boolean>>;
  setShowExportMenu: Dispatch<SetStateAction<boolean>>;
  setShowExportMore: Dispatch<SetStateAction<boolean>>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  setShowHelp: Dispatch<SetStateAction<boolean>>;
  setShowHistory: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  setShowShortcuts: Dispatch<SetStateAction<boolean>>;
  setShowStory: Dispatch<SetStateAction<boolean>>;
  setShowTidyMenu: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setShowTopMore: Dispatch<SetStateAction<boolean>>;
  setTheme: Dispatch<SetStateAction<"dark" | "light">>;
  showAssets: boolean;
  showBoards: boolean;
  showExportMenu: boolean;
  showExportMore: boolean;
  showHistory: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showSearch: boolean;
  showTidyMenu: boolean;
  showTopMore: boolean;
  syncConflict: boolean;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  theme: "dark" | "light";
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  topMorePresence: { mounted: boolean; leaving: boolean; };
  uiFrameNodes: CanvasNode[];
  undo: () => void;
  usingCache: boolean;
}

export function TopBar(props: TopBarProps) {
  const {
    activeBoard, activeBoardId, boards, boardsPresence, closeMenus, closePanels, exportBusy,
    invalidateBoard, isOnline, mutating, nodes, openError, readOnlyManual, setBoardId,
    setConnectFromId, setSelectedEdgeId, setSelectedId, setShowAssets, setShowBoards,
    setShowExportMenu, setShowExportMore, setShowLayers, setShowSearch, setShowStory, setShowTimeline,
    setShowTopMore, showAssets, showBoards, showExportMenu, showNotice, showSearch, showTopMore,
    syncConflict, syncQuery, usingCache,
  } = props;
  return (
    <>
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
            <TopBarExportMenu {...props} />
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
            <TopBarMoreMenu {...props} />
          </div>
        </div>
      </header>
    </>
  );
}

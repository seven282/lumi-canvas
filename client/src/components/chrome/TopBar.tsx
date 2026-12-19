// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ExportScope, type BoardStateSnapshot, type ContextMenuState } from "../../lib/app-shared";
import { APP_VERSION, APP_RELEASE_NOTE, type OfflineQueueEntry, type CodeExportTarget, type PerfAssessment } from "../../lib/core";
import { sortedShots } from "../../lib/node-utils";
import { NUMBERING_PRESETS } from "../../lib/shot-numbering";
import { writeNumberingRule } from "../../lib/prefs";
import { exportPreflight } from "../../lib/video-rhythm";
import { BoardMenu } from "../panels/BoardMenu";
import { ExportMenuItem } from "../panels/ExportMenuItem";
import { Spinner, MenuDivider, MenuGroup, MenuItem } from "../ui";
import { type UseQueryResult } from "@tanstack/react-query";
import { ChevronDown, LayoutGrid, Search, Download, Archive, Image as ImageIcon, CirclePlay, FileCode2, FileJson, Upload, MoreHorizontal, Braces, Palette, FileText, Table2, Film, Clapperboard, ShieldCheck, Workflow, Eye, History, Sun, Moon, Undo2, Redo2, Trash2, Activity, HelpCircle, Info, MousePointerClick, Presentation, SquareKanban } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export function TopBar(props: {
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
}) {
  const {
    activeBoard, activeBoardId, autoBackup, boards, boardsPresence, closeMenus,
    closePanels, codeTarget, detectDuplicates, duplicateBusy, exportBusy, exportCanvasPng,
    exportCsv, exportEditList, exportLottieCard, exportMarkdown, exportPresence, exportProjectJson,
    exportQcReport, exportSelectedImageHtml, exportSelection, exportShotPack, exportStoryboard, exportSubtitles,
    exportUiCode, exportWorkflow, exportZip, futureRef, historyBusy, importInputRef,
    invalidateBoard, isOnline, mutating, nodes, numberShots, offlineQueue,
    openError, openPngExport, pastRef, perfNow, readOnly, readOnlyManual,
    redo, runBatchGenerate, selectedUiFrame, setBoardId, setConnectFromId, setContextMenu,
    setDataPanel, setGuideStep, setReadOnly, onStartPresentation, onOpenKanban, setSelectedEdgeId, setSelectedId, setShowAssets,
    setShowBoards, setShowExportMenu, setShowExportMore, setShowGuide, setShowHelp, setShowHistory,
    setShowLayers, setShowSearch, setShowStory, setShowTidyMenu, setShowTimeline, setShowTopMore,
    setTheme, showAssets, showBoards, showExportMenu, showExportMore, showHistory,
    showNotice, showSearch, showTidyMenu, showTopMore, syncConflict, syncQuery,
    theme, tidyLayout, topMorePresence, uiFrameNodes, undo, usingCache,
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
                {(() => {
                  const preflight = exportPreflight(nodes);
                  return (
                    <p
                      aria-label="导出预检结果"
                      role="status"
                      className={`mx-2.5 mb-1.5 rounded-xl px-2.5 py-1.5 text-xs leading-relaxed ${preflight.ok ? "bg-[var(--surface-2)] text-[var(--dim)]" : "bg-[var(--warning-soft)] text-[var(--warning)]"}`}
                    >
                      {preflight.summary}
                    </p>
                  );
                })()}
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
                  aria-label="演示模式：隐藏工具栏，逐张走卡片"
                  onClick={() => {
                    setShowTopMore(false);
                    onStartPresentation();
                  }}
                >
                  <Presentation size={17} className="shrink-0 text-[var(--dim)]" />
                  演示模式
                  <span className="menu-hint">逐张走卡</span>
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="看板视图：按状态分列管理卡片和截止日期"
                  onClick={() => {
                    setShowTopMore(false);
                    onOpenKanban();
                  }}
                >
                  <SquareKanban size={17} className="shrink-0 text-[var(--dim)]" />
                  看板视图
                  <span className="menu-hint">状态分列</span>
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
                        {NUMBERING_PRESETS.map((preset) => (
                          <MenuItem
                            key={preset.key}
                            type="button"
                            role="menuitem"
                            aria-label={`镜头编号规则 ${preset.label} 并重新编号`}
                            sub
                            onClick={() => {
                              writeNumberingRule(preset.rule);
                              setShowTopMore(false);
                              numberShots();
                            }}
                          >
                            编号规则 · {preset.label}
                          </MenuItem>
                        ))}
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
    </>
  );
}

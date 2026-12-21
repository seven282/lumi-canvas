// Top-bar right capsule (review items 80-84/90/91): extracted
// from TopBar so the bar itself stays under its line ratchet.
// Button budget: mobile gets exactly one new resident button
// （撤销， sm:hidden — the zoom bar hides undo/redo on phones);
// desktop adds 演示 + 主题 (hidden sm:flex) for five buttons
// total, under the six-button cap in docs/COMPONENTS.md. The
// matching 更多 menu rows carry the opposite breakpoint class,
// so each function keeps exactly one visible entry per width.
import { Download, Eye, Moon, MoreHorizontal, Presentation, Search, Sun, Undo2 } from "lucide-react";
import { t } from "../../lib/i18n";
import { IconButton, ToggleChip } from "../ui/Button";
import { Spinner } from "../ui/Feedback";
import type { TopBarActionsProps } from "./TopBarProps";

export function TopBarActions(props: TopBarActionsProps) {
  const {
    canUndo, closeMenus, closePanels, exportBusy, historyBusy,
    onStartPresentation, onToggleTheme, readOnlyManual, setReadOnly,
    setShowExportMenu, setShowExportMore, setShowSearch, setShowTopMore,
    showExportMenu, showNotice, showSearch, showTopMore, theme, undo,
    exportMenu, moreMenu,
  } = props;
  const themeLabel = theme === "dark" ? "切换浅色主题" : "切换深色主题";
  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-2">
      {/* Read-only state pill (item 83): only while manual
          read-only is on — zero width otherwise, labelled, and
          one tap exits. Replaces the old 1.5px dot on 更多. */}
      {readOnlyManual && (
        <ToggleChip
          type="button"
          active
          aria-label={t("readOnlyExitLabel")}
          aria-pressed={true}
          title={t("readOnlyExitLabel")}
          onClick={() => {
            setReadOnly(false);
            showNotice("已退出只读，可以编辑了");
          }}
          className="glass-panel shrink-0 rounded-full"
        >
          <Eye size={15} className="shrink-0" />
          <span className="whitespace-nowrap">{t("readOnlyExitPill")}</span>
        </ToggleChip>
      )}
      <div className="glass-panel flex shrink-0 flex-nowrap items-center gap-0.5 rounded-full p-1">
        <IconButton
          variant="plain"
          type="button"
          aria-label="撤销"
          title="撤销（Ctrl+Z）"
          disabled={!canUndo || historyBusy}
          onClick={undo}
          className="sm:hidden"
        >
          <Undo2 size={17} />
        </IconButton>
        <IconButton
          variant="plain"
          type="button"
          aria-label="演示模式：隐藏工具栏，逐张走卡片"
          title="演示模式"
          onClick={() => {
            closeMenus();
            onStartPresentation();
          }}
          className="hidden sm:flex"
        >
          <Presentation size={17} />
        </IconButton>
        <IconButton
          variant="plain"
          type="button"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={onToggleTheme}
          className="hidden sm:flex"
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <IconButton
          variant="plain"
          type="button"
          aria-label="全局搜索"
          aria-pressed={showSearch}
          title="搜索 Ctrl+K"
          onClick={() => {
            // Opening search closes transient menus (item 92) —
            // it used to stack over an open 更多/导出 menu.
            closeMenus();
            setShowSearch(true);
          }}
          className={showSearch ? "bg-surface-2" : ""}
        >
          <Search size={17} />
        </IconButton>
        <div className="relative">
          <IconButton
            variant="plain"
            type="button"
            data-popup
            aria-label={exportBusy ? "导出中…" : "导出"}
            aria-haspopup="menu"
            aria-expanded={showExportMenu}
            title={
              readOnlyManual
                ? "只读预览中不能导出，先退出只读"
                : exportBusy
                  ? "导出中…"
                  : "导出"
            }
            disabled={readOnlyManual}
            onClick={() => {
              closeMenus("export");
              closePanels();
              if (!showExportMenu) setShowExportMore(false);
              setShowExportMenu((v) => !v);
            }}
            className={showExportMenu ? "bg-surface-2" : ""}
          >
            {exportBusy ? <Spinner size={17} /> : <Download size={17} />}
          </IconButton>
          {exportMenu}
        </div>
        <div className="relative">
          <IconButton
            variant="plain"
            type="button"
            data-popup
            aria-label="更多"
            aria-haspopup="menu"
            aria-expanded={showTopMore}
            title="更多"
            onClick={() => {
              closeMenus("topMore");
              closePanels();
              setShowTopMore((v) => !v);
            }}
            className={showTopMore ? "bg-surface-2" : ""}
          >
            <MoreHorizontal size={17} />
          </IconButton>
          {moreMenu}
        </div>
      </div>
    </div>
  );
}

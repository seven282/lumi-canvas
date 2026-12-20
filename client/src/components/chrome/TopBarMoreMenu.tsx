// Top-bar 更多 menu (review items 80/86-89/97/99): slimmed
// from ~20 rows to 11 on desktop by promoting 演示/主题/版本
// 历史 to the top bar (their rows here are mobile-only),
// merging 数据 4 rows into 数据与备份 (reopens the last tab),
// 帮助 4 rows into 2 （引导 lives in the help dialog, 关于
// version sits at its foot), and gathering theme/appearance/
// language/tooltips under 外观与偏好. 画布外观 （网格+背景）
// moved here from the 快捷键 dialog, which is shortcuts only
// again. Language/tooltip rows deliberately keep the menu
// open (item 92) so the change is visible in place.
import { useMemo, useState } from "react";
import {
  ChevronDown, Archive, Eye, HelpCircle, History, Keyboard,
  MessageSquareText, Moon, Palette, Redo2, Sun,
  WandSparkles,
} from "lucide-react";
import { t } from "../../lib/i18n";
import { sortedShots } from "../../lib/node-utils";
import { writeNumberingRule } from "../../lib/prefs";
import { NUMBERING_PRESETS } from "../../lib/shot-numbering";
import { setTooltipsEnabled, tooltipsEnabled } from "../../lib/tooltip";
import { MenuGroup, MenuItem, Spinner } from "../ui";
import { CanvasAppearanceControls } from "./CanvasAppearanceControls";
import { TopBarLanguageMenu } from "./TopBarLanguageMenu";
import { TopBarViewMenu } from "./TopBarViewMenu";
import type { TopBarMoreMenuProps } from "./TopBarProps";

export function TopBarMoreMenu(props: TopBarMoreMenuProps) {
  const {
    autoBackup, boardView, canRedo, canvasBg, detectDuplicates,
    duplicateBusy, gridDensity, historyBusy, lastDataTab, nodes,
    numberShots, offlineQueue, onCanvasBg, onGridDensity,
    onOpenCalendar, onOpenGantt, onOpenHelp, onOpenHistory,
    onOpenKanban, onOpenShortcuts, onStartPresentation, onToggleTheme,
    perfNow, readOnly, readOnlyManual, redo, runBatchGenerate,
    setConnectFromId, setContextMenu, setDataPanel, setReadOnly,
    setShowTidyMenu, setShowTopMore, showHistory, showNotice,
    showTidyMenu, theme, tidyLayout, topMorePresence, usingCache,
  } = props;
  const [showTooltips, setShowTooltips] = useState(() => tooltipsEnabled());
  const [showAppearance, setShowAppearance] = useState(false);
  // One sorted pass per render (item 97): the batch-generate row
  // used to call sortedShots twice (targets + count).
  const shots = useMemo(
    () => (showTidyMenu ? sortedShots(nodes) : []),
    [showTidyMenu, nodes],
  );
  const backupFailed =
    (autoBackup.lastErrorAt ?? 0) > autoBackup.lastAt;
  const dataHint =
    offlineQueue.length > 0
      ? `待同步 ${offlineQueue.length} 项`
      : backupFailed
        ? "备份失败待重试"
        : autoBackup.enabled
          ? `自动备份已开启 · ${autoBackup.intervalMin} 分钟`
          : perfNow.level !== "ok"
            ? "画布偏重"
            : "自动备份已关闭";
  return (
    <div
      data-popup
      role="menu"
      aria-label="更多菜单"
      className={`glass-panel menu-panel scroll-fade-y absolute right-0 top-full z-menu mt-2 max-h-menu origin-top-right overflow-y-auto ${topMorePresence.leaving ? "menu-out leaving" : "menu-in"}`}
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
              : "只读预览中：可平移、缩放、看图，不能改卡（这是预览开关，不是分享权限）",
          );
        }}
      >
        <Eye size={17} className="shrink-0 text-[var(--dim)]" />
        {readOnlyManual ? "退出只读预览" : "只读预览"}
        {readOnlyManual && <span className="menu-hint">开</span>}
      </MenuItem>
      <TopBarViewMenu
        boardView={boardView}
        onCloseMenu={() => setShowTopMore(false)}
        onStartPresentation={onStartPresentation}
        onOpenKanban={onOpenKanban}
        onOpenCalendar={onOpenCalendar}
        onOpenGantt={onOpenGantt}
      />
      <MenuItem
        type="button"
        role="menuitem"
        aria-label="版本历史"
        aria-pressed={showHistory}
        className="sm:hidden"
        onClick={() => {
          setShowTopMore(false);
          onOpenHistory();
        }}
      >
        <History size={17} className="shrink-0 text-[var(--dim)]" />
        版本历史
      </MenuItem>
      <MenuItem
        type="button"
        role="menuitem"
        aria-label="重做"
        disabled={!canRedo || historyBusy}
        className="sm:hidden"
        onClick={() => {
          setShowTopMore(false);
          redo();
        }}
      >
        <Redo2 size={17} className="shrink-0 text-[var(--dim)]" />
        重做
        <span className="menu-hint">Ctrl+Shift+Z</span>
      </MenuItem>
      {!readOnly && (
        <>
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
              <WandSparkles size={17} className="shrink-0 text-[var(--dim)]" />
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
                  void runBatchGenerate(shots);
                }}
              >
                全部镜头批量出图
                <span className="menu-hint">{shots.length} 镜</span>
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
        aria-label="打开数据与备份：回收站、操作记录、自动备份与运行状态"
        onClick={() => {
          setShowTopMore(false);
          setDataPanel(lastDataTab);
        }}
      >
        <Archive size={17} className="shrink-0 text-[var(--dim)]" />
        {t("dataAndBackup")}
        <span className="menu-hint">{dataHint}</span>
      </MenuItem>
      <MenuGroup>{t("appearancePrefs")}</MenuGroup>
      <MenuItem
        type="button"
        role="menuitem"
        aria-label={theme === "dark" ? "切换浅色主题" : "切换深色主题"}
        className="sm:hidden"
        onClick={() => {
          setShowTopMore(false);
          onToggleTheme();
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
        aria-label="画布外观：网格密度与背景色"
        aria-expanded={showAppearance}
        onClick={() => setShowAppearance((v) => !v)}
      >
        <Palette size={17} className="shrink-0 text-[var(--dim)]" />
        {t("canvasAppearance")}
        <ChevronDown size={15} className="chevron-rotate menu-hint" />
      </MenuItem>
      {showAppearance && (
        <div className="px-2.5 pb-2">
          <CanvasAppearanceControls
            gridDensity={gridDensity}
            onGridDensity={onGridDensity}
            canvasBg={canvasBg}
            onCanvasBg={onCanvasBg}
          />
        </div>
      )}
      <TopBarLanguageMenu />
      <MenuItem
        type="button"
        role="menuitemcheckbox"
        aria-label="显示工具提示"
        aria-checked={showTooltips}
        onClick={() => {
          const next = !showTooltips;
          setShowTooltips(next);
          setTooltipsEnabled(next);
        }}
      >
        <MessageSquareText size={17} className="shrink-0 text-[var(--dim)]" />
        显示工具提示
        <span className="menu-hint">{showTooltips ? "开" : "关"}</span>
      </MenuItem>
      <MenuGroup>帮助</MenuGroup>
      <MenuItem
        type="button"
        role="menuitem"
        aria-label="快捷键面板"
        onClick={() => {
          setShowTopMore(false);
          onOpenShortcuts();
        }}
      >
        <Keyboard size={17} className="shrink-0 text-[var(--dim)]" />
        快捷键
        <span className="menu-hint">?</span>
      </MenuItem>
      <MenuItem
        type="button"
        role="menuitem"
        aria-label="使用帮助"
        onClick={() => {
          setShowTopMore(false);
          onOpenHelp();
        }}
      >
        <HelpCircle size={17} className="shrink-0 text-[var(--dim)]" />
        使用帮助
      </MenuItem>
    </div>
  );
}

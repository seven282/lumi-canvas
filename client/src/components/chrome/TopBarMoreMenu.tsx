// Top-bar 更多 menu: slimmed
import { useMemo, useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { ChevronDown, Archive, Eye, HelpCircle, History, Keyboard, MessageSquareText, Moon, Palette , Sun, WandSparkles } from "lucide-react";
import { t } from "../../lib/i18n";
import { sortedShots } from "../../lib/node-utils";
import { writeNumberingRule } from "../../lib/prefs";
import { isDefaultNumbering, NUMBERING_PRESETS } from "../../lib/shot-numbering";
import { setTooltipsEnabled, tooltipsEnabled } from "../../lib/tooltip";
import { MenuGroup, MenuItem, MenuPanel } from "../ui/Menu";
import { Spinner } from "../ui/Feedback";
import { CanvasAppearanceControls } from "./CanvasAppearanceControls";
import { TopBarLanguageMenu } from "./TopBarLanguageMenu";
import { TopBarViewMenu } from "./TopBarViewMenu";
import type { TopBarMoreMenuProps } from "./TopBarPropsMenus";

export function TopBarMoreMenu(props: TopBarMoreMenuProps) {
  const {
    autoBackup, boardView, canvasBg,
    duplicateBusy, gridDensity, lastDataTab, nodes,
    numberShots, onSeparateNodes, activeBoardId, offlineQueue, onCanvasBg, onGridDensity,
    onOpenCalendar, onOpenGantt, onOpenHelp, onOpenHistory,
    onOpenKanban, onOpenShortcuts, onStartPresentation, onToggleTheme,
    perfNow, readOnly, readOnlyManual, runBatchGenerate,
    setConnectFromId, setContextMenu, setDataPanel, setReadOnly,
    setShowTidyMenu, setShowTopMore, showHistory, showNotice,
    showTidyMenu, theme, tidyLayout, topMorePresence, usingCache,
  } = props;
  const [showTooltips, setShowTooltips] = useState(() => tooltipsEnabled());
  const [showAppearance, setShowAppearance] = useState(false);
  // One sorted pass per render: the batch-generate row used to call sortedShots twice (targets + count).
  const shots = useMemo(() => (showTidyMenu ? sortedShots(nodes) : []), [showTidyMenu, nodes],);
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
    <MenuPanel
      data-popup
      role="menu"
      aria-label="更多菜单"
      scroll leaving={topMorePresence.leaving} className="right-0 top-full mt-2 max-h-menu origin-top-right overflow-y-auto scroll-fade-y"
    >
      <MenuGroup>画布</MenuGroup>
      {/* Review17 #562: exit lives only on the top-bar pill;
          this row only enters read-only. */}
      {!readOnlyManual && (
      <MenuItem
        type="button"
        role="menuitem"
        aria-label="只读预览"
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
        <Eye size={ICON_SIZE.md} className="u-ic-dim" />
        只读预览
      </MenuItem>
      )}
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
        <History size={ICON_SIZE.md} className="u-ic-dim" />
        版本历史
      </MenuItem>
      {!readOnly && (
        <>
          <MenuItem
            type="button"
            role="menuitem"
            aria-label="智能整理"
            aria-expanded={showTidyMenu}
            disabled={duplicateBusy}
            aria-busy={duplicateBusy || undefined}
            onClick={() => setShowTidyMenu((v) => !v)}
          >
            {duplicateBusy ? (
              <Spinner size={ICON_SIZE.md} className="u-ic-dim" />
            ) : (
              <WandSparkles size={ICON_SIZE.md} className="u-ic-dim" />
            )}
            智能整理
            <ChevronDown size={ICON_SIZE.sm} className="chevron-rotate menu-hint" />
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
              <MenuItem
                type="button"
                role="menuitem"
                aria-label="节点分离：提示词独立成卡并自动连线"
                sub
                onClick={() => {
                  setShowTopMore(false);
                  if (activeBoardId != null) onSeparateNodes(activeBoardId);
                }}
              >
                节点分离 · 提示词成卡自动连线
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
                  编号规则 · {preset.label}{isDefaultNumbering(preset.rule) ? "（默认）" : ""}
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
        <Archive size={ICON_SIZE.md} className="u-ic-dim" />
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
          <Sun size={ICON_SIZE.md} className="u-ic-dim" />
        ) : (
          <Moon size={ICON_SIZE.md} className="u-ic-dim" />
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
        <Palette size={ICON_SIZE.md} className="u-ic-dim" />
        {t("canvasAppearance")}
        <ChevronDown size={ICON_SIZE.sm} className="chevron-rotate menu-hint" />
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
        <MessageSquareText size={ICON_SIZE.md} className="u-ic-dim" />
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
        <Keyboard size={ICON_SIZE.md} className="u-ic-dim" />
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
        <HelpCircle size={ICON_SIZE.md} className="u-ic-dim" />
        使用帮助
      </MenuItem>
    </MenuPanel>
  );
}

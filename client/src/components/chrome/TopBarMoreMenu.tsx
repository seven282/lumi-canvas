// Component engineering (v1.3.3): more menu split verbatim from
// TopBar.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { APP_VERSION, APP_RELEASE_NOTE } from "../../lib/core";
import { sortedShots } from "../../lib/node-utils";
import { NUMBERING_PRESETS } from "../../lib/shot-numbering";
import { writeNumberingRule } from "../../lib/prefs";
import { setTooltipsEnabled, tooltipsEnabled } from "../../lib/tooltip";
import { useState } from "react";
import { TopBarViewMenu } from "./TopBarViewMenu";
import { TopBarLanguageMenu } from "./TopBarLanguageMenu";
import { Spinner, MenuGroup, MenuItem } from "../ui";
import { ChevronDown, LayoutGrid, ShieldCheck, Eye, History, Sun, Moon, Undo2, Redo2, Trash2, Activity, ScrollText, Keyboard, HelpCircle, Info, MousePointerClick, MessageSquareText } from "lucide-react";

import type { TopBarProps } from "./TopBar";

export function TopBarMoreMenu(props: TopBarProps) {
  const {
    autoBackup, detectDuplicates, duplicateBusy, futureRef, historyBusy, nodes, numberShots,
    offlineQueue, pastRef, perfNow, readOnly, readOnlyManual, redo, runBatchGenerate, setConnectFromId,
    setContextMenu, setDataPanel, setGuideStep, setReadOnly, onStartPresentation, onOpenKanban,
    onOpenCalendar, onOpenGantt, setShowGuide, setShowHelp, setShowHistory, setShowShortcuts, setShowTidyMenu,
    setShowTopMore, setTheme, showHistory, showNotice, showTidyMenu, theme, tidyLayout,
    topMorePresence, undo, usingCache,
  } = props;
  const [showTooltips, setShowTooltips] = useState(() => tooltipsEnabled());
  return (
    <>
            {topMorePresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="更多菜单"
                className={`glass-panel menu-panel scroll-fade-y absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${topMorePresence.leaving ? "menu-out leaving" : "menu-in"}`}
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
                <TopBarViewMenu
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
                <TopBarLanguageMenu />
                <MenuItem type="button" role="menuitemcheckbox" aria-label="显示工具提示" aria-checked={showTooltips}
                  onClick={() => { const next = !showTooltips; setShowTooltips(next); setTooltipsEnabled(next); }}>
                  <MessageSquareText size={17} className="shrink-0 text-[var(--dim)]" />
                  显示工具提示
                  <span className="menu-hint">{showTooltips ? "开" : "关"}</span>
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
                  <span className="menu-hint">Ctrl+Z</span>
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
                  <span className="menu-hint">Ctrl+Shift+Z</span>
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
                  <ScrollText size={17} className="shrink-0 text-[var(--dim)]" />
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
                  aria-label="快捷键面板"
                  onClick={() => { setShowTopMore(false); setShowShortcuts(true); }}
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
    </>
  );
}

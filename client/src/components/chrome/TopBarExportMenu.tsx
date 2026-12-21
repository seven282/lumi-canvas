import { exportPreflight } from "../../lib/video-rhythm";
import { ICON_SIZE } from "../../lib/tokens";
import { ExportMenuItem } from "../panels/ExportMenuItem";
import { Button, RowButton } from "../ui/Button";
import { MenuDivider, MenuPanel } from "../ui/Menu";
import { ChevronDown, Archive, Image as ImageIcon, CirclePlay, FileCode2, FileJson, Upload, MoreHorizontal, Braces, Palette, FileText, Table2, Film, Clapperboard, ShieldCheck, Workflow } from "lucide-react";

import type { TopBarExportMenuProps } from "./TopBarPropsMenus";

export function TopBarExportMenu(props: TopBarExportMenuProps) {
  const {
    activeBoard, codeTarget, exportBusy, exportCanvasPng, exportCsv, exportEditList, exportEdl, exportFcpxml, exportOtio, exportXmeml, exportLottieCard,
    exportMarkdown, exportPresence, exportProjectJson, exportJsonCanvas, exportQcReport, exportSelectedImageHtml,
    exportSelection, exportShotPack, exportStoryboard, exportSubtitles, exportUiCode, exportWorkflow,
    exportZip, importInputRef, nodes, openPngExport, selectedUiFrame, setSelectedId, setShowExportMenu,
    setShowExportMore, showExportMore, showNotice, uiFrameNodes,
  } = props;
  return (
    <>
            {exportPresence.mounted && (
              <MenuPanel
                data-popup
                role="menu"
                aria-label="导出菜单"
                wide scroll leaving={exportPresence.leaving} className="right-0 top-full mt-2 max-h-menu origin-top-right overflow-y-auto scroll-fade-y"
              >
                {/* Slim export menu (Figma/Jimeng spec): one scope line,
                    common exports only; low-frequency formats fold under
                    更多格式. Selection is the code-export scope. */}
                <div className="flex items-center gap-2 px-2.5 pb-0.5 pt-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight" title={`导出「${activeBoard?.name ?? "项目"}」 · ${nodes.length} 张卡`} data-tooltip-text={`导出「${activeBoard?.name ?? "项目"}」 · ${nodes.length} 张卡`}>
                    导出「{activeBoard?.name ?? "项目"}」
                    <span className="ui-hint-inline">{nodes.length} 张卡</span>
                  </p>
                  {exportSelection.length > 0 && (
                    <Button variant="ghost" size="sm" className="shrink-0" aria-label="取消选中，代码改为导出全部画板"
                      onClick={() => setSelectedId(null)}>
                      取消选中
                    </Button>
                  )}
                </div>
                <p
                  className="truncate px-2.5 pb-1.5 text-xs text-dim"
                  role="status"
                  title={exportSelection.length === 0 ? "未选中 · 代码导出全部 UI 画板，其余导出整项目" : exportSelection.length === 1 ? `已选中「${exportSelection[0]?.title || "未命名"}」· 只导这张卡` : `已选中 ${exportSelection.length} 张卡 · 代码只导选中画板`} data-tooltip-text={exportSelection.length === 0 ? "未选中 · 代码导出全部 UI 画板，其余导出整项目" : exportSelection.length === 1 ? `已选中「${exportSelection[0]?.title || "未命名"}」· 只导这张卡` : `已选中 ${exportSelection.length} 张卡 · 代码只导选中画板`}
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
                      className={`mx-2.5 mb-1.5 rounded-xl px-2.5 py-1.5 text-xs leading-relaxed ${preflight.ok ? "bg-surface-2 text-dim" : "bg-warning-soft text-warning"}`}
                    >
                      {preflight.summary}
                    </p>
                  );
                })()}
                <ExportMenuItem
                  icon={<Archive size={ICON_SIZE.md} />}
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
                  icon={<ImageIcon size={ICON_SIZE.md} />}
                  iconBg="var(--cat-violet-soft)"
                  iconColor="var(--cat-violet)"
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
                      icon={<CirclePlay size={ICON_SIZE.md} />}
                      iconBg="var(--cat-rose-soft)"
                      iconColor="var(--cat-rose)"
                      title="选中卡 Lottie JSON"
                      ext=".json"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportLottieCard(codeTarget.node, "json");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={ICON_SIZE.md} />}
                      iconBg="var(--cat-orange-soft)"
                      iconColor="var(--cat-orange)"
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
                      icon={<ImageIcon size={ICON_SIZE.md} />}
                      iconBg="var(--cat-violet-soft)"
                      iconColor="var(--cat-violet)"
                      title="选中卡 PNG"
                      ext=".png"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        openPngExport(codeTarget.node.id, "original");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={ICON_SIZE.md} />}
                      iconBg="var(--cat-orange-soft)"
                      iconColor="var(--cat-orange)"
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
                    icon={<Archive size={ICON_SIZE.md} />}
                    iconBg="var(--cat-teal-soft)"
                    iconColor="var(--cat-teal)"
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
                    icon={<Archive size={ICON_SIZE.md} />}
                    iconBg="var(--cat-teal-soft)"
                    iconColor="var(--cat-teal)"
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
                  icon={<FileJson size={ICON_SIZE.md} />}
                  iconBg="var(--cat-indigo-soft)"
                  iconColor="var(--cat-indigo)"
                  title="项目数据 JSON"
                  ext=".json"
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportProjectJson();
                  }}
                />
                <ExportMenuItem
                  icon={<Upload size={ICON_SIZE.md} />}
                  iconBg="var(--surface-2)"
                  iconColor="var(--dim)"
                  title="导入项目 / .canvas"
                  ariaLabel="导入项目 / .canvas"
                  ext="导入"
                  busy={exportBusy === "import"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    importInputRef.current?.click();
                  }}
                />
                <MenuDivider />
                <RowButton
                  aria-label="更多格式"
                  aria-expanded={showExportMore}
                  onClick={() => setShowExportMore((v) => !v)}
                  size="sm" className="w-full rounded-card px-2.5 py-1.5 focus-visible:bg-surface-2"
                >
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-dim">
                    <MoreHorizontal size={ICON_SIZE.md} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium leading-snug" title="更多格式" data-tooltip-text="更多格式">
                    更多格式
                  </span>
                  <ChevronDown size={ICON_SIZE.sm} className="chevron-rotate shrink-0 text-dim" />
                </RowButton>
                {showExportMore && (
                  <div>
                    {codeTarget.mode !== "selected-image" &&
                      codeTarget.mode !== "blocked" && (
                        <>
                          <ExportMenuItem
                            icon={<FileCode2 size={ICON_SIZE.md} />}
                            iconBg="var(--cat-orange-soft)"
                            iconColor="var(--cat-orange)"
                            title="HTML/CSS 单文件"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".html" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("html");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Braces size={ICON_SIZE.md} />}
                            iconBg="var(--cat-sky-soft)"
                            iconColor="var(--cat-sky)"
                            title="React + Tailwind"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".tsx" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("react");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Palette size={ICON_SIZE.md} />}
                            iconBg="var(--cat-violet-soft)"
                            iconColor="var(--cat-violet)"
                            title="设计令牌 CSS"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".css" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("tokens");
                            }}
                          />
                          <ExportMenuItem
                            icon={<FileJson size={ICON_SIZE.md} />}
                            iconBg="var(--cat-indigo-soft)"
                            iconColor="var(--cat-indigo)"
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
                      icon={<FileText size={ICON_SIZE.md} />}
                      iconBg="var(--cat-sky-soft)"
                      iconColor="var(--cat-sky)"
                      title="Markdown 资产包"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportMarkdown();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Table2 size={ICON_SIZE.md} />}
                      iconBg="var(--cat-green-soft)"
                      iconColor="var(--cat-green)"
                      title="CSV 资产清单"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportCsv();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={ICON_SIZE.md} />}
                      iconBg="var(--cat-green-soft)"
                      iconColor="var(--cat-green)"
                      title="分镜表 CSV"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportStoryboard();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Clapperboard size={ICON_SIZE.md} />}
                      iconBg="var(--accent-soft)"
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
                      icon={<FileText size={ICON_SIZE.md} />}
                      iconBg="var(--cat-sky-soft)"
                      iconColor="var(--cat-sky)"
                      title="字幕 SRT"
                      ext=".srt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportSubtitles();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={ICON_SIZE.md} />}
                      iconBg="var(--accent-soft)"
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
                      icon={<Film size={ICON_SIZE.md} />}
                      iconBg="var(--accent-soft)"
                      iconColor="var(--accent)"
                      title="剪辑 EDL"
                      ext=".edl"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportEdl();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={ICON_SIZE.md} />}
                      iconBg="var(--accent-soft)"
                      iconColor="var(--accent)"
                      title="剪辑 FCPXML"
                      ext=".fcpxml"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportFcpxml();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={ICON_SIZE.md} />}
                      iconBg="var(--accent-soft)"
                      iconColor="var(--accent)"
                      title="剪辑 OTIO"
                      ext=".otio"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportOtio();
                      }}
                    />
                    <ExportMenuItem icon={<Film size={ICON_SIZE.md} />} iconBg="var(--accent-soft)" iconColor="var(--accent)"
                      title="剪辑 FCP7 XML" ext=".xml" disabled={exportBusy != null}
                      onClick={() => { setShowExportMenu(false); void exportXmeml(); }} />
                    <ExportMenuItem
                      icon={<ShieldCheck size={ICON_SIZE.md} />}
                      iconBg="var(--cat-teal-soft)"
                      iconColor="var(--cat-teal)"
                      title="镜头质检报告"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportQcReport();
                      }}
                    />
                    <ExportMenuItem icon={<FileJson size={ICON_SIZE.md} />} iconBg="var(--cat-indigo-soft)" iconColor="var(--cat-indigo)"
                      title="JSON Canvas" ext=".canvas" disabled={exportBusy != null}
                      onClick={() => { setShowExportMenu(false); void exportJsonCanvas(); }} />
                    <ExportMenuItem
                      icon={<Workflow size={ICON_SIZE.md} />}
                      iconBg="var(--cat-teal-soft)"
                      iconColor="var(--cat-teal)"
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
              </MenuPanel>
            )}
    </>
  );
}

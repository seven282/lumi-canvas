// Component engineering: extracted from App.tsx — see docs/COMPONENTS.md.
import type { MenuKey } from "../../hooks/useCanvasUiState"; import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { GENERATABLE_KINDS, type SetBoolState, type Setter, type VoidFn } from "../../lib/app-shared"; import { clamp } from "../../lib/primitives"; import { hasCardImage } from "../../lib/card-layers";
import type { AlignMode } from "../../lib/layout-smart";
import type { FlipAxis } from "../../lib/card-flip";
import { isLayerLocked } from "../../lib/node-utils";
import { KIND_META } from "../../lib/kind-meta";
import { selectionStats } from "../../lib/selection-stats";
import type { BatchDialogMode, CanvasNode, Viewport } from "../../lib/types";
import { groupIdOf } from "../../lib/canvas-groups"; import type { CardStatusKey } from "../../lib/card-status";
import { CANVAS_Z, ICON_SIZE } from "../../lib/tokens";
import { MultiSelectBatchGroups } from "./MultiSelectBatchGroups";
import { DarkBarButton } from "../ui/Button";
import { MenuGroup, MenuItem, MenuPanel } from "../ui/Menu";
import { ScrollRow } from "../ui/ScrollRow";
import { Layers2, Sparkles, Download, Play, Group, Ungroup, FolderHeart, Palette, Scaling, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, Crosshair, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, FlipHorizontal2, FlipVertical2, Columns3, Rows3, Lock, LockOpen, Trash2, MoreHorizontal, Copy, Star, Pin, ArrowUpToLine, ArrowDownToLine, SquarePen, Bookmark, Stamp, LayoutTemplate, Minimize2, Wand2, X } from "lucide-react";
import { memo, type CSSProperties, type ReactNode, type RefObject } from "react";
export const MultiSelectBar = memo(function MultiSelectBar(props: {
  alignSelection: (mode: AlignMode) => void;
  flipSelection: (axis: FlipAxis) => void;
  batchBarRef: RefObject<HTMLDivElement | null>;
  canvasSize: { w: number; h: number; };
  closeMenus: (except?: MenuKey | undefined) => void;
  createFrameAround: (targets: CanvasNode[]) => void;
  deleteSelection: VoidFn;
  duplicateSelection: VoidFn;
  groupSelection: (targets: CanvasNode[]) => void;
  ungroupSelection: (targets: CanvasNode[]) => void;
  exportAnimatedZip: (targets: CanvasNode[]) => Promise<void>;
  exportTransparentZip: (targets: CanvasNode[]) => Promise<void>;
  readOnly: boolean;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  runBatchVariants: (targets: CanvasNode[]) => Promise<void>;
  runBatchOutpaint: (targets: CanvasNode[], presetKey: string) => Promise<void>;
  runBatchStyleUnify: (targets: CanvasNode[], presetKey: string) => Promise<void>;
  selectedIds: number[];
  selectedNodes: CanvasNode[];
  setBatchDialog: Setter<BatchDialogMode | null>;
  setSelectedId: (id: number | null) => void;
  setShowBatchAlign: SetBoolState;
  setShowBatchMore: SetBoolState;
  showBatchAlign: boolean;
  showBatchMore: boolean;
  toggleFavorite: (targets: CanvasNode[]) => void;
  toggleLayerLocks: (targets: CanvasNode[]) => void;
  togglePin: (targets: CanvasNode[]) => void;
  stackSelection: (targets: CanvasNode[], mode: "front" | "back") => void;
  setCardStatus: (targets: CanvasNode[], status: CardStatusKey | "") => void;
  setGenSize: (targets: CanvasNode[], key: string) => void;
  setCardDue: (targets: CanvasNode[], due: string) => void;
  onBatchImageTool: (kind: "watermark" | "compress", targets: CanvasNode[]) => void;
  viewport: Viewport;
}) {
  const {
    alignSelection, flipSelection, batchBarRef, canvasSize, closeMenus, createFrameAround, deleteSelection,
    duplicateSelection, exportAnimatedZip, exportTransparentZip, groupSelection, readOnly, runBatchGenerate, runBatchVariants, runBatchOutpaint, runBatchStyleUnify, selectedIds,
    selectedNodes, setBatchDialog, setSelectedId, setShowBatchAlign, setShowBatchMore, showBatchAlign,
    showBatchMore, toggleFavorite, toggleLayerLocks, togglePin, stackSelection, setCardStatus, setGenSize, setCardDue, onBatchImageTool, ungroupSelection, viewport,
  } = props;
  return (
    <>
            {/* Multi-selection top bar: same dark capsule as the
                single-card bar, floating above the selection's
                bounding box and following it (edge avoidance like
                the single bar). 批量出图 / 批量导出 / 分组 / 对齐 /
                删除直达，复制、收藏、置顶收进「更多」。 */}
            {!readOnly && selectedIds.length > 1 && selectedNodes.length > 1 &&
              (() => {
                const minX = Math.min(...selectedNodes.map((n) => n.x));
                const minY = Math.min(...selectedNodes.map((n) => n.y));
                const maxX = Math.max(...selectedNodes.map((n) => n.x + n.w),);
                const maxY = Math.max(...selectedNodes.map((n) => n.y + n.h),);
                const k = viewport.k;
                const counter = clamp(1 / k, 0.4, 3.5);
                const cx = (minX + maxX) / 2;
                const screenCx = cx * k + viewport.x;
                const half = Math.min(190, Math.max(0, (canvasSize.w - 80) / 2));
                const shift =
                  clamp(screenCx, half + 72, Math.max(half + 72, canvasSize.w - half - 8),) - screenCx;
                const flipped =
                  minY * k + viewport.y < 72 &&
                  maxY * k + viewport.y < canvasSize.h - 64;
                const menuStyle = {
                  width: 224,
                  // Tall menus (align has 10 items) must stay on a phone screen: cap height and scroll inside.
                  overflowY: "auto",
                  transformOrigin: flipped ? "100% 100%" : "100% 0",
                } as CSSProperties;
                return (
                  <div
                    className="absolute"
                    style={{
                      zIndex: CANVAS_Z.multiBar,
                      left: cx,
                      top: flipped ? maxY : minY,
                      transform: `translateX(calc(-50% + ${shift / k}px)) translateY(${
                        flipped
                          ? `${10 / clamp(k, 0.35, 2.5)}px`
                          : `calc(-100% - ${12 / clamp(k, 0.35, 2.5)}px)`
                      }) scale(${counter})`,
                      transformOrigin: flipped ? "50% 0" : "50% 100%",
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                  >
                    <div
                      ref={batchBarRef}
                      data-popup
                      role="toolbar"
                      aria-label="批量操作"
                      className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-card p-1"
                      style={{ maxWidth: (canvasSize.w - 80) / (k * counter) }}
                    >
                      <ScrollRow label="批量操作" tone="dark" size="sm" className="min-w-0 flex-1" contentClassName="items-center gap-0.5">
                        {(() => {
                          const stats = selectionStats(selectedNodes);
                          const kinds = stats.byKind .slice(0, 3)
                            .map(({ kind, count }) => `${KIND_META[kind as keyof typeof KIND_META]?.label ?? kind} ${count}`)
                            .join(" · ");
                          return (
                            <span
                              className="shrink-0 px-2 text-xs font-medium text-on-solid-dim"
                              aria-label={`已选 ${stats.total} 张：${kinds}${stats.withImage ? `，有图 ${stats.withImage} 张` : ""}，范围 ${stats.width} 乘 ${stats.height}`}
                              data-tooltip-text={`框选统计：${kinds} · 有图 ${stats.withImage} · 收藏 ${stats.favorites} · 范围 ${stats.width}×${stats.height}`}
                            >
                              已选 {stats.total} 张{kinds ? ` · ${kinds}` : ""}
                            </span>
                          );
                        })()}
                        {selectedNodes.some((n) => GENERATABLE_KINDS.includes(n.kind),) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量出图所选卡片"
                            data-tooltip-text="批量出图"
                            iconOnly
                            onClick={() =>
                              void runBatchGenerate(selectedNodes)
                            }
                          >
                            <Sparkles size={ICON_SIZE.md} className="text-cat-orange" />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出透明 PNG 打包 ZIP"
                            data-tooltip-text="批量抠图"
                            iconOnly
                            onClick={() =>
                              void exportTransparentZip(selectedNodes)
                            }
                          >
                            <Download size={ICON_SIZE.md} />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出动态表情包 GIF 打包 ZIP"
                            data-tooltip-text="批量表情包"
                            iconOnly
                            onClick={() =>
                              void exportAnimatedZip(selectedNodes)
                            }
                          >
                            <Play size={ICON_SIZE.md} className="text-cat-orange" />
                          </DarkBarButton>
                        )}
                        <DarkBarButton
                          type="button"
                          aria-label="把所选卡片框成一组"
                          data-tooltip-text="框成一组"
                          iconOnly
                          onClick={() => createFrameAround(selectedNodes)}
                        >
                          <Group size={ICON_SIZE.md} />
                        </DarkBarButton>
                      </ScrollRow>
                      <span
                        aria-hidden="true"
                        className="dark-bar-divider"
                      />
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="对齐所选卡片"
                          aria-haspopup="menu"
                          aria-expanded={showBatchAlign}
                          data-tooltip-text="对齐 / 等距分布"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchAlign((v) => !v);
                            setShowBatchMore(false);
                          }}
                        >
<AlignStartVertical size={ICON_SIZE.md} />
                        </DarkBarButton>
                        {showBatchAlign && (
                          <MenuPanel role="menu" aria-label="对齐菜单" tone="dark" layer="rail" scroll
                            flipUp={flipped} style={menuStyle}
                            className={`max-h-select-menu right-0 whitespace-normal ${flipped ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
                            <MenuGroup>对齐</MenuGroup>
                            {([
                              ["left", "左对齐", <AlignStartVertical key="l" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["center-x", "水平居中", <AlignCenterVertical key="cx" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["right", "右对齐", <AlignEndVertical key="r" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["top", "顶对齐", <AlignStartHorizontal key="t" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["middle-y", "垂直居中", <AlignCenterHorizontal key="my" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["bottom", "底对齐", <AlignEndHorizontal key="b" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["center-both", "双轴居中", <Crosshair key="cb" size={ICON_SIZE.sm} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                            <MenuGroup>翻转</MenuGroup>
                            <MenuItem type="button" role="menuitem" aria-label="水平翻转所选卡片" onClick={() => { setShowBatchAlign(false); flipSelection("h"); }}>
                              <FlipHorizontal2 size={ICON_SIZE.sm} className="shrink-0" /> 水平翻转
                              <span className="menu-hint">Shift+H</span>
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="垂直翻转所选卡片" onClick={() => { setShowBatchAlign(false); flipSelection("v"); }}>
                              <FlipVertical2 size={ICON_SIZE.sm} className="shrink-0" /> 垂直翻转
                              <span className="menu-hint">Shift+V</span>
                            </MenuItem>
                            <MenuGroup>分布与等距排列</MenuGroup>
                            {([
                              ["distribute-x", "横向等距分布", <AlignHorizontalDistributeCenter key="dx" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["distribute-y", "纵向等距分布", <AlignVerticalDistributeCenter key="dy" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["smart", "智能分布（认行列）", <Sparkles key="sm" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["row-gap", "横排等距排列", <Columns3 key="rg" size={ICON_SIZE.sm} className="shrink-0" />],
                              ["column-gap", "竖排等距排列", <Rows3 key="cg" size={ICON_SIZE.sm} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                          </MenuPanel>
                        )}
                      </div>
                      {(() => {
                        const allLocked = selectedNodes.every((n) => isLayerLocked(n),);
                        return (
                          <DarkBarButton
                            type="button"
                            aria-label={
                              allLocked
                                ? "解锁所选卡片"
                                : "锁定所选卡片，防误拖"
                            }
                            aria-pressed={allLocked}
                            data-tooltip-text={
                              allLocked
                                ? "所选卡片已锁定，点全部解锁"
                                : "锁定所选卡片（防误拖/缩放）"
                            }
                            iconOnly className="shrink-0"
                            onClick={() => toggleLayerLocks(selectedNodes)}
                          >
                            {allLocked ? (<Lock size={ICON_SIZE.md} />) : (<LockOpen size={ICON_SIZE.md} />)}
                          </DarkBarButton>
                        );
                      })()}
                      <DarkBarButton
                        type="button"
                        aria-label="删除所选卡片"
                        data-tooltip-text="删除"
                        iconOnly className="shrink-0 text-bar-danger"
                        onClick={() => deleteSelection()}
                      >
                        <Trash2 size={ICON_SIZE.md} />
                      </DarkBarButton>
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="更多批量操作"
                          aria-haspopup="menu"
                          aria-expanded={showBatchMore}
                          data-tooltip-text="更多"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchMore((v) => !v);
                            setShowBatchAlign(false);
                          }}
                        >
<MoreHorizontal size={ICON_SIZE.md} />
                        </DarkBarButton>
                        {showBatchMore && (
                          <MenuPanel role="menu" aria-label="更多批量操作菜单" tone="dark" layer="rail" scroll
                            flipUp={flipped} style={menuStyle}
                            className={`max-h-select-menu right-0 whitespace-normal ${flipped ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
                            <MenuItem type="button" role="menuitem" aria-label="复制所选卡片"  onClick={() => { setShowBatchMore(false); duplicateSelection(); }}>
                              <Copy size={ICON_SIZE.sm} className="shrink-0" /> 复制
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="收藏所选卡片"  onClick={() => { setShowBatchMore(false); toggleFavorite(selectedNodes); }}>
                              <Star size={ICON_SIZE.sm} className="shrink-0" /> 收藏
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="置顶所选卡片"  onClick={() => { setShowBatchMore(false); togglePin(selectedNodes); }}>
                              <Pin size={ICON_SIZE.sm} className="shrink-0" /> 置顶标记
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片移到最上面"  onClick={() => { setShowBatchMore(false); stackSelection(selectedNodes, "front"); }}>
                              <ArrowUpToLine size={ICON_SIZE.sm} className="shrink-0" /> 移到最上（批量）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片移到最下面"  onClick={() => { setShowBatchMore(false); stackSelection(selectedNodes, "back"); }}>
                              <ArrowDownToLine size={ICON_SIZE.sm} className="shrink-0" /> 移到最下（批量）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量重命名所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("rename"); }}>
                              <SquarePen size={ICON_SIZE.sm} className="shrink-0" /> 批量重命名
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="智能命名所选卡片：按卡片内容给通用名改名"  onClick={() => { setShowBatchMore(false); setBatchDialog("smart-name"); }}>
                              <Wand2 size={ICON_SIZE.sm} className="shrink-0" /> 智能命名
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量打标签所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("tags"); }}>
                              <Bookmark size={ICON_SIZE.sm} className="shrink-0" /> 批量打标签
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片编成一组，整组选中一起拖动"  onClick={() => { setShowBatchMore(false); groupSelection(selectedNodes); }}>
                              <Group size={ICON_SIZE.sm} className="shrink-0" /> 编组（整组拖动）
                            </MenuItem>
                            {selectedNodes.some((n) => groupIdOf(n)) && (
                              <MenuItem type="button" role="menuitem" aria-label="解散所选卡片所在的编组"  onClick={() => { setShowBatchMore(false); ungroupSelection(selectedNodes); }}>
                                <Ungroup size={ICON_SIZE.sm} className="shrink-0" /> 解组
                              </MenuItem>
                            )}
                            {selectedNodes.some((n) => hasCardImage(n)) && (
                              <>
                                <MenuItem type="button" role="menuitem" aria-label="批量打水印：给所选有图卡加同一个水印导出 ZIP"  onClick={() => { setShowBatchMore(false); onBatchImageTool("watermark", selectedNodes); }}>
                                  <Stamp size={ICON_SIZE.sm} className="shrink-0" /> 批量打水印
                                </MenuItem>
                                <MenuItem type="button" role="menuitem" aria-label="批量压缩：给所选有图卡按同一套参数压缩导出 ZIP"  onClick={() => { setShowBatchMore(false); onBatchImageTool("compress", selectedNodes); }}>
                                  <Minimize2 size={ICON_SIZE.sm} className="shrink-0" /> 批量压缩
                                </MenuItem>
                              </>
                            )}
                            <MenuItem type="button" role="menuitem" aria-label="批量变体：每张所选卡生成两版不同构图光线"  onClick={() => { setShowBatchMore(false); void runBatchVariants(selectedNodes); }}>
                              <Layers2 size={ICON_SIZE.sm} className="shrink-0" /> 批量变体（每张 2 版）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="给所选卡片打颜色标记"  onClick={() => { setShowBatchMore(false); setBatchDialog("color"); }}>
                              <Palette size={ICON_SIZE.sm} className="shrink-0" /> 颜色标记
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量调整所选卡片尺寸"  onClick={() => { setShowBatchMore(false); setBatchDialog("resize"); }}>
                              <Scaling size={ICON_SIZE.sm} className="shrink-0" /> 尺寸批量调整
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量套版尺寸延展：所选卡一次延展到小红书抖音等平台尺寸"  onClick={() => { setShowBatchMore(false); setBatchDialog("extend"); }}><LayoutTemplate size={ICON_SIZE.sm} className="shrink-0" /> 批量套版 / 尺寸延展</MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片加入收藏夹"  onClick={() => { setShowBatchMore(false); setBatchDialog("collection"); }}>
                              <FolderHeart size={ICON_SIZE.sm} className="shrink-0" /> 加入收藏夹
                            </MenuItem>
                            <MultiSelectBatchGroups selectedNodes={selectedNodes} onCloseMenu={() => setShowBatchMore(false)} setCardStatus={setCardStatus} runBatchOutpaint={runBatchOutpaint} runBatchStyleUnify={runBatchStyleUnify} setGenSize={setGenSize} setCardDue={setCardDue} />
                          </MenuPanel>
                        )}
                      </div>
                      <DarkBarButton
                        type="button"
                        aria-label="取消多选"
                        data-tooltip-text="取消多选"
                        iconOnly className="shrink-0"
                        onClick={() => setSelectedId(null)}
                      >
                        <X size={ICON_SIZE.sm} />
                      </DarkBarButton>
                    </div>
                  </div>
                );
              })()}
    </>
  );
}, makeChromePropsEqual({ viewportBucket: { k: 0.05, xy: 24 } }));

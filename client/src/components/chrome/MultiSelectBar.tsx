// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { GENERATABLE_KINDS } from "../../lib/app-shared";
import { clamp, hasCardImage, type AlignMode } from "../../lib/core";
import { isLayerLocked } from "../../lib/node-utils";
import { KIND_META } from "../../lib/kind-meta";
import { selectionStats } from "../../lib/selection-stats";
import { type BatchDialogMode, type CanvasNode, type Viewport } from "../../lib/types";
import { groupIdOf } from "../../lib/canvas-groups";
import { CARD_STATUSES, type CardStatusKey } from "../../lib/card-status";
import { GEN_SIZE_PRESETS } from "../../lib/gen-size";
import { OUTPAINT_PRESETS } from "../../lib/outpaint";
import { DarkBarButton, MenuGroup, MenuItem } from "../ui";
import { Expand, Layers2, Sparkles, Download, Play, Group, Ungroup, FolderHeart, Palette, Scaling, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Columns3, Rows3, Lock, LockOpen, Trash2, MoreHorizontal, Copy, Star, Pin, ArrowUpToLine, ArrowDownToLine, SquarePen, Bookmark, Stamp, X } from "lucide-react";
import { type CSSProperties, type ReactNode, type RefObject, type Dispatch, type SetStateAction } from "react";

export function MultiSelectBar(props: {
  alignSelection: (mode: AlignMode) => void;
  batchBarRef: RefObject<HTMLDivElement | null>;
  canvasSize: { w: number; h: number; };
  closeMenus: (except?: string | undefined) => void;
  createFrameAround: (targets: CanvasNode[]) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  groupSelection: (targets: CanvasNode[]) => void;
  ungroupSelection: (targets: CanvasNode[]) => void;
  exportAnimatedZip: (targets: CanvasNode[]) => Promise<void>;
  exportTransparentZip: (targets: CanvasNode[]) => Promise<void>;
  readOnly: boolean;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  runBatchVariants: (targets: CanvasNode[]) => Promise<void>;
  runBatchOutpaint: (targets: CanvasNode[], presetKey: string) => Promise<void>;
  selectedIds: number[];
  selectedNodes: CanvasNode[];
  setBatchDialog: Dispatch<SetStateAction<BatchDialogMode | null>>;
  setSelectedId: (id: number | null) => void;
  setShowBatchAlign: Dispatch<SetStateAction<boolean>>;
  setShowBatchMore: Dispatch<SetStateAction<boolean>>;
  showBatchAlign: boolean;
  showBatchMore: boolean;
  toggleFavorite: (targets: CanvasNode[]) => void;
  toggleLayerLocks: (targets: CanvasNode[]) => void;
  togglePin: (targets: CanvasNode[]) => void;
  stackSelection: (targets: CanvasNode[], mode: "front" | "back") => void;
  setCardStatus: (targets: CanvasNode[], status: CardStatusKey | "") => void;
  setGenSize: (targets: CanvasNode[], key: string) => void;
  onBatchWatermark: (targets: CanvasNode[]) => void;
  viewport: Viewport;
}) {
  const {
    alignSelection, batchBarRef, canvasSize, closeMenus, createFrameAround, deleteSelection,
    duplicateSelection, exportAnimatedZip, exportTransparentZip, groupSelection, readOnly, runBatchGenerate, runBatchVariants, runBatchOutpaint, selectedIds,
    selectedNodes, setBatchDialog, setSelectedId, setShowBatchAlign, setShowBatchMore, showBatchAlign,
    showBatchMore, toggleFavorite, toggleLayerLocks, togglePin, stackSelection, setCardStatus, setGenSize, onBatchWatermark, ungroupSelection, viewport,
  } = props;
  return (
    <>
            {/* Multi-selection top bar: same dark capsule as the
                single-card bar, floating above the selection's
                bounding box and following it (edge avoidance like
                the single bar). 批量出图 / 批量导出 / 分组 / 对齐 /
                删除直达，复制、收藏、置顶收进「更多」。 */}
            {!readOnly &&
              selectedIds.length > 1 &&
              selectedNodes.length > 1 &&
              (() => {
                const minX = Math.min(...selectedNodes.map((n) => n.x));
                const minY = Math.min(...selectedNodes.map((n) => n.y));
                const maxX = Math.max(
                  ...selectedNodes.map((n) => n.x + n.w),
                );
                const maxY = Math.max(
                  ...selectedNodes.map((n) => n.y + n.h),
                );
                const k = viewport.k;
                const counter = clamp(1 / k, 0.4, 3.5);
                const cx = (minX + maxX) / 2;
                const screenCx = cx * k + viewport.x;
                const half = Math.min(190, Math.max(0, (canvasSize.w - 80) / 2));
                const shift =
                  clamp(
                    screenCx,
                    half + 72,
                    Math.max(half + 72, canvasSize.w - half - 8),
                  ) - screenCx;
                const flipped =
                  minY * k + viewport.y < 72 &&
                  maxY * k + viewport.y < canvasSize.h - 64;
                const menuCls = `dark-menu menu-panel absolute right-0 z-30 whitespace-normal ${
                  flipped
                    ? "menu-up-in bottom-full mb-1.5"
                    : "menu-in top-full mt-1.5"
                }`;
                const menuStyle = {
                  width: 224,
                  // Tall menus (align has 10 items) must stay on a
                  // phone screen: cap height and scroll inside.
                  maxHeight: "min(70vh, 520px)",
                  overflowY: "auto",
                  transformOrigin: flipped ? "100% 100%" : "100% 0",
                } as CSSProperties;
                return (
                  <div
                    className="absolute"
                    style={{
                      zIndex: 250000,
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
                      className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-2xl p-1"
                      style={{ maxWidth: (canvasSize.w - 80) / (k * counter) }}
                    >
                      <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
                        {(() => {
                          const stats = selectionStats(selectedNodes);
                          const kinds = stats.byKind
                            .slice(0, 3)
                            .map(({ kind, count }) => `${KIND_META[kind as keyof typeof KIND_META]?.label ?? kind} ${count}`)
                            .join(" · ");
                          return (
                            <span
                              className="shrink-0 px-2 text-xs font-medium text-white/60"
                              aria-label={`已选 ${stats.total} 张：${kinds}${stats.withImage ? `，有图 ${stats.withImage} 张` : ""}，范围 ${stats.width} 乘 ${stats.height}`}
                              title={`框选统计：${kinds} · 有图 ${stats.withImage} · 收藏 ${stats.favorites} · 范围 ${stats.width}×${stats.height}`}
                            >
                              已选 {stats.total} 张{kinds ? ` · ${kinds}` : ""}
                            </span>
                          );
                        })()}
                        {selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量出图所选卡片"
                            title="批量出图"
                            iconOnly
                            onClick={() =>
                              void runBatchGenerate(selectedNodes)
                            }
                          >
                            <Sparkles size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出透明 PNG 打包 ZIP"
                            title="批量导出透明 PNG（ZIP）"
                            iconOnly
                            onClick={() =>
                              void exportTransparentZip(selectedNodes)
                            }
                          >
                            <Download size={16} />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出动态表情包 GIF 打包 ZIP"
                            title="批量动态表情包（每张按自己的动画导出 GIF，没设的按弹跳）"
                            iconOnly
                            onClick={() =>
                              void exportAnimatedZip(selectedNodes)
                            }
                          >
                            <Play size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        <DarkBarButton
                          type="button"
                          aria-label="把所选卡片框成一组"
                          title="框成一组"
                          iconOnly
                          onClick={() => createFrameAround(selectedNodes)}
                        >
                          <Group size={16} />
                        </DarkBarButton>
                      </div>
                      <span
                        aria-hidden="true"
                        className="dark-bar-divider"
                      />
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="对齐所选卡片"
                          aria-expanded={showBatchAlign}
                          title="对齐 / 等距分布"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchAlign((v) => !v);
                            setShowBatchMore(false);
                          }}
                        >
<AlignStartVertical size={16} />
                        </DarkBarButton>
                        {showBatchAlign && (
                          <div
                            role="menu"
                            aria-label="对齐菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuGroup>对齐</MenuGroup>
                            {([
                              ["left", "左对齐", <AlignStartVertical key="l" size={15} className="shrink-0" />],
                              ["center-x", "水平居中", <AlignCenterVertical key="cx" size={15} className="shrink-0" />],
                              ["right", "右对齐", <AlignEndVertical key="r" size={15} className="shrink-0" />],
                              ["top", "顶对齐", <AlignStartHorizontal key="t" size={15} className="shrink-0" />],
                              ["middle-y", "垂直居中", <AlignCenterHorizontal key="my" size={15} className="shrink-0" />],
                              ["bottom", "底对齐", <AlignEndHorizontal key="b" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                            <MenuGroup>分布与等距排列</MenuGroup>
                            {([
                              ["distribute-x", "横向等距分布", <AlignHorizontalDistributeCenter key="dx" size={15} className="shrink-0" />],
                              ["distribute-y", "纵向等距分布", <AlignVerticalDistributeCenter key="dy" size={15} className="shrink-0" />],
                              ["smart", "智能分布（认行列）", <Sparkles key="sm" size={15} className="shrink-0" />],
                              ["row-gap", "横排等距排列", <Columns3 key="rg" size={15} className="shrink-0" />],
                              ["column-gap", "竖排等距排列", <Rows3 key="cg" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                          </div>
                        )}
                      </div>
                      {(() => {
                        const allLocked = selectedNodes.every((n) =>
                          isLayerLocked(n),
                        );
                        return (
                          <DarkBarButton
                            type="button"
                            aria-label={
                              allLocked
                                ? "解锁所选卡片"
                                : "锁定所选卡片，防误拖"
                            }
                            aria-pressed={allLocked}
                            title={
                              allLocked
                                ? "所选卡片已锁定，点全部解锁"
                                : "锁定所选卡片（防误拖/缩放）"
                            }
                            iconOnly className="shrink-0"
                            onClick={() => toggleLayerLocks(selectedNodes)}
                          >
                            {allLocked ? (
                              <Lock size={16} />
                            ) : (
                              <LockOpen size={16} />
                            )}
                          </DarkBarButton>
                        );
                      })()}
                      <DarkBarButton
                        type="button"
                        aria-label="删除所选卡片"
                        title="删除（进回收站，可撤销）"
                        iconOnly className="shrink-0 text-[#ff8a7a]"
                        onClick={() => deleteSelection()}
                      >
                        <Trash2 size={16} />
                      </DarkBarButton>
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="更多批量操作"
                          aria-expanded={showBatchMore}
                          title="更多：复制、收藏、置顶"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchMore((v) => !v);
                            setShowBatchAlign(false);
                          }}
                        >
<MoreHorizontal size={16} />
                        </DarkBarButton>
                        {showBatchMore && (
                          <div
                            role="menu"
                            aria-label="更多批量操作菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuItem type="button" role="menuitem" aria-label="复制所选卡片"  onClick={() => { setShowBatchMore(false); duplicateSelection(); }}>
                              <Copy size={15} className="shrink-0" /> 复制
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="收藏所选卡片"  onClick={() => { setShowBatchMore(false); toggleFavorite(selectedNodes); }}>
                              <Star size={15} className="shrink-0" /> 收藏
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="置顶所选卡片"  onClick={() => { setShowBatchMore(false); togglePin(selectedNodes); }}>
                              <Pin size={15} className="shrink-0" /> 置顶标记
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片移到最上面"  onClick={() => { setShowBatchMore(false); stackSelection(selectedNodes, "front"); }}>
                              <ArrowUpToLine size={15} className="shrink-0" /> 移到最上（批量）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片移到最下面"  onClick={() => { setShowBatchMore(false); stackSelection(selectedNodes, "back"); }}>
                              <ArrowDownToLine size={15} className="shrink-0" /> 移到最下（批量）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量重命名所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("rename"); }}>
                              <SquarePen size={15} className="shrink-0" /> 批量重命名
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量打标签所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("tags"); }}>
                              <Bookmark size={15} className="shrink-0" /> 批量打标签
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片编成一组，整组选中一起拖动"  onClick={() => { setShowBatchMore(false); groupSelection(selectedNodes); }}>
                              <Group size={15} className="shrink-0" /> 编组（整组拖动）
                            </MenuItem>
                            {selectedNodes.some((n) => groupIdOf(n)) && (
                              <MenuItem type="button" role="menuitem" aria-label="解散所选卡片所在的编组"  onClick={() => { setShowBatchMore(false); ungroupSelection(selectedNodes); }}>
                                <Ungroup size={15} className="shrink-0" /> 解组
                              </MenuItem>
                            )}
                            {selectedNodes.some((n) => hasCardImage(n)) && (
                              <MenuItem type="button" role="menuitem" aria-label="批量打水印：给所选有图卡加同一个水印导出 ZIP"  onClick={() => { setShowBatchMore(false); onBatchWatermark(selectedNodes); }}>
                                <Stamp size={15} className="shrink-0" /> 批量打水印
                              </MenuItem>
                            )}
                            <MenuItem type="button" role="menuitem" aria-label="批量变体：每张所选卡生成两版不同构图光线"  onClick={() => { setShowBatchMore(false); void runBatchVariants(selectedNodes); }}>
                              <Layers2 size={15} className="shrink-0" /> 批量变体（每张 2 版）
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="给所选卡片打颜色标记"  onClick={() => { setShowBatchMore(false); setBatchDialog("color"); }}>
                              <Palette size={15} className="shrink-0" /> 颜色标记
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量调整所选卡片尺寸"  onClick={() => { setShowBatchMore(false); setBatchDialog("resize"); }}>
                              <Scaling size={15} className="shrink-0" /> 尺寸批量调整
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="把所选卡片加入收藏夹"  onClick={() => { setShowBatchMore(false); setBatchDialog("collection"); }}>
                              <FolderHeart size={15} className="shrink-0" /> 加入收藏夹
                            </MenuItem>
                            <MenuGroup>状态标记</MenuGroup>
                            {CARD_STATUSES.map((status) => (
                              <MenuItem key={status.key} type="button" role="menuitem" aria-label={`把所选卡片标记为${status.label}`} onClick={() => { setShowBatchMore(false); setCardStatus(selectedNodes, status.key); }}>
                                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: status.color }} /> {status.label}
                              </MenuItem>
                            ))}
                            <MenuItem type="button" role="menuitem" aria-label="清除所选卡片的状态标记" onClick={() => { setShowBatchMore(false); setCardStatus(selectedNodes, ""); }}>
                              <X size={15} className="shrink-0" /> 清除状态
                            </MenuItem>
                            <MenuGroup>批量扩图预设</MenuGroup>
                            {OUTPAINT_PRESETS.map((preset) => (
                              <MenuItem key={preset.key} type="button" role="menuitem" aria-label={`把所选有图卡片${preset.label}：${preset.hint}`} onClick={() => { setShowBatchMore(false); void runBatchOutpaint(selectedNodes, preset.key); }}>
                                <Expand size={15} className="shrink-0" /> {preset.label}
                                <span className="menu-hint">{preset.hint}</span>
                              </MenuItem>
                            ))}
                            <MenuGroup>生成尺寸（批量）</MenuGroup>
                            {GEN_SIZE_PRESETS.map((preset) => (
                              <MenuItem key={preset.key} type="button" role="menuitem" aria-label={`把所选卡片生成尺寸设为${preset.label}`} onClick={() => { setShowBatchMore(false); setGenSize(selectedNodes, preset.key); }}>
                                <Scaling size={15} className="shrink-0" /> {preset.label}
                              </MenuItem>
                            ))}
                          </div>
                        )}
                      </div>
                      <DarkBarButton
                        type="button"
                        aria-label="取消多选"
                        title="取消多选"
                        iconOnly className="shrink-0"
                        onClick={() => setSelectedId(null)}
                      >
                        <X size={15} />
                      </DarkBarButton>
                    </div>
                  </div>
                );
              })()}
    </>
  );
}

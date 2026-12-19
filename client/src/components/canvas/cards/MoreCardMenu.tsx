// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { ANIMATABLE_KINDS } from "../../../lib/anim-export";
import { animLabel, animSettingsOf } from "../../../lib/animation";
import { hasCardImage } from "../../../lib/core";
import { isPinned } from "../../../lib/node-utils";
import { MenuItem, MenuDivider, MenuGroup } from "../../ui";
import { Expand, Play, WandSparkles, Copy, Link2, Star, CopyCheck, Image as ImageIcon, FileText, ScissorsLineDashed, Upload, Trash2, BookmarkPlus, ChevronsUp, ArrowUp, ArrowDown, ChevronsDown, Pin } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type NodeCardProps } from "../NodeCard";
import { type CanvasNode } from "../../../lib/types";

export function MoreCardMenu(input: {
  barFlipped: boolean;
  confirmDelete: boolean;
  confirmDeleteGroup: boolean;
  copyInBar: boolean;
  favorite: boolean;
  hasImage: boolean;
  isAdapterKind: boolean;
  isAudio: boolean;
  isFrame: boolean;
  isLottie: boolean;
  lockedCard: boolean;
  moreOpen: boolean;
  node: CanvasNode;
  props: NodeCardProps;
  setConfirmDelete: Dispatch<SetStateAction<boolean>>;
  setConfirmDeleteGroup: Dispatch<SetStateAction<boolean>>;
  setMoreOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const {
    barFlipped, confirmDelete, confirmDeleteGroup, copyInBar, favorite, hasImage,
    isAdapterKind, isAudio, isFrame, isLottie, lockedCard, moreOpen,
    node, props, setConfirmDelete, setConfirmDeleteGroup, setMoreOpen,
  } = input;
  return (
    <>
              {moreOpen && (
                <div
                  role="menu"
                  aria-label="卡片更多操作"
                  className={`dark-menu menu-panel absolute right-0 z-30 whitespace-normal ${
                    barFlipped
                      ? "menu-up-in bottom-full mb-1.5"
                      : "menu-in top-full mt-1.5"
                  }`}
                  style={{
                    width: 224,
                    transformOrigin: barFlipped ? "100% 100%" : "100% 0",
                  }}
                >
                  {hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="放大预览图片"  onClick={() => { setMoreOpen(false); props.onPreview(); }}>
                      <Expand size={15} className="shrink-0" /> 放大预览

                    </MenuItem>
                  )}
                  {hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="图片精修：提示词反推、宫格切分、三视图预设、拆图层"  onClick={() => { setMoreOpen(false); props.onRefineImage(); }}>
                      <WandSparkles size={15} className="shrink-0" /> 图片精修
                      <span className="menu-hint">反推 / 切分 / 拆层</span>
                    </MenuItem>
                  )}
                  {ANIMATABLE_KINDS.includes(node.kind) && hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="图片动画：预设、预览、导出 GIF 动图"  onClick={() => { setMoreOpen(false); props.onOpenAnim(); }}>
                      <Play size={15} className="shrink-0" /> 图片动画
                      <span className="menu-hint">{animLabel(animSettingsOf(node.data)) ?? "GIF / MP4"}</span>
                    </MenuItem>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label="复制这张卡"  onClick={() => { setMoreOpen(false); props.onDuplicate(); }}>
                    <Copy size={15} className="shrink-0" /> 复制这张卡
                    <span className="menu-hint">Ctrl+D</span>
                  </MenuItem>
                  {!isFrame && (
                    <MenuItem type="button" role="menuitem" aria-label="连线到另一张卡"  onClick={() => { setMoreOpen(false); props.onConnect(); }}>
                      <Link2 size={15} className="shrink-0" /> 连线
                    </MenuItem>
                  )}
                  <MenuItem
                    type="button"
                    role="menuitem"
                    aria-label={favorite ? "取消收藏" : "收藏这张卡"}
                    aria-pressed={favorite}

                    onClick={() => { setMoreOpen(false); props.onToggleFavorite(); }}
                  >
                    <Star
                      size={15}
                      className="shrink-0"
                      fill={favorite ? "#f59e0b" : "none"}
                      color={favorite ? "#f59e0b" : undefined}
                    />{" "}
                    {favorite ? "取消收藏" : "收藏"}
                  </MenuItem>
                  {!isFrame && !copyInBar && (
                    <MenuItem type="button" role="menuitem" aria-label="复制提示词"  onClick={() => { setMoreOpen(false); props.onCopy(); }}>
                      <CopyCheck size={15} className="shrink-0" /> 复制提示词
                    </MenuItem>
                  )}
                  {isFrame && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 PNG"  onClick={() => { setMoreOpen(false); props.onExportGroupPng(); }}>
                        <ImageIcon size={15} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">PNG</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 Markdown"  onClick={() => { setMoreOpen(false); props.onExportGroupMarkdown(); }}>
                        <FileText size={15} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">Markdown</span>
                      </MenuItem>
                    </>
                  )}
                  {isAdapterKind && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="导出这张卡的图片为 PNG，原图或透明抠图"  onClick={() => { setMoreOpen(false); props.onExportPng("transparent"); }}>
                      <ScissorsLineDashed size={15} className="shrink-0" /> 导出 PNG
                    </MenuItem>
                  )}
                  {hasImage && node.imageUrl && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="上传图片替换这张图" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onPickImage(); }}>
                        <Upload size={15} className="shrink-0" /> 替换图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="移除这张卡的图片" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                        <Trash2 size={15} className="shrink-0" /> 移除图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                    </>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label={node.kind === "subject" ? "把主体整包存入主体资产库（主图、辅助图、音色）" : "把这张卡存为模板"}  onClick={() => { setMoreOpen(false); props.onSaveTemplate(); }}>
                    <BookmarkPlus size={15} className="shrink-0" /> {node.kind === "subject" ? "存为主体资产包" : "存为模板"}

                  </MenuItem>
                  <MenuDivider />
                  <MenuGroup>卡片层级</MenuGroup>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最上层"  onClick={() => { setMoreOpen(false); props.onLayerAction("top"); }}>
                    <ChevronsUp size={15} className="shrink-0" /> 移到最上层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片上移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("up"); }}>
                    <ArrowUp size={15} className="shrink-0" /> 上移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片下移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("down"); }}>
                    <ArrowDown size={15} className="shrink-0" /> 下移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最下层"  onClick={() => { setMoreOpen(false); props.onLayerAction("bottom"); }}>
                    <ChevronsDown size={15} className="shrink-0" /> 移到最下层
                  </MenuItem>
                  {isAudio && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的音频"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={15} className="shrink-0" /> 移除音频
                    </MenuItem>
                  )}
                  {isLottie && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的 Lottie 动画"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={15} className="shrink-0" /> 移除动画
                    </MenuItem>
                  )}
                  {!isFrame && (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isPinned(node) ? "取消置顶" : "置顶这张卡"}
                      aria-pressed={isPinned(node)}

                      onClick={() => { setMoreOpen(false); props.onTogglePin(); }}
                    >
                      <Pin size={15} className="shrink-0" /> {isPinned(node) ? "取消置顶" : "置顶"}
                    </MenuItem>
                  )}
                  <MenuDivider />
                  {confirmDelete ? (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "确认删除分组框，保留组内卡片" : "确认删除这张卡"}
                      tone="confirm" className="bg-[var(--danger)] font-medium"
                      onClick={() => {
                        setMoreOpen(false);
                        props.onDelete();
                      }}
                    >
                      <Trash2 size={15} className="shrink-0" /> {isFrame ? "确认删框（留卡）？" : "确认删除？"}

                    </MenuItem>
                  ) : (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "删除分组框，保留组内卡片" : "删除这张卡"}
                      tone="danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={15} className="shrink-0" /> {isFrame ? "删除分组框（留卡）" : "删除这张卡"}
                    </MenuItem>
                  )}
                  {isFrame &&
                    (confirmDeleteGroup ? (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="确认删除分组和组内全部卡片"
                        tone="confirm" className="bg-[var(--danger)] font-medium"
                        onClick={() => {
                          setMoreOpen(false);
                          props.onDeleteGroupContents();
                        }}
                      >
                        <Trash2 size={15} className="shrink-0" /> 确认删组 + {props.memberCount} 张卡？

                      </MenuItem>
                    ) : (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="删除分组和组内全部卡片"
                        tone="danger"
                        onClick={() => setConfirmDeleteGroup(true)}
                      >
                        <Trash2 size={15} className="shrink-0" /> 删除分组和组内卡片
                      </MenuItem>
                    ))}
                </div>
              )}
    </>
  );
}

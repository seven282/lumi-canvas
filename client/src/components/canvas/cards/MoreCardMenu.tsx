import { hasCardImage } from "../../../lib/card-layers";
import { canFlipKind, isFlipLocked } from "../../../lib/card-flip";
import { ICON_SIZE } from "../../../lib/tokens";
import { isPinned } from "../../../lib/node-utils";
import { FavoriteStar } from "../../ui/Feedback";
import { MenuItem, MenuDivider, MenuGroup, MenuPanel } from "../../ui/Menu";
import { Expand, WandSparkles, Copy, Link2, CopyCheck, Image as ImageIcon, FileText, Upload, Trash2, BookmarkPlus, ChevronsUp, ArrowUp, ArrowDown, ChevronsDown, Pin, FlipHorizontal2, FlipVertical2 } from "lucide-react";

import type { NodeCardProps } from "./NodeCardProps";
import type { CanvasNode } from "../../../lib/types";
import type { SetBoolState } from "../../../lib/app-shared";

export function MoreCardMenu(input: {
  menuUp: boolean;
  menuMaxH: number;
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
  setConfirmDelete: SetBoolState;
  setConfirmDeleteGroup: SetBoolState;
  setMoreOpen: SetBoolState;
}) {
  const {
    menuUp, menuMaxH, confirmDelete, confirmDeleteGroup, copyInBar, favorite, hasImage,
    isAudio, isFrame, isLottie, lockedCard, moreOpen,
    node, props, setConfirmDelete, setConfirmDeleteGroup, setMoreOpen,
  } = input;
  return (
    <>
              {moreOpen && (
                <MenuPanel
                  role="menu"
                  aria-label="卡片更多操作"
                  tone="dark" layer="rail" flipUp={menuUp} className={`right-0 overflow-y-auto scroll-fade-y whitespace-normal ${
                    menuUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
                  }`}
                  style={{ width: 224, maxHeight: menuMaxH, transformOrigin: menuUp ? "100% 100%" : "100% 0", }}
                >
                  {hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="放大预览图片"  onClick={() => { setMoreOpen(false); props.onPreview(); }}>
                      <Expand size={ICON_SIZE.sm} className="shrink-0" /> 放大预览

                    </MenuItem>
                  )}
                  {hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="图片精修：提示词反推、宫格切分、三视图预设、拆图层"  onClick={() => { setMoreOpen(false); props.onRefineImage(); }}>
                      <WandSparkles size={ICON_SIZE.sm} className="shrink-0" /> 图片精修
                      <span className="menu-hint">反推 / 切分 / 拆层</span>
                    </MenuItem>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label="复制这张卡"  onClick={() => { setMoreOpen(false); props.onDuplicate(); }}>
                    <Copy size={ICON_SIZE.sm} className="shrink-0" /> 复制这张卡
                    <span className="menu-hint">Ctrl+D</span>
                  </MenuItem>
                  {!isFrame && (
                    <MenuItem type="button" role="menuitem" aria-label="连线到另一张卡"  onClick={() => { setMoreOpen(false); props.onConnect(); }}>
                      <Link2 size={ICON_SIZE.sm} className="shrink-0" /> 连线
                    </MenuItem>
                  )}
                  <MenuItem
                    type="button"
                    role="menuitem"
                    aria-label={favorite ? "取消收藏" : "收藏这张卡"}
                    aria-pressed={favorite}

                    onClick={() => { setMoreOpen(false); props.onToggleFavorite(); }}
                  >
                    <FavoriteStar size={ICON_SIZE.sm} filled={favorite} className="shrink-0" />{" "}
                    {favorite ? "取消收藏" : "收藏"}
                  </MenuItem>
                  {!isFrame && !copyInBar && (
                    <MenuItem type="button" role="menuitem" aria-label="复制提示词"  onClick={() => { setMoreOpen(false); props.onCopy(); }}>
                      <CopyCheck size={ICON_SIZE.sm} className="shrink-0" /> 复制提示词
                    </MenuItem>
                  )}
                  {isFrame && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 PNG"  onClick={() => { setMoreOpen(false); props.onExportGroupPng(); }}>
                        <ImageIcon size={ICON_SIZE.sm} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">PNG</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 Markdown"  onClick={() => { setMoreOpen(false); props.onExportGroupMarkdown(); }}>
                        <FileText size={ICON_SIZE.sm} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">Markdown</span>
                      </MenuItem>
                    </>
                  )}
                  {hasImage && node.imageUrl && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="上传图片替换这张图" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onPickImage(); }}>
                        <Upload size={ICON_SIZE.sm} className="shrink-0" /> 替换图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="移除这张卡的图片" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                        <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> 移除图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                    </>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label={node.kind === "subject" ? "把主体整包存入主体资产库（主图、辅助图、音色）" : "把这张卡存为模板"}  onClick={() => { setMoreOpen(false); props.onSaveTemplate(); }}>
                    <BookmarkPlus size={ICON_SIZE.sm} className="shrink-0" /> {node.kind === "subject" ? "存为主体资产包" : "存为模板"}

                  </MenuItem>
                  {canFlipKind(node.kind) && (
                    <>
                      <MenuDivider />
                      <MenuGroup>翻转</MenuGroup>
                      <MenuItem type="button" role="menuitem" aria-label="水平翻转这张卡" disabled={isFlipLocked(node)} onClick={() => { setMoreOpen(false); props.onFlip("h"); }}>
                        <FlipHorizontal2 size={ICON_SIZE.sm} className="shrink-0" /> 水平翻转
                        <span className="menu-hint">{isFlipLocked(node) ? "已锁定" : "Shift+H"}</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="垂直翻转这张卡" disabled={isFlipLocked(node)} onClick={() => { setMoreOpen(false); props.onFlip("v"); }}>
                        <FlipVertical2 size={ICON_SIZE.sm} className="shrink-0" /> 垂直翻转
                        <span className="menu-hint">{isFlipLocked(node) ? "已锁定" : "Shift+V"}</span>
                      </MenuItem>
                    </>
                  )}
                  <MenuDivider />
                  <MenuGroup>卡片层级</MenuGroup>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最上层"  onClick={() => { setMoreOpen(false); props.onLayerAction("top"); }}>
                    <ChevronsUp size={ICON_SIZE.sm} className="shrink-0" /> 移到最上层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片上移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("up"); }}>
                    <ArrowUp size={ICON_SIZE.sm} className="shrink-0" /> 上移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片下移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("down"); }}>
                    <ArrowDown size={ICON_SIZE.sm} className="shrink-0" /> 下移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最下层"  onClick={() => { setMoreOpen(false); props.onLayerAction("bottom"); }}>
                    <ChevronsDown size={ICON_SIZE.sm} className="shrink-0" /> 移到最下层
                  </MenuItem>
                  {isAudio && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的音频"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> 移除音频
                    </MenuItem>
                  )}
                  {isLottie && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的 Lottie 动画"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> 移除动画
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
                      <Pin size={ICON_SIZE.sm} className="shrink-0" /> {isPinned(node) ? "取消置顶" : "置顶"}
                    </MenuItem>
                  )}
                  <MenuDivider />
                  {confirmDelete ? (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "确认删除分组框，保留组内卡片" : "确认删除这张卡"}
                      tone="confirm" className="bg-danger-fill font-medium"
                      onClick={() => {
                        setMoreOpen(false);
                        props.onDelete();
                      }}
                    >
                      <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> {isFrame ? "确认删框（留卡）？" : "确认删除？"}

                    </MenuItem>
                  ) : (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "删除分组框，保留组内卡片" : "删除这张卡"}
                      tone="danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> {isFrame ? "删除分组框（留卡）" : "删除这张卡"}
                    </MenuItem>
                  )}
                  {isFrame &&
                    (confirmDeleteGroup ? (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="确认删除分组和组内全部卡片"
                        tone="confirm" className="bg-danger-fill font-medium"
                        onClick={() => {
                          setMoreOpen(false);
                          props.onDeleteGroupContents();
                        }}
                      >
                        <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> 确认删组 + {props.memberCount} 张卡？

                      </MenuItem>
                    ) : (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="删除分组和组内全部卡片"
                        tone="danger"
                        onClick={() => setConfirmDeleteGroup(true)}
                      >
                        <Trash2 size={ICON_SIZE.sm} className="shrink-0" /> 删除分组和组内卡片
                      </MenuItem>
                    ))}
                </MenuPanel>
              )}
    </>
  );
}

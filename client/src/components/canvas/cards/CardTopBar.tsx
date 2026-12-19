// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { ANIMATABLE_KINDS } from "../../../lib/anim-export";
import { animSettingsOf, animLabel } from "../../../lib/animation";
import { clamp, type ShapeStyle } from "../../../lib/core";

import { type TextStyle } from "../../../lib/text-style";
import { DarkBarButton, DarkBarDivider, Spinner } from "../../ui";
import { type NodeCardProps } from "../NodeCard";
import { ChevronDown, Minus, Plus, Bold, AlignLeft, AlignCenter, AlignRight, Shapes, RotateCcw, RotateCw, Upload, Download, LayoutDashboard, Play, Sparkles, Rotate3d, Film, ScissorsLineDashed, Scaling, SquarePen, Copy, Lock, LockOpen, SlidersHorizontal, MoreHorizontal } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { ShapeCardMenu } from "./ShapeCardMenu";
import { TextCardMenu } from "./TextCardMenu";
import { MoreCardMenu } from "./MoreCardMenu";
import { type CanvasNode } from "../../../lib/types";

export interface CardTopBarProps {
  barCounter: number;
  barFlipped: boolean;
  barRef: RefObject<HTMLDivElement | null>;
  barShift: number;
  canGenerate: boolean;
  confirmDelete: boolean;
  confirmDeleteGroup: boolean;
  copyInBar: boolean;
  favorite: boolean;
  hasImage: boolean;
  isAdapterKind: boolean;
  isAudio: boolean;
  isFrame: boolean;
  isLottie: boolean;
  isShape: boolean;
  isText: boolean;
  isUi: boolean;
  layerLocked: boolean;
  lockedCard: boolean;
  moreOpen: boolean;
  moreRef: RefObject<HTMLDivElement | null>;
  node: CanvasNode;
  props: NodeCardProps;
  setConfirmDelete: Dispatch<SetStateAction<boolean>>;
  setConfirmDeleteGroup: Dispatch<SetStateAction<boolean>>;
  setMoreOpen: Dispatch<SetStateAction<boolean>>;
  setShapeMenu: Dispatch<SetStateAction<"type" | "fill" | "stroke" | null>>;
  setTextMenu: Dispatch<SetStateAction<"color" | "preset" | "bg" | null>>;
  shapeMenu: "type" | "fill" | "stroke" | null;
  shapeStyle: ShapeStyle;
  showBar: boolean;
  textMenu: "color" | "preset" | "bg" | null;
  textStyle: TextStyle;
}

export function CardTopBar(input: CardTopBarProps) {
  const {
    barCounter, barFlipped, barRef, barShift, canGenerate, confirmDelete,
    confirmDeleteGroup, copyInBar, favorite, hasImage, isAdapterKind, isAudio,
    isFrame, isLottie, isShape, isText, isUi, layerLocked,
    lockedCard, moreOpen, moreRef, node, props, setConfirmDelete,
    setConfirmDeleteGroup, setMoreOpen, setShapeMenu, setTextMenu, shapeMenu, shapeStyle,
    showBar, textMenu, textStyle,
  } = input;
  return (
    <>
      {/* Card top bar: dark translucent capsule above the selected
          card, icons only (name on hover / aria-label). Selecting
          shows just this bar; each icon opens its own panel/dialog
          on demand — 生成 panel, 属性 panel, 抠图/超清/编辑/导出
          dialogs. 人物卡加锁定，镜头卡加首尾帧；低频动作收进
          「更多」。 */}
      {showBar && (
        <div
          className={`absolute left-1/2 z-20 ${
            barFlipped ? "top-full" : "bottom-full"
          }`}
          style={{
            transform: `translateX(calc(-50% + ${barShift / props.viewportK}px)) scale(${barCounter})`,
            transformOrigin: barFlipped ? "50% 0" : "50% 100%",
            marginBottom: barFlipped
              ? undefined
              : (isText ? 10 : 30) / clamp(props.viewportK, 0.35, 2.5),
            marginTop: barFlipped
              ? 10 / clamp(props.viewportK, 0.35, 2.5)
              : undefined,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div
            ref={barRef}
            role="toolbar"
            aria-label="卡片操作"
            className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-2xl p-1"
            style={{
              maxWidth:
                (props.canvasW - 80) / (props.viewportK * barCounter),
            }}
          >
            <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
              {isText && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="文字预设：标题、正文、字幕、标注"
                    aria-expanded={textMenu === "preset"}
                    title="预设样式"
                    
                    onClick={() =>
                      setTextMenu((m) => (m === "preset" ? null : "preset"))
                    }
                  >
                    预设
                    <ChevronDown size={13} />
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="减小字号"
                    title="减小字号"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        fontSize: clamp(textStyle.fontSize - 2, 12, 96),
                        preset: "",
                      })
                    }
                  >
                    <Minus size={15} />
                  </DarkBarButton>
                  <span
                    aria-label={`当前字号 ${Math.round(textStyle.fontSize)}`}
                    className="min-w-[30px] text-center text-[13px] font-medium tabular-nums"
                  >
                    {Math.round(textStyle.fontSize)}
                  </span>
                  <DarkBarButton
                    type="button"
                    aria-label="加大字号"
                    title="加大字号"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        fontSize: clamp(textStyle.fontSize + 2, 12, 96),
                        preset: "",
                      })
                    }
                  >
                    <Plus size={15} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={textStyle.bold ? "取消加粗" : "加粗"}
                    aria-pressed={textStyle.bold}
                    title="加粗"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({ bold: !textStyle.bold, preset: "" })
                    }
                  >
                    <Bold size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={`对齐方式：${
                      textStyle.align === "left"
                        ? "左对齐"
                        : textStyle.align === "center"
                          ? "居中"
                          : "右对齐"
                    }，点击切换`}
                    title="对齐（左 / 中 / 右）"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        align:
                          textStyle.align === "left"
                            ? "center"
                            : textStyle.align === "center"
                              ? "right"
                              : "left",
                        preset: "",
                      })
                    }
                  >
                    {textStyle.align === "left" ? (
                      <AlignLeft size={16} />
                    ) : textStyle.align === "center" ? (
                      <AlignCenter size={16} />
                    ) : (
                      <AlignRight size={16} />
                    )}
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="文字颜色"
                    aria-expanded={textMenu === "color"}
                    title="文字颜色"
                    iconOnly
                    onClick={() =>
                      setTextMenu((m) => (m === "color" ? null : "color"))
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-[18px] rounded-full border border-white/40"
                      style={{
                        background: textStyle.color || "var(--text)",
                      }}
                    />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="文字背景色"
                    aria-expanded={textMenu === "bg"}
                    title="背景色"
                    iconOnly
                    onClick={() =>
                      setTextMenu((m) => (m === "bg" ? null : "bg"))
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border border-white/40 text-[10px] font-bold"
                      style={{
                        background: textStyle.bg || "transparent",
                        color: textStyle.bg ? "#fff" : "rgba(255,255,255,0.7)",
                      }}
                    >
                      A
                    </span>
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={textStyle.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={textStyle.stroke}
                    title="描边（压图更清楚）"
                    
                    onClick={() =>
                      props.onTextStyle({
                        stroke: !textStyle.stroke,
                        preset: "",
                      })
                    }
                  >
                    描边
                  </DarkBarButton>
                  <DarkBarDivider />
                </>
              )}
              {isShape && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="图形类型：矩形、圆形、三角、菱形、线条、箭头"
                    aria-expanded={shapeMenu === "type"}
                    title="图形类型"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "type" ? null : "type"))}
                  >
                    <Shapes size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形填充色"
                    aria-expanded={shapeMenu === "fill"}
                    title="填充色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "fill" ? null : "fill"))}
                  >
                    <span aria-hidden="true" className="h-[18px] w-[18px] rounded-[5px] border border-white/40" style={{ background: shapeStyle.fill || "transparent" }} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形描边色"
                    aria-expanded={shapeMenu === "stroke"}
                    title="描边色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "stroke" ? null : "stroke"))}
                  >
                    <span aria-hidden="true" className="flex h-[18px] w-[18px] items-center justify-center rounded-full border-2" style={{ borderColor: shapeStyle.stroke || "rgba(255,255,255,0.5)" }} />
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="逆时针旋转 15 度"
                    title="旋转 -15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation - 15 + 540) % 360) - 180 })}
                  >
                    <RotateCcw size={15} />
                  </DarkBarButton>
                  <span aria-label={`当前旋转 ${Math.round(shapeStyle.rotation)} 度`} className="min-w-[34px] text-center text-[12px] font-medium tabular-nums">
                    {Math.round(shapeStyle.rotation)}°
                  </span>
                  <DarkBarButton
                    type="button"
                    aria-label="顺时针旋转 15 度"
                    title="旋转 +15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation + 15 + 540) % 360) - 180 })}
                  >
                    <RotateCw size={15} />
                  </DarkBarButton>
                  <DarkBarDivider />
                </>
              )}
              {isAudio && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换音频文件" : "上传音频文件"}
                  title={node.imageUrl ? "替换音频" : "上传音频（MP3/WAV/M4A）"}
                  iconOnly
                  onClick={props.onPickAudio}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {isLottie && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
                  title={node.imageUrl ? "替换动画" : "上传 Lottie JSON（AE / LottieFiles 导出）"}
                  iconOnly
                  onClick={props.onPickLottie}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {isLottie && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的 Lottie JSON"
                  title="导出 Lottie JSON"
                  iconOnly
                  onClick={props.onExportLottie}
                >
                  <Download size={16} />
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="打开 UI 设计编辑器"
                  title="UI 设计（组件库 / 图层 / 令牌 / AI 改稿品评 / 导出）"
                  
                  onClick={props.onOpenUiDesign}
                >
                  <LayoutDashboard size={16} className="text-[#ff8a3d]" />
                  UI 设计
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="原型预览：点元素跳转多画板流程"
                  title="原型预览（点元素跳转；连线也是流程）"
                  
                  onClick={props.onOpenPrototype}
                >
                  <Play size={15} className="text-[#ff8a3d]" />
                  原型
                </DarkBarButton>
              )}
              {canGenerate && (
                <DarkBarButton
                  type="button"
                  aria-label={
                    props.generating
                      ? "生成中"
                      : node.kind === "shot"
                        ? "生成分镜图"
                        : "AI 生成新图"
                  }
                  title={
                    props.generating
                      ? "生成中…"
                      : node.kind === "shot"
                        ? "生成分镜图（点开写补充要求）"
                        : "生成新图（点开写补充要求）"
                  }
                  disabled={props.generating}
                  iconOnly
                  onClick={props.onGenerate}
                >
                  {props.generating ? (
                    <Spinner size={16} />
                  ) : (
                    <Sparkles size={16} className="text-[#ff8a3d]" />
                  )}
                </DarkBarButton>
              )}
              {node.kind === "character" && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度资产槽：正面、侧面、背面、表情集"
                  title="多角度资产槽（正面 / 侧面 / 背面 / 表情集）"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={16} />
                </DarkBarButton>
              )}
              {(node.kind === "image" || node.kind === "subject") && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度生成：同一主体换不同视角"
                  title="多角度生成（同一主体，换视角出多版挑选）"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={16} />
                </DarkBarButton>
              )}
              {node.kind === "shot" && (
                <DarkBarButton
                  type="button"
                  aria-label="首尾帧：挂首帧图和尾帧图"
                  title="首尾帧（在属性面板挂首帧 / 尾帧图）"
                  iconOnly
                  onClick={props.onOpenFrames}
                >
                  <Film size={16} />
                </DarkBarButton>
              )}
              {hasImage && !node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="上传图片到这张卡"
                  title={lockedCard ? "已锁定，先解锁" : "上传图片"}
                  disabled={lockedCard}
                  iconOnly
                  onClick={props.onPickImage}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {hasImage && node.imageUrl && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="抠图：精细去除背景，导出透明 PNG"
                    title="抠图（精细去背景，透明 PNG）"
                    iconOnly
                    onClick={() => props.onExportPng("transparent")}
                  >
                    <ScissorsLineDashed size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="超清：2 倍放大锐化这张图"
                    title="超清（2 倍放大锐化）"
                    iconOnly
                    onClick={() => props.onEditImage("upscale")}
                  >
                    <Scaling size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="编辑图片：裁剪、文字、圈注"
                    title="编辑图片（裁剪 / 文字 / 圈注）"
                    iconOnly
                    onClick={() => props.onEditImage("crop")}
                  >
                    <SquarePen size={16} />
                  </DarkBarButton>
                </>
              )}
              {ANIMATABLE_KINDS.includes(node.kind) && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label={
                    animSettingsOf(node.data).preset === "none"
                      ? "图片动画：加推拉摇移、弹跳等动效，导出 GIF"
                      : `图片动画：${animLabel(animSettingsOf(node.data)) ?? ""}，点开调整或导出`
                  }
                  title="图片动画（预设 / 预览 / 导出 GIF·WebP·MP4）"
                  iconOnly
                  onClick={props.onOpenAnim}
                >
                  <Play size={16} className="text-[#ff8a3d]" />
                </DarkBarButton>
              )}
              {isFrame ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这一组为 ZIP"
                  title="导出这一组（ZIP）"
                  iconOnly
                  onClick={props.onExportGroup}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : isAdapterKind ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出 ComfyUI 工作流 JSON"
                  title="导出 ComfyUI 工作流 JSON"
                  iconOnly
                  onClick={props.onExportWorkflow}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : hasImage && node.imageUrl ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的图片为原图 PNG"
                  title="导出原图 PNG（抠图版点「抠图」）"
                  iconOnly
                  onClick={() => props.onExportPng("original")}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : copyInBar ? (
                <DarkBarButton
                  type="button"
                  aria-label={
                    node.kind === "shot"
                      ? "复制拼好的视频提示词"
                      : "复制提示词"
                  }
                  title="复制提示词"
                  iconOnly
                  onClick={props.onCopy}
                >
                  <Copy size={16} />
                </DarkBarButton>
              ) : null}
              {(node.kind === "character" || node.kind === "subject") && (
                <>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label={
                      lockedCard
                        ? "解锁参考图与一致性提示词"
                        : "锁定参考图与一致性提示词"
                    }
                    aria-pressed={lockedCard}
                    title={
                      lockedCard
                        ? "已锁定，点解锁"
                        : "锁定参考图与一致性提示词"
                    }
                    iconOnly
                    onClick={props.onToggleLock}
                  >
                    {lockedCard ? <Lock size={16} /> : <LockOpen size={16} />}
                  </DarkBarButton>
                </>
              )}
            </div>
            <TextCardMenu barFlipped={barFlipped} isText={isText} props={props} setTextMenu={setTextMenu} textMenu={textMenu} textStyle={textStyle} />
            <ShapeCardMenu barFlipped={barFlipped} isShape={isShape} props={props} setShapeMenu={setShapeMenu} shapeMenu={shapeMenu} shapeStyle={shapeStyle} />
            <DarkBarDivider />
            <DarkBarButton
              type="button"
              aria-label={layerLocked ? "解锁卡片" : "锁定卡片，防误拖"}
              aria-pressed={layerLocked}
              title={layerLocked ? "卡片已锁定，点解锁" : "锁定卡片（防误拖/缩放）"}
              iconOnly className="shrink-0"
              onClick={props.onToggleLayerLock}
            >
              {layerLocked ? <Lock size={16} /> : <LockOpen size={16} />}
            </DarkBarButton>
            <DarkBarButton
              type="button"
              aria-label={props.inspectorOpen ? "收起属性面板" : "编辑属性"}
              aria-pressed={props.inspectorOpen}
              title="属性（名称、字段、分类、标签）"
              iconOnly className="shrink-0"
              onClick={props.onToggleInspector}
            >
              <SlidersHorizontal size={16} />
            </DarkBarButton>
            <div ref={moreRef} className="relative shrink-0">
              <DarkBarButton
                type="button"
                aria-label="更多操作"
                aria-expanded={moreOpen}
                title="更多：复制、连线、收藏、存模板、置顶、删除"
                iconOnly
                onClick={() => {
                  setMoreOpen((o) => !o);
                  setConfirmDelete(false);
                  setConfirmDeleteGroup(false);
                }}
              >
                <MoreHorizontal size={16} />
              </DarkBarButton>
              <MoreCardMenu
                barFlipped={barFlipped} confirmDelete={confirmDelete} confirmDeleteGroup={confirmDeleteGroup} copyInBar={copyInBar} favorite={favorite}
                hasImage={hasImage} isAdapterKind={isAdapterKind} isAudio={isAudio} isFrame={isFrame} isLottie={isLottie}
                lockedCard={lockedCard} moreOpen={moreOpen} node={node} props={props} setConfirmDelete={setConfirmDelete}
                setConfirmDeleteGroup={setConfirmDeleteGroup} setMoreOpen={setMoreOpen}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

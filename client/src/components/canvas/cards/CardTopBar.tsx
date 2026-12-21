import { ANIMATABLE_KINDS } from "../../../lib/anim-export"; import { ICON_SIZE } from "../../../lib/tokens";
import { animSettingsOf, animLabel } from "../../../lib/animation";
import { clamp } from "../../../lib/primitives";

import { DarkBarButton, DarkBarDivider } from "../../ui/Button";
import { ScrollRow } from "../../ui/ScrollRow";
import { Spinner } from "../../ui/Feedback";
import { Shapes, RotateCcw, RotateCw, Upload, Download, LayoutDashboard, Play, Sparkles, Rotate3d, Film, ScissorsLineDashed, Scaling, SquarePen, Copy, Shield, ShieldCheck } from "lucide-react";
import { CardTopBarTail } from "./CardTopBarTail";
import { CardTopBarTextGroup } from "./CardTopBarTextGroup";
import type { CardTopBarProps } from "./CardTopBarProps";

export type { CardTopBarProps } from "./CardTopBarProps";

export function CardTopBar(input: CardTopBarProps) {
  const {
    barCounter, barFlipped, barRef, barShift, canGenerate, copyInBar, hasImage, isAdapterKind, isAudio,
    isFrame, isLottie, isShape, isText, isUi, lockedCard, node, props, setShapeMenu, shapeMenu, shapeStyle,
    showBar,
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
          className={`absolute left-1/2 z-sticky ${
            barFlipped ? "top-full" : "bottom-full"
          }`}
          style={{
            transform: `translateX(calc(-50% + ${barShift / props.viewportK}px)) scale(${barCounter})`,
            transformOrigin: barFlipped ? "50% 0" : "50% 100%",
            marginBottom: barFlipped ? undefined : (isText ? 10 : 30) / clamp(props.viewportK, 0.35, 2.5),
            marginTop: barFlipped ? 10 / clamp(props.viewportK, 0.35, 2.5) : undefined,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div
            ref={barRef}
            role="toolbar"
            aria-label="卡片操作"
            className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-card p-1"
            style={{ maxWidth: (props.canvasW - 80) / (props.viewportK * barCounter), }}
          >
            <ScrollRow label="卡片操作" tone="dark" size="sm" className="min-w-0 flex-1" contentClassName="items-center gap-0.5">
              <CardTopBarTextGroup {...input} />
              {isShape && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="图形类型：矩形、圆形、三角、菱形、线条、箭头"
                    aria-haspopup="menu"
                    aria-expanded={shapeMenu === "type"}
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "type" ? null : "type"))}
                  >
                    <Shapes size={ICON_SIZE.md} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形填充色"
                    aria-haspopup="menu"
                    aria-expanded={shapeMenu === "fill"}
                    data-tooltip-text="填充色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "fill" ? null : "fill"))}
                  >
                    <span aria-hidden="true" className="h-4.5 w-4.5 rounded-xs border border-solid-border" style={{ background: shapeStyle.fill || "transparent" }} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形描边色"
                    aria-haspopup="menu"
                    aria-expanded={shapeMenu === "stroke"}
                    data-tooltip-text="描边色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "stroke" ? null : "stroke"))}
                  >
                    <span aria-hidden="true" className="flex h-4.5 w-4.5 items-center justify-center rounded-full border-2" style={{ borderColor: shapeStyle.stroke || "var(--on-solid)" }} />
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="逆时针旋转 15 度"
                    data-tooltip-text="旋转 -15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation - 15 + 540) % 360) - 180 })}
                  >
                    <RotateCcw size={ICON_SIZE.sm} />
                  </DarkBarButton>
                  <span aria-label={`当前旋转 ${Math.round(shapeStyle.rotation)} 度`} className="min-w-8.5 text-center text-xs font-medium tabular-nums">
                    {Math.round(shapeStyle.rotation)}°
                  </span>
                  <DarkBarButton
                    type="button"
                    aria-label="顺时针旋转 15 度"
                    data-tooltip-text="旋转 +15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation + 15 + 540) % 360) - 180 })}
                  >
                    <RotateCw size={ICON_SIZE.sm} />
                  </DarkBarButton>
                  <DarkBarDivider />
                </>
              )}
              {isAudio && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换音频文件" : "上传音频文件"}
                  data-tooltip-text={node.imageUrl ? "替换音频" : "上传音频（MP3/WAV/M4A）"}
                  iconOnly
                  onClick={props.onPickAudio}
                >
                  <Upload size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {isLottie && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
                  data-tooltip-text={node.imageUrl ? "替换动画" : "上传 Lottie JSON（AE / LottieFiles 导出）"}
                  iconOnly
                  onClick={props.onPickLottie}
                >
                  <Upload size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {isLottie && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的 Lottie JSON"
                  data-tooltip-text="导出 Lottie JSON"
                  iconOnly
                  onClick={props.onExportLottie}
                >
                  <Download size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="打开 UI 设计编辑器"
                  data-tooltip-text="UI 设计"

                  onClick={props.onOpenUiDesign}
                >
                  <LayoutDashboard size={ICON_SIZE.md} className="text-cat-orange" />
                  UI 设计
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="原型预览：点元素跳转多画板流程"
                  data-tooltip-text="原型预览"

                  onClick={props.onOpenPrototype}
                >
                  <Play size={ICON_SIZE.sm} className="text-cat-orange" />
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
                  data-tooltip-text={
                    props.generating
                      ? "生成中…"
                      : node.kind === "shot"
                        ? "生成分镜图（点开写补充要求）"
                        : "生成新图（点开写补充要求）"
                  }
                  disabled={props.generating}
                  aria-busy={props.generating || undefined}
                  iconOnly
                  onClick={props.onGenerate}
                >
                  {props.generating ? (
                    <Spinner size={ICON_SIZE.md} />
                  ) : (
                    <Sparkles size={ICON_SIZE.md} className="text-cat-orange" />
                  )}
                </DarkBarButton>
              )}
              {node.kind === "character" && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度资产槽：正面、侧面、背面、表情集"
                  data-tooltip-text="多角度槽位"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {(node.kind === "image" || node.kind === "subject") && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度生成：同一主体换不同视角"
                  data-tooltip-text="多角度生成"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {node.kind === "shot" && (
                <DarkBarButton
                  type="button"
                  aria-label="首尾帧：挂首帧图和尾帧图"
                  data-tooltip-text="首尾帧"
                  iconOnly
                  onClick={props.onOpenFrames}
                >
                  <Film size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {hasImage && !node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="上传图片到这张卡"
                  data-tooltip-text={lockedCard ? "已锁定，先解锁" : "上传图片"}
                  disabled={lockedCard}
                  iconOnly
                  onClick={props.onPickImage}
                >
                  <Upload size={ICON_SIZE.md} />
                </DarkBarButton>
              )}
              {hasImage && node.imageUrl && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="抠图：精细去除背景，导出透明 PNG"
                    data-tooltip-text="抠图"
                    iconOnly
                    onClick={() => props.onExportPng("transparent")}
                  >
                    <ScissorsLineDashed size={ICON_SIZE.md} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="超清：2 倍放大锐化这张图"
                    data-tooltip-text="超清"
                    iconOnly
                    onClick={() => props.onEditImage("upscale")}
                  >
                    <Scaling size={ICON_SIZE.md} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="编辑图片：裁剪、文字、圈注"
                    data-tooltip-text="编辑图片"
                    iconOnly
                    onClick={() => props.onEditImage("crop")}
                  >
                    <SquarePen size={ICON_SIZE.md} />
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
                  data-tooltip-text="图片动画"
                  iconOnly
                  onClick={props.onOpenAnim}
                >
                  <Play size={ICON_SIZE.md} className="text-cat-orange" />
                </DarkBarButton>
              )}
              {isFrame ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这一组为 ZIP"
                  data-tooltip-text="导出这一组（ZIP）"
                  iconOnly
                  onClick={props.onExportGroup}
                >
                  <Download size={ICON_SIZE.md} />
                </DarkBarButton>
              ) : isAdapterKind ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出 ComfyUI 工作流 JSON"
                  data-tooltip-text="导出工作流"
                  iconOnly
                  onClick={props.onExportWorkflow}
                >
                  <Download size={ICON_SIZE.md} />
                </DarkBarButton>
              ) : hasImage && node.imageUrl ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的图片为原图 PNG"
                  data-tooltip-text="导出原图"
                  iconOnly
                  onClick={() => props.onExportPng("original")}
                >
                  <Download size={ICON_SIZE.md} />
                </DarkBarButton>
              ) : copyInBar ? (
                <DarkBarButton
                  type="button"
                  aria-label={
                    node.kind === "shot"
                      ? "复制拼好的视频提示词"
                      : "复制提示词"
                  }
                  data-tooltip-text="复制提示词"
                  iconOnly
                  onClick={props.onCopy}
                >
                  <Copy size={ICON_SIZE.md} />
                </DarkBarButton>
              ) : null}
              {(node.kind === "character" || node.kind === "subject") && (
                <>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label={
                      lockedCard
                        ? "解锁参考图与一致性提示词（防改）"
                        : "锁定参考图与提示词（防改）"
                    }
                    aria-pressed={lockedCard}
                    data-tooltip-text={
                      lockedCard
                        ? "已锁定（防改），点解锁"
                        : "锁定参考图与提示词（防改）"
                    }
                    iconOnly
                    onClick={props.onToggleLock}
                  >
                    {lockedCard ? <ShieldCheck size={ICON_SIZE.md} /> : <Shield size={ICON_SIZE.md} />}
                  </DarkBarButton>
                </>
              )}
            </ScrollRow>
            <CardTopBarTail {...input} />
          </div>
        </div>
      )}
    </>
  );
}

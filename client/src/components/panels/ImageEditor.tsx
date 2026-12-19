// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { FONT_PRESETS, MAX_OVERLAY_LAYERS, SHAPE_TYPES, clamp, fontPresetOf, newOverlayLayer } from "../../lib/core";
import { IMAGE_TEXT_PRESETS } from "../../lib/image-tools";

import { TEXT_COLORS, TEXT_LINE_HEIGHT, hexToRgba, textStrokeShadow } from "../../lib/text-style";
import { type CanvasNode } from "../../lib/types";
import { OverlayShapeSvg } from "../canvas/OverlaySvg";
import { DialogHeader, DialogPanel, DialogShell, Spinner } from "../ui";
import { LayerSwatches } from "./LayersPanel";
import { Bold, Crop, Eraser, Paintbrush, PenLine, Sparkles, Trash2, Type } from "lucide-react";
import { useImageEditor } from "../../hooks/useImageEditor";
export { CutoutSlider } from "./CutoutSlider";
export type { BrushStroke } from "../../hooks/useImageEditor";

export interface ImageEditorProps {
  node: CanvasNode;
  locked: boolean;
  initialTab?: "crop" | "upscale" | "annotate" | "text" | "paint" | "inpaint";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSelectNode: (id: number) => void;
}

export function ImageEditor(props: ImageEditorProps) {
  const {
    node, tab, setTab, upscaleOnly, img, loadError, stageRef, crop, setCrop, aspect, setAspect, busy,
    annotations, setAnnotations, draft, strokes, setStrokes, brushColor, setBrushColor, brushSize,
    setBrushSize, brushErase, setBrushErase, maskStrokes, setMaskStrokes, inpaintText, setInpaintText,
    inpaintError, setInpaintError, textLayers, setTextLayers, shapeLayers, setShapeLayers,
    selectedShapeId, setSelectedShapeId, shapeDragRef, selectedLayerId, setSelectedLayerId,
    layerDragRef, selectedLayer, patchLayer, iw, ih, rect, toFraction, onStagePointerDown,
    onStagePointerMove, onStagePointerUp, tabLabel, applyImage, saveAnnotations,
  } = useImageEditor(props);
  const tabs = [
    ["crop", "裁剪", Crop],
    ["text", "文字", Type],
    ["paint", "涂抹", Paintbrush],
    ["inpaint", "重绘", Sparkles],
    ["annotate", "圈注", PenLine],
  ] as const;

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={`${upscaleOnly ? "超清" : "编辑图片"}：${node.title || "未命名"}`} size="xl" scroll maxHeight="92%">
        <DialogHeader
          title={`${upscaleOnly ? "超清" : "编辑图片"} · ${node.title || "未命名"}`}
          subtitle={`${img ? `${iw} × ${ih}${upscaleOnly ? ` → ${Math.min(4096, iw * 2)} × ${Math.min(4096, ih * 2)}` : ""}` : loadError ? "图片加载失败，关掉重试" : "图片加载中…"}${props.locked ? " · 已锁定，只能存为新卡" : ""}`}
          onClose={props.onClose}
          closeLabel={upscaleOnly ? "关闭超清" : "关闭图片编辑"}
        />

        {!upscaleOnly && (
        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="图片编辑工具">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-label={label}
              onClick={() => setTab(key)}
              className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[13px] font-medium ${
                tab === key
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        )}

        <div
          ref={stageRef}
          className="relative mt-3 h-[50vh] overflow-hidden rounded-2xl sm:h-[54vh]"
          style={{
            background:
              "repeating-conic-gradient(var(--surface-2) 0% 25%, var(--surface) 0% 50%) 0 0 / 20px 20px",
          }}
        >
          {img && (
            <>
              <img
                src={img.src}
                alt={`${node.title || "图片"}编辑预览`}
                draggable={false}
                className="absolute"
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                }} loading="lazy" decoding="async" />
              <div
                aria-label={
                  tab === "crop"
                    ? "裁剪区域，拖动移动，拖右下角缩放"
                    : tab === "annotate"
                      ? "在图片上拖动画圈标注"
                      : tab === "text"
                        ? "点图片任意位置加文字，拖动文字移动"
                        : tab === "paint"
                          ? "在图片上涂抹画笔"
                          : tab === "inpaint"
                            ? "涂抹要局部重绘的区域"
                            : "图片预览"
                }
                className="no-touch-action absolute"
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                  cursor:
                    tab === "crop" || tab === "annotate" || tab === "text" || tab === "paint" || tab === "inpaint"
                      ? "crosshair"
                      : "default",
                }}
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerUp}
              >

        {(tab === "paint" || tab === "inpaint") && (
          <div className="mt-3 space-y-2.5">
            {tab === "inpaint" && (
              <input
                aria-label="局部重绘要求"
                value={inpaintText}
                onChange={(e) => { setInpaintText(e.target.value); setInpaintError(""); }}
                placeholder="涂抹区域要变成什么，如：换成一顶红色帽子"
                className="w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
              />
            )}
            {tab === "inpaint" && inpaintError && (
              <p role="alert" className="text-xs font-medium text-[var(--danger)]">{inpaintError}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {tab === "paint" && TEXT_COLORS.map((hex) => (
                <button key={hex} type="button" aria-label={`画笔颜色 ${hex}`} aria-pressed={brushColor === hex && !brushErase}
                  onClick={() => { setBrushColor(hex); setBrushErase(false); }}
                  className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                  style={{ background: hex, borderColor: brushColor === hex && !brushErase ? "var(--text)" : "var(--border)" }} />
              ))}
              {tab === "paint" && (
                <button type="button" aria-label="橡皮擦涂抹" aria-pressed={brushErase} onClick={() => setBrushErase((v) => !v)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium ${brushErase ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}>
                  <Eraser size={14} /> 橡皮
                </button>
              )}
              <button type="button" aria-label="撤销最后一笔" disabled={(tab === "paint" ? strokes : maskStrokes).length === 0}
                onClick={() => tab === "paint" ? setStrokes((prev) => prev.slice(0, -1)) : setMaskStrokes((prev) => prev.slice(0, -1))}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium disabled:opacity-40">撤销一笔</button>
              <button type="button" aria-label="清空全部涂抹" disabled={(tab === "paint" ? strokes : maskStrokes).length === 0}
                onClick={() => tab === "paint" ? setStrokes([]) : setMaskStrokes([])}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium disabled:opacity-40">清空</button>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">笔粗细</span>
              <input type="range" aria-label="画笔粗细" min={0.008} max={0.12} step={0.004} value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))} className="min-w-0 flex-1" />
            </label>
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              {tab === "paint" ? "在图上直接涂抹，应用后烧进图片（原图留在生成历史/回收站可找回时请先存新卡）。" : "先涂抹要改的区域，再写要求点应用：AI 带原图参考生成，只把涂抹区域换掉，其余像素不动。"}
            </p>
          </div>
        )}

        {tab === "crop" && (
                  <div
                    aria-hidden="true"
                    className="absolute border-2 border-[var(--accent)]"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                      boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)",
                    }}
                  >
                    <span className="absolute -bottom-2 -right-2 h-5 w-5 rounded-full border-2 border-white bg-[var(--accent)]" />
                  </div>
                )}
                {tab === "text" &&
                  shapeLayers
                    .filter((l) => !l.hidden)
                    .map((layer) => (
                      <div
                        key={layer.id}
                        role="button"
                        aria-label={`图形层「${layer.name}」，拖动移动`}
                        tabIndex={0}
                        className="no-touch-action absolute cursor-move"
                        style={{
                          left: `${layer.x * 100}%`,
                          top: `${layer.y * 100}%`,
                          width: `${layer.w * 100}%`,
                          height: `${layer.h * 100}%`,
                          transform: "translate(-50%, -50%)",
                          opacity: layer.opacity,
                          outline:
                            layer.id === selectedShapeId
                              ? "1.5px dashed var(--accent)"
                              : "none",
                          outlineOffset: 3,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedShapeId(layer.id);
                          setSelectedLayerId(null);
                          const { fx, fy } = toFraction(e);
                          shapeDragRef.current = {
                            id: layer.id,
                            dx: layer.x - fx,
                            dy: layer.y - fy,
                          };
                          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          const drag = shapeDragRef.current;
                          if (!drag || drag.id !== layer.id) return;
                          const { fx, fy } = toFraction(e);
                          setShapeLayers((prev) =>
                            prev.map((l) =>
                              l.id === layer.id
                                ? { ...l, x: clamp(fx + drag.dx, 0, 1), y: clamp(fy + drag.dy, 0, 1) }
                                : l,
                            ),
                          );
                        }}
                        onPointerUp={() => { shapeDragRef.current = null; }}
                        onPointerCancel={() => { shapeDragRef.current = null; }}
                      >
                        <OverlayShapeSvg layer={layer} wPx={layer.w * rect.w} hPx={layer.h * rect.h} />
                      </div>
                    ))}
                {tab === "text" &&
                  textLayers.map((layer) => {
                    const fontPx = Math.max(10, layer.size * rect.w);
                    return (
                      <div
                        key={layer.id}
                        role="button"
                        aria-label={`文字「${layer.text || "空"}」，拖动移动`}
                        tabIndex={0}
                        className="no-touch-action absolute cursor-move whitespace-pre-wrap break-words"
                        style={{
                          left: `${layer.x * 100}%`,
                          top: `${layer.y * 100}%`,
                          transform:
                            layer.align === "left"
                              ? "translate(0, -50%)"
                              : layer.align === "right"
                                ? "translate(-100%, -50%)"
                                : "translate(-50%, -50%)",
                          maxWidth: "92%",
                          padding: layer.bg
                            ? `${fontPx * 0.28}px ${fontPx * 0.45}px`
                            : 0,
                          borderRadius: fontPx * 0.32,
                          background: layer.bg
                            ? hexToRgba(
                                layer.bg,
                                layer.bg === "#f96302" ? 0.92 : 0.55,
                              )
                            : "transparent",
                          color: layer.color,
                          fontSize: fontPx,
                          fontFamily: fontPresetOf(layer.font).family,
                          fontWeight: layer.bold ? 700 : 400,
                          lineHeight: TEXT_LINE_HEIGHT,
                          textAlign: layer.align,
                          textShadow: layer.stroke
                            ? textStrokeShadow(layer.color, fontPx)
                            : undefined,
                          outline:
                            layer.id === selectedLayerId
                              ? "1.5px dashed var(--accent)"
                              : "none",
                          outlineOffset: 3,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedLayerId(layer.id);
                          const { fx, fy } = toFraction(e);
                          layerDragRef.current = {
                            id: layer.id,
                            dx: layer.x - fx,
                            dy: layer.y - fy,
                          };
                          (e.currentTarget as HTMLDivElement).setPointerCapture(
                            e.pointerId,
                          );
                        }}
                        onPointerMove={(e) => {
                          const drag = layerDragRef.current;
                          if (!drag || drag.id !== layer.id) return;
                          const { fx, fy } = toFraction(e);
                          patchLayer(layer.id, {
                            x: clamp(fx + drag.dx, 0, 1),
                            y: clamp(fy + drag.dy, 0, 1),
                          });
                        }}
                        onPointerUp={() => {
                          layerDragRef.current = null;
                        }}
                        onPointerCancel={() => {
                          layerDragRef.current = null;
                        }}
                      >
                        {layer.text || "输入文字"}
                      </div>
                    );
                  })}
                {(tab === "paint" || tab === "inpaint") && (
                  <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {(tab === "paint" ? strokes : maskStrokes).map((stroke, i) => (
                      <polyline
                        key={i}
                        points={stroke.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(" ")}
                        fill="none"
                        stroke={tab === "inpaint" ? "rgba(249,99,2,0.55)" : stroke.erase ? "rgba(255,255,255,0.6)" : stroke.color}
                        strokeWidth={Math.max(0.6, stroke.size * 100)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        style={{ strokeWidth: Math.max(2, stroke.size * rect.w) }}
                      />
                    ))}
                  </svg>
                )}
                {tab === "annotate" &&
                  [...annotations, ...(draft ? [draft] : [])].map((a, i) => (
                    <div
                      key={i}
                      aria-hidden="true"
                      className="absolute rounded-[50%] border-2 border-rose-500"
                      style={{
                        left: `${a.x * 100}%`,
                        top: `${a.y * 100}%`,
                        width: `${a.w * 100}%`,
                        height: `${a.h * 100}%`,
                        boxShadow: "0 0 0 1.5px rgba(255,255,255,0.85)",
                      }}
                    >
                      <span className="absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[11px] font-semibold text-white">
                        {i + 1}
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}
          {!img && (
            <p className="flex h-full items-center justify-center gap-2 text-sm text-[var(--dim)]">
              {loadError ? (
                "图片加载失败"
              ) : (
                <>
                  <Spinner size={16} /> 加载图片中…
                </>
              )}
            </p>
          )}
        </div>

        {tab === "text" && (
          <div className="mt-3">
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--dim)]">添加图形层</span>
              {SHAPE_TYPES.slice(0, 4).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-label={`添加${t.label}图形层`}
                  onClick={() => {
                    if (shapeLayers.length + textLayers.length >= MAX_OVERLAY_LAYERS) {
                      props.showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层`);
                      return;
                    }
                    const layer = {
                      ...newOverlayLayer("shape", shapeLayers.length + textLayers.length),
                      shapeType: t.key,
                    };
                    setShapeLayers((prev) => [...prev, layer]);
                    setSelectedShapeId(layer.id);
                    setSelectedLayerId(null);
                  }}
                  className="flex h-8 items-center rounded-full bg-[var(--surface-2)] px-2.5 text-xs font-medium"
                >
                  {t.label}
                </button>
              ))}
            </div>
            {selectedShapeId && shapeLayers.some((l) => l.id === selectedShapeId) && (
              <div className="mb-2.5 space-y-2">
                <p className="text-xs font-medium text-[var(--dim)]">图形填充颜色（拖动图形移动位置）</p>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <LayerSwatches
                      label="图形层填充颜色"
                      value={shapeLayers.find((l) => l.id === selectedShapeId)?.fill ?? ""}
                      noneLabel="无填充"
                      onPick={(color) =>
                        setShapeLayers((prev) =>
                          prev.map((l) => (l.id === selectedShapeId ? { ...l, fill: color } : l)),
                        )
                      }
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="删除这个图形层"
                    onClick={() => {
                      setShapeLayers((prev) => prev.filter((l) => l.id !== selectedShapeId));
                      setSelectedShapeId(null);
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            )}
            {!selectedLayer ? (
              <p className="text-xs text-[var(--dim)]">
                点图片任意位置加字，拖动文字或图形移动位置。保存后是独立图层，不烧进原图，导出时自动合并。
              </p>
            ) : (
              <>
                <div className="flex items-start gap-1.5">
                  <textarea
                    aria-label="图片文字内容"
                    rows={2}
                    value={selectedLayer.text}
                    placeholder="输入文字，支持换行"
                    onChange={(e) =>
                      patchLayer(selectedLayer.id, { text: e.target.value })
                    }
                    className="min-w-0 flex-1 resize-none rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                  />
                  <button
                    type="button"
                    aria-label="删除这段文字"
                    onClick={() => {
                      setTextLayers((prev) =>
                        prev.filter((l) => l.id !== selectedLayer.id),
                      );
                      setSelectedLayerId(null);
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {IMAGE_TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      aria-label={`套用${preset.label}预设`}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { ...preset.style })
                      }
                      className="rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-[13px] font-medium"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
                  <button
                    type="button"
                    aria-label={selectedLayer.bold ? "取消加粗" : "加粗"}
                    aria-pressed={selectedLayer.bold}
                    onClick={() =>
                      patchLayer(selectedLayer.id, {
                        bold: !selectedLayer.bold,
                      })
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      selectedLayer.bold
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <Bold size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={selectedLayer.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={selectedLayer.stroke}
                    onClick={() =>
                      patchLayer(selectedLayer.id, {
                        stroke: !selectedLayer.stroke,
                      })
                    }
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                      selectedLayer.stroke
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    描边
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    大小
                  </span>
                  <input
                    type="range"
                    aria-label="文字大小"
                    min={0.02}
                    max={0.18}
                    step={0.002}
                    value={selectedLayer.size}
                    onChange={(e) =>
                      patchLayer(selectedLayer.id, {
                        size: Number(e.target.value),
                      })
                    }
                    className="min-w-0 flex-1"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="文字字体">
                  {FONT_PRESETS.map((f) => (
                    <button key={f.key} type="button" aria-label={`字体：${f.label}`} aria-pressed={(selectedLayer.font ?? "sans") === f.key}
                      onClick={() => patchLayer(selectedLayer.id, { font: f.key })}
                      className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${(selectedLayer.font ?? "sans") === f.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                      style={{ fontFamily: f.family }}>{f.label}</button>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">弯曲</span>
                  <input type="range" aria-label="文字弯曲程度" min={-100} max={100} step={5} value={selectedLayer.curve ?? 0}
                    onChange={(e) => patchLayer(selectedLayer.id, { curve: Number(e.target.value) })} className="min-w-0 flex-1" />
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    颜色
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`文字颜色 ${hex}`}
                        aria-pressed={selectedLayer.color === hex}
                        onClick={() =>
                          patchLayer(selectedLayer.id, { color: hex })
                        }
                        className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                        style={{
                          background: hex,
                          borderColor:
                            selectedLayer.color === hex
                              ? "var(--text)"
                              : "var(--border)",
                        }}
                      />
                    ))}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义文字颜色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义文字颜色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={selectedLayer.color}
                        onChange={(e) =>
                          patchLayer(selectedLayer.id, {
                            color: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    背景
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="无背景"
                      aria-pressed={!selectedLayer.bg}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { bg: "" })
                      }
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{
                        background:
                          "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                        borderColor: !selectedLayer.bg
                          ? "var(--text)"
                          : "var(--border)",
                      }}
                    />
                    {TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`背景色 ${hex}`}
                        aria-pressed={selectedLayer.bg === hex}
                        onClick={() =>
                          patchLayer(selectedLayer.id, { bg: hex })
                        }
                        className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                        style={{
                          background: hex,
                          borderColor:
                            selectedLayer.bg === hex
                              ? "var(--text)"
                              : "var(--border)",
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === "crop" && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--dim)]">比例</span>
            {(
              [
                [null, "自由"],
                [1, "1:1"],
                [0.75, "3:4"],
                [4 / 3, "4:3"],
                [16 / 9, "16:9"],
              ] as [number | null, string][]
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-label={`裁剪比例 ${label}`}
                aria-pressed={aspect === value}
                onClick={() => {
                  setAspect(value);
                  if (value && iw > 0 && ih > 0) {
                    setCrop((c) => ({
                      ...c,
                      h: clamp((c.w * iw) / (value * ih), 0.03, 1 - c.y),
                    }));
                  }
                }}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${
                  aspect === value
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}


        {tab === "annotate" && (
          <div className="mt-3">
            {annotations.length === 0 ? (
              <p className="text-xs text-[var(--dim)]">
                在图上拖一圈，再写意见。
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {annotations.map((a, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 text-[11px] font-semibold text-white">
                      {i + 1}
                    </span>
                    <input
                      aria-label={`标注 ${i + 1} 的意见`}
                      className="min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                      value={a.note}
                      placeholder="这里要改什么，如：手太长了，改短"
                      onChange={(e) =>
                        setAnnotations((prev) =>
                          prev.map((x, j) =>
                            j === i ? { ...x, note: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label={`删除标注 ${i + 1}`}
                      onClick={() =>
                        setAnnotations((prev) =>
                          prev.filter((_, j) => j !== i),
                        )
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {tab === "annotate" ? (
            <>
              <button
                type="button"
                aria-label="应用标注"
                disabled={busy || !img}
                onClick={() => void saveAnnotations(false)}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {busy ? "保存中…" : "应用"}
              </button>
              <button
                type="button"
                aria-label="保存标注并生成批注卡"
                disabled={busy || !img || annotations.length === 0}
                onClick={() => void saveAnnotations(true)}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                生成批注卡
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={tab === "text" ? "保存文字和图形图层到本卡" : `应用${tabLabel}到本卡`}
                disabled={!img || busy || props.locked}
                title={props.locked ? "已锁定，先解锁或存为新卡" : undefined}
                onClick={() => void applyImage("self")}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {busy ? "保存中…" : props.locked ? "已锁定" : tab === "text" ? "保存图层" : "应用"}
              </button>
              <button
                type="button"
                aria-label="把编辑结果存为新卡"
                disabled={!img || busy}
                onClick={() => void applyImage("new")}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                存为新卡
              </button>
            </>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}

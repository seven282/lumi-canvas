// Layer editor (v1.3.9 review split): per-layer controls inside the
// layers panel, split verbatim out of LayersPanel.tsx so every
// source file stays under the 700-line cap.
import { BLEND_MODES, type CardLayer, FONT_PRESETS, SHAPE_TYPES, builtinStateOf, contrastRatio, hasCardImage, shapeStyleOf } from "../../lib/core";
import { primaryTextFieldOf } from "../../lib/node-utils";
import { type CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { FIELDS } from "../../lib/fields";
import { LayerSwatches } from "./LayerSwatches";
import { AlignCenter, AlignLeft, AlignRight, Bold, Copy, ScissorsLineDashed, Trash2, Type, Upload } from "lucide-react";
import type { LayersPanelProps } from "./LayersPanel";

export function LayerEditor(props: {
  layer: CardLayer;
  card: CanvasNode | null;
  readOnly: boolean;
  inputCls: string;
  chipBtn: (active: boolean) => string;
  setLayerOpacity: (layer: CardLayer, opacity: number) => void;
  onPatchBuiltin: LayersPanelProps["onPatchBuiltin"];
  onPatchOverlay: LayersPanelProps["onPatchOverlay"];
  onDeleteOverlay: LayersPanelProps["onDeleteOverlay"];
  onDuplicateOverlay: LayersPanelProps["onDuplicateOverlay"];
  onSaveCardText: LayersPanelProps["onSaveCardText"];
  onPickImage: LayersPanelProps["onPickImage"];
  onCutout: LayersPanelProps["onCutout"];
  onEditImageText: LayersPanelProps["onEditImageText"];
}) {
  const { layer, card, inputCls, chipBtn, setLayerOpacity } = props;
  if (!card) return null;
  const locked = layer.locked || props.readOnly;
  const ov = layer.overlay;
  return (
    <div className="space-y-2.5 px-3 pb-3 pt-1">
      <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
        <span className="w-14 shrink-0">透明度 {Math.round(layer.opacity * 100)}%</span>
        <input
          type="range"
          aria-label={`图层「${layer.name}」透明度`}
          min={5}
          max={100}
          step={1}
          value={Math.round(layer.opacity * 100)}
          disabled={locked}
          onChange={(e) => setLayerOpacity(layer, Number(e.target.value) / 100)}
          className="min-w-0 flex-1"
        />
      </label>
      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-[var(--dim)]">
          <span className="shrink-0">混合模式</span>
          <select
            aria-label={`图层「${layer.name}」混合模式`}
            value={layer.blend}
            disabled={locked}
            onChange={(e) => {
              if (layer.builtin) props.onPatchBuiltin(card, layer.id, { blend: e.target.value });
              else props.onPatchOverlay(card, layer.id, { blend: e.target.value });
            }}
            className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
          >
            {BLEND_MODES.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
        <span className="w-14 shrink-0">阴影 {Math.round(layer.shadow)}px</span>
        <input
          type="range"
          aria-label={`图层「${layer.name}」阴影`}
          min={0}
          max={32}
          step={1}
          value={Math.round(layer.shadow)}
          disabled={locked}
          onChange={(e) => {
            const shadow = Number(e.target.value);
            if (layer.builtin) props.onPatchBuiltin(card, layer.id, { shadow });
            else props.onPatchOverlay(card, layer.id, { shadow });
          }}
          className="min-w-0 flex-1"
        />
      </label>
      {layer.locked && (
        <p className="text-xs text-[var(--dim)]">这一层已锁定，点锁图标解锁后才能改。</p>
      )}

      {layer.id === "background" && (
        <>
          <p className="text-xs font-medium text-[var(--dim)]">背景颜色</p>
          <LayerSwatches
            label="背景颜色"
            value={card.data.cardBg ?? ""}
            disabled={locked}
            noneLabel="默认"
            onPick={(color) => props.onSaveCardText(card, { cardBg: color })}
          />
        </>
      )}

      {layer.id === "image" && (
        <div className="space-y-2">
          {hasCardImage(card) ? (
            <SafeImage src={card.thumbUrl ?? card.imageUrl ?? ""} alt="" compact className="h-20 w-full rounded-xl bg-[var(--surface-2)] object-contain" />
          ) : (
            <p className="text-xs text-[var(--dim)]">这张卡还没有图片。</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-label={hasCardImage(card) ? "替换这张卡的图片" : "上传图片到这张卡"} disabled={locked} onClick={() => props.onPickImage(card)} className={chipBtn(false)}>
              <Upload size={13} /> {hasCardImage(card) ? "换图" : "上传图片"}
            </button>
            {hasCardImage(card) && (
              <>
                <button type="button" aria-label="抠图导出透明 PNG" disabled={props.readOnly} onClick={() => props.onCutout(card)} className={chipBtn(false)}>
                  <ScissorsLineDashed size={13} /> 抠图
                </button>
                <button type="button" aria-label="在图片上加文字或图形图层" disabled={locked} onClick={() => props.onEditImageText(card)} className={chipBtn(false)}>
                  <Type size={13} /> 加字 / 图形
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {layer.id === "text" && layer.builtin && (
        <div className="space-y-2">
          {card.kind !== "text" && card.kind !== "shape" && (
            <input
              key={`${card.id}-title-${card.title}`}
              aria-label="卡片标题（文字层）"
              defaultValue={card.title}
              placeholder="卡片标题"
              disabled={locked}
              {...FIELDS.updateNode.title}
              onBlur={(e) => {
                const title = e.target.value.trim();
                if (title && title !== card.title) props.onSaveCardText(card, {}, title);
              }}
              className={inputCls}
            />
          )}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--dim)]">
              {primaryTextFieldOf(card.kind).label}
            </span>
            <textarea
              key={`${card.id}-text-${card.data[primaryTextFieldOf(card.kind).key] ?? ""}`}
              aria-label={`${primaryTextFieldOf(card.kind).label}（文字层）`}
              defaultValue={card.data[primaryTextFieldOf(card.kind).key] ?? ""}
              placeholder="直接在这里改文字，失焦保存"
              rows={3}
              disabled={locked}
              onBlur={(e) => {
                const key = primaryTextFieldOf(card.kind).key;
                if (e.target.value !== (card.data[key] ?? "")) {
                  props.onSaveCardText(card, { [key]: e.target.value });
                }
              }}
              className={`${inputCls} resize-none`}
            />
          </label>
        </div>
      )}

      {layer.id === "shape" && layer.builtin && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="图形类型">
            {SHAPE_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-label={`图形类型：${t.label}`}
                aria-pressed={shapeStyleOf(card.data).shapeType === t.key}
                disabled={locked}
                onClick={() => props.onSaveCardText(card, { shapeType: t.key })}
                className={chipBtn(shapeStyleOf(card.data).shapeType === t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs font-medium text-[var(--dim)]">填充颜色</p>
          <LayerSwatches
            label="图形填充颜色"
            value={card.data.fill ?? ""}
            disabled={locked}
            noneLabel="无填充"
            onPick={(color) => props.onSaveCardText(card, { fill: color })}
          />
        </div>
      )}

      {layer.id === "stroke" && layer.builtin && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
          {card.kind === "shape" ? (
            <>
              <LayerSwatches
                label="描边颜色"
                value={card.data.stroke ?? ""}
                disabled={locked}
                noneLabel="无描边"
                onPick={(color) => props.onSaveCardText(card, { stroke: color })}
              />
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
                <span className="w-14 shrink-0">描边宽 {shapeStyleOf(card.data).strokeWidth}px</span>
                <input
                  type="range"
                  aria-label="描边宽度"
                  min={0}
                  max={16}
                  step={1}
                  value={shapeStyleOf(card.data).strokeWidth}
                  disabled={locked}
                  onChange={(e) => props.onSaveCardText(card, { strokeWidth: e.target.value })}
                  className="min-w-0 flex-1"
                />
              </label>
            </>
          ) : (
            <>
              <LayerSwatches
                label="描边颜色"
                value={builtinStateOf(card, "stroke").color ?? ""}
                disabled={locked}
                noneLabel="默认"
                onPick={(color) => props.onPatchBuiltin(card, "stroke", { color })}
              />
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
                <span className="w-14 shrink-0">描边宽 {builtinStateOf(card, "stroke").width ?? (card.kind === "frame" ? 1.6 : 1)}px</span>
                <input
                  type="range"
                  aria-label="描边宽度"
                  min={0}
                  max={6}
                  step={0.5}
                  value={builtinStateOf(card, "stroke").width ?? (card.kind === "frame" ? 1.6 : 1)}
                  disabled={locked}
                  onChange={(e) => props.onPatchBuiltin(card, "stroke", { width: Number(e.target.value) })}
                  className="min-w-0 flex-1"
                />
              </label>
            </>
          )}
        </div>
      )}

      {ov && ov.type === "text" && (
        <div className="space-y-2">
          <textarea
            key={`${card.id}-${ov.id}-${ov.text}`}
            aria-label={`文字层「${ov.name}」内容`}
            defaultValue={ov.text}
            placeholder="输入文字，支持换行"
            rows={2}
            disabled={locked}
            onBlur={(e) => {
              if (e.target.value !== ov.text) {
                props.onPatchOverlay(card, ov.id, { text: e.target.value });
              }
            }}
            className={`${inputCls} resize-none`}
          />
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="w-14 shrink-0">字号</span>
            <input
              type="range"
              aria-label="文字层字号"
              min={3}
              max={20}
              step={0.5}
              value={Math.round(ov.size * 1000) / 10}
              disabled={locked}
              onChange={(e) => props.onPatchOverlay(card, ov.id, { size: Number(e.target.value) / 100 })}
              className="min-w-0 flex-1"
            />
          </label>
          <p className="text-xs font-medium text-[var(--dim)]">文字颜色</p>
          <LayerSwatches
            label="文字颜色"
            value={ov.color}
            disabled={locked}
            onPick={(color) => props.onPatchOverlay(card, ov.id, { color })}
          />
          {ov.bg && contrastRatio(ov.color, ov.bg) < 3 && (
            <p className="rounded-xl bg-[var(--warning-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--warning)]">
              文字和背景对比度只有 {contrastRatio(ov.color, ov.bg).toFixed(1)}:1，看着费劲，建议换深一点或浅一点的颜色。
            </p>
          )}
          <p className="text-xs font-medium text-[var(--dim)]">文字背景</p>
          <LayerSwatches
            label="文字背景"
            value={ov.bg}
            disabled={locked}
            noneLabel="无背景"
            onPick={(color) => props.onPatchOverlay(card, ov.id, { bg: color })}
          />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-label="文字层加粗" aria-pressed={ov.bold} disabled={locked} onClick={() => props.onPatchOverlay(card, ov.id, { bold: !ov.bold })} className={chipBtn(ov.bold)}>
              <Bold size={13} /> 加粗
            </button>
            <button type="button" aria-label="文字层描边" aria-pressed={ov.textStroke} disabled={locked} onClick={() => props.onPatchOverlay(card, ov.id, { textStroke: !ov.textStroke })} className={chipBtn(ov.textStroke)}>
              描边
            </button>
            {(
              [
                ["left", "左对齐", <AlignLeft key="l" size={13} />],
                ["center", "居中", <AlignCenter key="c" size={13} />],
                ["right", "右对齐", <AlignRight key="r" size={13} />],
              ] as const
            ).map(([align, label, icon]) => (
              <button
                key={align}
                type="button"
                aria-label={`文字层${label}`}
                aria-pressed={ov.align === align}
                disabled={locked}
                onClick={() => props.onPatchOverlay(card, ov.id, { align })}
                className={chipBtn(ov.align === align)}
              >
                {icon} {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="文字字体">
            {FONT_PRESETS.map((f) => (
              <button key={f.key} type="button" aria-label={`字体：${f.label}`} aria-pressed={ov.font === f.key} disabled={locked}
                onClick={() => props.onPatchOverlay(card, ov.id, { font: f.key })}
                className={chipBtn(ov.font === f.key)} style={{ fontFamily: f.family }}>
                {f.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="w-14 shrink-0">弯曲 {Math.round(ov.curve)}</span>
            <input type="range" aria-label="文字弯曲程度" min={-100} max={100} step={5} value={Math.round(ov.curve)} disabled={locked}
              onChange={(e) => props.onPatchOverlay(card, ov.id, { curve: Number(e.target.value) })} className="min-w-0 flex-1" />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="w-14 shrink-0">描边宽 {ov.strokeTextWidth}px</span>
            <input type="range" aria-label="文字描边宽度" min={0} max={12} step={0.5} value={ov.strokeTextWidth} disabled={locked}
              onChange={(e) => props.onPatchOverlay(card, ov.id, { strokeTextWidth: Number(e.target.value) })} className="min-w-0 flex-1" />
          </label>
          <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
          <LayerSwatches
            label="文字描边颜色"
            value={ov.strokeTextColor}
            disabled={locked}
            noneLabel="自动"
            onPick={(color) => props.onPatchOverlay(card, ov.id, { strokeTextColor: color })}
          />
          <p className="text-xs text-[var(--dim)]">在卡片上拖动这段文字移动位置；导出图片时自动合并，不烧进原图。</p>
        </div>
      )}

      {ov && ov.type === "shape" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="图形层类型">
            {SHAPE_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-label={`图形层类型：${t.label}`}
                aria-pressed={ov.shapeType === t.key}
                disabled={locked}
                onClick={() => props.onPatchOverlay(card, ov.id, { shapeType: t.key })}
                className={chipBtn(ov.shapeType === t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs font-medium text-[var(--dim)]">填充颜色</p>
          <LayerSwatches
            label="图形层填充颜色"
            value={ov.fill}
            disabled={locked}
            noneLabel="无填充"
            onPick={(color) => props.onPatchOverlay(card, ov.id, { fill: color })}
          />
          <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
          <LayerSwatches
            label="图形层描边颜色"
            value={ov.strokeColor}
            disabled={locked}
            noneLabel="无描边"
            onPick={(color) => props.onPatchOverlay(card, ov.id, { strokeColor: color })}
          />
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="w-14 shrink-0">宽度 {Math.round(ov.w * 100)}%</span>
            <input type="range" aria-label="图形层宽度" min={8} max={110} step={1} value={Math.round(ov.w * 100)} disabled={locked} onChange={(e) => props.onPatchOverlay(card, ov.id, { w: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="w-14 shrink-0">高度 {Math.round(ov.h * 100)}%</span>
            <input type="range" aria-label="图形层高度" min={5} max={110} step={1} value={Math.round(ov.h * 100)} disabled={locked} onChange={(e) => props.onPatchOverlay(card, ov.id, { h: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
          </label>
          <p className="text-xs text-[var(--dim)]">在卡片上拖动图形移动，拖右下角缩放；导出时自动合并。</p>
        </div>
      )}

      {ov && (
        <div className="flex gap-1.5">
          <button type="button" aria-label={`复制图层「${ov.name}」`} disabled={props.readOnly} onClick={() => props.onDuplicateOverlay(card, ov.id)} className={chipBtn(false)}>
            <Copy size={13} /> 复制图层
          </button>
          <button
            type="button"
            aria-label={`删除图层「${ov.name}」`}
            disabled={locked}
            onClick={() => props.onDeleteOverlay(card, ov.id)}
            className="flex h-8 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2.5 text-xs font-medium text-[var(--danger)] disabled:opacity-40"
          >
            <Trash2 size={13} /> 删除图层
          </button>
        </div>
      )}
    </div>
  );
}

// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { BLEND_MODES, type BuiltinLayerState, type CardLayer, type CardLayerType, FONT_PRESETS, MAX_OVERLAY_LAYERS, type OverlayLayer, SHAPE_TYPES, builtinStateOf, contrastRatio, hasCardImage, parseOverlayLayers, shapeStyleOf, cardLayersOf } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, isHidden, isLayerLocked, isPinned, primaryTextFieldOf } from "../../lib/node-utils";

import { tintOf } from "../../lib/tokens";
import { type CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { ChevronUpIcon } from "./TimelinePanel";
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, Copy, Eye, EyeOff, GripVertical, Image as ImageIcon, Layers, Lock, LockOpen, Paintbrush, Plus, ScissorsLineDashed, Shapes, Square, Trash2, Type, Upload, X } from "lucide-react";
import { useEffect, useState } from "react";
import { TEXT_COLORS } from "../../lib/text-style";
import { FIELDS } from "../../lib/fields";

/** Colour swatches for layer editors (background / text / fill /
 *  stroke), with a custom colour picker and an optional 无/默认. */
export function LayerSwatches(props: {
  label: string;
  value: string;
  disabled?: boolean;
  noneLabel?: string;
  onPick: (color: string) => void;
}) {
  const colors = ["#ffffff", "#17171a", ...TEXT_COLORS.filter((c) => c !== "#ffffff" && c !== "#17171a")];
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={props.label}>
      {props.noneLabel && (
        <button
          type="button"
          aria-label={`${props.label}：${props.noneLabel}`}
          aria-pressed={props.value === ""}
          disabled={props.disabled}
          onClick={() => props.onPick("")}
          className={`flex h-7 items-center rounded-full px-2.5 text-xs font-medium disabled:opacity-40 ${props.value === "" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
        >
          {props.noneLabel}
        </button>
      )}
      {colors.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={`${props.label} ${hex}`}
          aria-pressed={props.value.toLowerCase() === hex}
          disabled={props.disabled}
          onClick={() => props.onPick(hex)}
          className="h-7 w-7 shrink-0 rounded-full border-2 disabled:opacity-40"
          style={{
            background: hex,
            borderColor: props.value.toLowerCase() === hex ? "var(--selection)" : "var(--border)",
          }}
        />
      ))}
      <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[var(--border)] text-[var(--dim)]" title="自定义颜色">
        <Paintbrush size={13} aria-hidden="true" />
        <input
          type="color"
          aria-label={`${props.label}：自定义颜色`}
          disabled={props.disabled}
          value={/^#[0-9a-f]{6}$/i.test(props.value) ? props.value : "#f96302"}
          onChange={(e) => props.onPick(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export const LAYER_TYPE_LABEL: Record<CardLayerType, string> = {
  background: "背景层",
  image: "图片层",
  text: "文字层",
  shape: "图形层",
  stroke: "描边层",
};

export function layerTypeIcon(type: CardLayerType) {
  switch (type) {
    case "background": return <Square size={15} fill="currentColor" />;
    case "image": return <ImageIcon size={15} />;
    case "text": return <Type size={15} />;
    case "shape": return <Shapes size={15} />;
    case "stroke": return <Square size={15} />;
  }
}

/** Layers panel, two scopes like the big tools:
 *  - one card selected: 图层 = that card's internal stack
 *    （背景 / 图片 / 文字 / 图形 / 描边 + added text/shape layers),
 *    each with show/hide, lock, opacity and drag reorder;
 *  - nothing / many selected: 卡片列表 = canvas card stacking.
 *  A segmented switch keeps both reachable while a card is selected. */
export function LayersPanel(props: {
  nodes: CanvasNode[]; // top-first, for the card list
  selectedId: number | null;
  card: CanvasNode | null; // the single selected card, if any
  activeLayerId: string | null;
  onActiveLayer: (id: string | null) => void;
  onPatchBuiltin: (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => void;
  onPatchOverlay: (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => void;
  onAddOverlay: (node: CanvasNode, type: "text" | "shape") => void;
  onDeleteOverlay: (node: CanvasNode, layerId: string) => void;
  onDuplicateOverlay: (node: CanvasNode, layerId: string) => void;
  onReorderCardLayers: (node: CanvasNode, topFirstIds: string[]) => void;
  onSaveCardText: (node: CanvasNode, dataPatch: Record<string, string>, title?: string) => void;
  onPickImage: (node: CanvasNode) => void;
  onCutout: (node: CanvasNode) => void;
  onEditImageText: (node: CanvasNode) => void;
  readOnly: boolean;
  onSelect: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onToggleLock: (n: CanvasNode) => void;
  onReorder: (topFirst: CanvasNode[]) => void;
  onMove: (n: CanvasNode, dir: -1 | 1) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"card" | "list">("card");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [listDragId, setListDragId] = useState<number | null>(null);
  const [listOverId, setListOverId] = useState<number | null>(null);
  const card = props.card;
  const cardId = card?.id ?? null;
  useEffect(() => {
    setTab(cardId != null ? "card" : "list");
  }, [cardId]);
  const showCard = card != null && tab === "card";
  const layers = card ? [...cardLayersOf(card)].reverse() : []; // top-first
  const overlayCount = card ? parseOverlayLayers(card.data).length : 0;
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)] disabled:opacity-50";
  const chipBtn = (active: boolean) =>
    `flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium disabled:opacity-40 ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`;

  const moveLayerRow = (layer: CardLayer, dir: -1 | 1) => {
    if (!card) return;
    const ids = layers.map((l) => l.id);
    const idx = ids.indexOf(layer.id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    props.onReorderCardLayers(card, next);
  };

  const toggleLayerFlag = (layer: CardLayer, flag: "hidden" | "locked") => {
    if (!card) return;
    if (layer.builtin) props.onPatchBuiltin(card, layer.id, { [flag]: !layer[flag] });
    else props.onPatchOverlay(card, layer.id, { [flag]: !layer[flag] });
  };

  const setLayerOpacity = (layer: CardLayer, opacity: number) => {
    if (!card) return;
    if (layer.builtin) props.onPatchBuiltin(card, layer.id, { opacity });
    else props.onPatchOverlay(card, layer.id, { opacity });
  };

  const renderLayerEditor = (layer: CardLayer) => {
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
  };

  return (
    <aside
      aria-label={showCard ? "卡内图层" : "卡片列表"}
      className="asset-column asset-column-in relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[320px]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 pb-2.5 pt-safe-offset-3">
        <Layers size={16} className="shrink-0 text-[var(--accent)]" />
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">
          {showCard && card ? (
            <>
              图层
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                {card.title || KIND_META[card.kind].label} · {layers.length} 层
              </span>
            </>
          ) : (
            <>
              卡片列表
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">{props.nodes.length} 张卡 · 上面盖下面</span>
            </>
          )}
        </h2>
        <button type="button" aria-label={showCard ? "关闭图层面板" : "关闭卡片列表"} onClick={props.onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]">
          <X size={16} />
        </button>
      </div>

      {card ? (
        <div className="flex gap-1.5 border-b border-[var(--border)] px-3 py-2" role="group" aria-label="图层范围">
          <button type="button" aria-label="看选中卡片内部的图层" aria-pressed={tab === "card"} onClick={() => setTab("card")} className={`flex-1 ${chipBtn(tab === "card")} justify-center`}>
            卡内图层
          </button>
          <button type="button" aria-label="看画布上全部卡片的列表" aria-pressed={tab === "list"} onClick={() => setTab("list")} className={`flex-1 ${chipBtn(tab === "list")} justify-center`}>
            卡片列表
          </button>
        </div>
      ) : (
        <p className="border-b border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
          选中一张卡，这里就显示它内部的背景、图片、文字、图形和描边层；现在是画布全部卡片的叠放顺序。
        </p>
      )}

      {showCard && card ? (
        <>
          <div className="flex gap-1.5 px-3 pt-2.5">
            <button
              type="button"
              aria-label="给这张卡添加文字层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "text")}
              className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)] disabled:opacity-40"
            >
              <Plus size={14} /> 文字层
            </button>
            <button
              type="button"
              aria-label="给这张卡添加图形层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "shape")}
              className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-2 text-[13px] font-semibold disabled:opacity-40"
            >
              <Plus size={14} /> 图形层
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {layers.map((layer, i) => {
              const active = props.activeLayerId === layer.id;
              return (
                <div
                  key={layer.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => { setDragId(layer.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  onDragOver={(e) => { e.preventDefault(); setOverId(layer.id); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!dragId || dragId === layer.id) return;
                    const ids = layers.map((l) => l.id);
                    const from = ids.indexOf(dragId);
                    const to = ids.indexOf(layer.id);
                    if (from < 0 || to < 0) return;
                    const next = [...ids];
                    const [moved] = next.splice(from, 1);
                    if (!moved) return;
                    next.splice(to, 0, moved);
                    props.onReorderCardLayers(card, next);
                    setDragId(null);
                    setOverId(null);
                  }}
                  className={`rounded-xl ${active ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${overId === layer.id && dragId !== layer.id ? "shadow-[inset_0_2px_0_var(--selection)]" : ""} ${dragId === layer.id ? "opacity-50" : ""}`}
                >
                  <div className="flex w-full items-center gap-0.5 pr-1">
                    <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                      <GripVertical size={14} />
                    </span>
                    <button
                      type="button"
                      aria-label={`选中图层「${layer.name}」`}
                      aria-expanded={active}
                      onClick={() => props.onActiveLayer(active ? null : layer.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-1.5 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]" style={{ background: tintOf(card.color, 0.16), color: colorOf(card) }}>
                        {layerTypeIcon(layer.type)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] font-medium ${layer.hidden ? "text-[var(--dim)] line-through" : ""}`}>
                          {layer.name}
                        </span>
                        <span className="block truncate text-[11px] text-[var(--dim)]">
                          {LAYER_TYPE_LABEL[layer.type]}
                          {layer.builtin ? "" : " · 添加层"}
                          {layer.hidden ? " · 已隐藏" : ""}
                          {layer.locked ? " · 已锁定" : ""}
                          {layer.opacity < 1 ? ` · ${Math.round(layer.opacity * 100)}%` : ""}
                        </span>
                      </span>
                    </button>
                    {!props.readOnly && (
                      <>
                        <button type="button" aria-label={`把图层「${layer.name}」上移一层`} title="上移一层" disabled={i === 0} onClick={() => moveLayerRow(layer, -1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30">
                          <ChevronUpIcon />
                        </button>
                        <button type="button" aria-label={`把图层「${layer.name}」下移一层`} title="下移一层" disabled={i === layers.length - 1} onClick={() => moveLayerRow(layer, 1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30">
                          <ChevronDown size={15} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`${layer.locked ? "解锁" : "锁定"}图层「${layer.name}」`}
                      aria-pressed={layer.locked}
                      title={layer.locked ? "解锁这一层" : "锁定这一层，防误改"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "locked")}
                      className={`flex h-8 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-40 ${layer.locked ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                    >
                      {layer.locked ? <Lock size={14} /> : <LockOpen size={14} />}
                    </button>
                    <button
                      type="button"
                      aria-label={`${layer.hidden ? "显示" : "隐藏"}图层「${layer.name}」`}
                      aria-pressed={layer.hidden}
                      title={layer.hidden ? "显示这一层" : "隐藏这一层"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "hidden")}
                      className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-40"
                    >
                      {layer.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {active && renderLayerEditor(layer)}
                </div>
              );
            })}
          </div>
          <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
            上面的层盖住下面的层。拖动行或点箭头调顺序，点图层展开改内容；添加的文字 / 图形是独立图层，不烧进图片，导出时自动合并。
          </p>
        </>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {props.nodes.length === 0 && (
              <p className="px-3 py-8 text-center text-sm text-[var(--dim)]">画布还是空的，建卡后这里按叠放顺序排。</p>
            )}
            {props.nodes.map((n) => (
              <div
                key={n.id}
                draggable={!props.readOnly}
                onDragStart={(e) => { setListDragId(n.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => { setListDragId(null); setListOverId(null); }}
                onDragOver={(e) => { e.preventDefault(); setListOverId(n.id); }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (listDragId == null || listDragId === n.id) return;
                  const list = [...props.nodes];
                  const from = list.findIndex((x) => x.id === listDragId);
                  const to = list.findIndex((x) => x.id === n.id);
                  if (from < 0 || to < 0) return;
                  const [moved] = list.splice(from, 1);
                  if (!moved) return;
                  list.splice(to, 0, moved);
                  props.onReorder(list);
                  setListDragId(null);
                  setListOverId(null);
                }}
                className={`flex w-full items-center gap-0.5 rounded-xl pr-1 ${props.selectedId === n.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${listOverId === n.id && listDragId !== n.id ? "shadow-[inset_0_2px_0_var(--selection)]" : ""} ${listDragId === n.id ? "opacity-50" : ""}`}
              >
                <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                  <GripVertical size={14} />
                </span>
                <button
                  type="button"
                  aria-label={`选中卡片「${n.title || KIND_META[n.kind].label}」`}
                  onClick={() => props.onSelect(n)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-1.5 text-left"
                >
                  {hasCardImage(n) ? (
                    <SafeImage src={n.thumbUrl ?? n.imageUrl ?? ""} alt="" compact className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]" style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}>
                      {KIND_META[n.kind].icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] font-medium ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`}>
                      {n.title || KIND_META[n.kind].label}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--dim)]">
                      {KIND_META[n.kind].label}{isPinned(n) ? " · 置顶" : ""}{isHidden(n) ? " · 已隐藏" : ""}{isLayerLocked(n) ? " · 已锁定" : ""}
                    </span>
                  </span>
                </button>
                {!props.readOnly && (
                  <>
                    <button type="button" aria-label={`把卡片「${n.title || "未命名"}」上移一层`} title="上移一层" onClick={() => props.onMove(n, -1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]">
                      <ChevronUpIcon />
                    </button>
                    <button type="button" aria-label={`把卡片「${n.title || "未命名"}」下移一层`} title="下移一层" onClick={() => props.onMove(n, 1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]">
                      <ChevronDown size={15} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label={`${isLayerLocked(n) ? "解锁" : "锁定"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isLayerLocked(n)}
                  title={isLayerLocked(n) ? "解锁卡片" : "锁定卡片（防误拖）"}
                  onClick={() => props.onToggleLock(n)}
                  className={`flex h-8 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] ${isLayerLocked(n) ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                >
                  {isLayerLocked(n) ? <Lock size={14} /> : <LockOpen size={14} />}
                </button>
                <button
                  type="button"
                  aria-label={`${isHidden(n) ? "显示" : "隐藏"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isHidden(n)}
                  title={isHidden(n) ? "显示卡片" : "隐藏卡片"}
                  onClick={() => props.onToggleHidden(n)}
                  className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                >
                  {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            ))}
          </div>
          <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
            这是画布上卡片的叠放顺序，拖动行或点箭头调整。选中一张卡后切到「卡内图层」，看它内部的背景、图片、文字、图形和描边层。
          </p>
        </>
      )}
    </aside>
  );
}

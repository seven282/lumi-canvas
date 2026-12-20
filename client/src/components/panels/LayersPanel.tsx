// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type BuiltinLayerState, type CardLayer, MAX_OVERLAY_LAYERS, type OverlayLayer, hasCardImage, parseOverlayLayers, cardLayersOf } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, isHidden, isLayerLocked, isPinned } from "../../lib/node-utils";

import { tintOf } from "../../lib/tokens";
import { type CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { ChevronUpIcon } from "./TimelinePanel";
import { ChevronDown, Eye, EyeOff, GripVertical, Layers, Lock, LockOpen, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { LAYER_TYPE_LABEL, layerTypeIcon } from "./LayerSwatches";
import { LayerEditor } from "./LayerEditor";
import { Button, EmptyState, IconButton, RowButton, ToggleChip } from "../ui";

/** Layers panel, two scopes like the big tools:
 *  - one card selected: 图层 = that card's internal stack
 *    （背景 / 图片 / 文字 / 图形 / 描边 + added text/shape layers),
 *    each with show/hide, lock, opacity and drag reorder;
 *  - nothing / many selected: 卡片列表 = canvas card stacking.
 *  A segmented switch keeps both reachable while a card is selected. */
export interface LayersPanelProps {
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
}

export function LayersPanel(props: LayersPanelProps) {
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


  return (
    <aside
      aria-label={showCard ? "卡内图层" : "卡片列表"}
      className="asset-column asset-column-in relative z-panel flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-80"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 pb-2.5 pt-safe-offset-3">
        <Layers size={17} className="shrink-0 text-[var(--accent)]" />
        <h2 className="min-w-0 flex-1 truncate text-body font-semibold tracking-tight" title={showCard && card ? `图层 ${card.title || KIND_META[card.kind].label} · ${layers.length} 层` : `卡片列表 ${props.nodes.length} 张卡 · 上面盖下面`}>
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
        <IconButton aria-label={showCard ? "关闭图层面板" : "关闭卡片列表"} onClick={props.onClose} variant="plain" size={32} className="shrink-0 justify-center">
          <X size={17} />
        </IconButton>
      </div>

      {card ? (
        <div className="flex gap-1.5 border-b border-[var(--border)] px-3 py-2" role="group" aria-label="图层范围">
          <ToggleChip aria-label="看选中卡片内部的图层" aria-pressed={tab === "card"} onClick={() => setTab("card")} active={tab === "card"} size="sm" className="flex-1 justify-center">
            卡内图层
          </ToggleChip>
          <ToggleChip aria-label="看画布上全部卡片的列表" aria-pressed={tab === "list"} onClick={() => setTab("list")} active={tab === "list"} size="sm" className="flex-1 justify-center">
            卡片列表
          </ToggleChip>
        </div>
      ) : (
        <p className="border-b border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
          选中一张卡，这里就显示它内部的背景、图片、文字、图形和描边层；现在是画布全部卡片的叠放顺序。
        </p>
      )}

      {showCard && card ? (
        <>
          <div className="flex gap-1.5 px-3 pt-2.5">
            <Button variant="primary" size="sm" className="flex-1 gap-1"
              aria-label="给这张卡添加文字层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "text")}
            >
              <Plus size={15} /> 文字层
            </Button>
            <Button variant="ghost" size="sm" className="flex-1 gap-1"
              aria-label="给这张卡添加图形层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "shape")}
            >
              <Plus size={15} /> 图形层
            </Button>
          </div>
          <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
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
                  className={`rounded-xl ${active ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${overId === layer.id && dragId !== layer.id ? "shadow-drop" : ""} ${dragId === layer.id ? "opacity-50" : ""}`}
                >
                  <div className="flex w-full items-center gap-0.5 pr-1">
                    <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                      <GripVertical size={15} />
                    </span>
                    <RowButton
                      aria-label={`选中图层「${layer.name}」`}
                      aria-expanded={active}
                      onClick={() => props.onActiveLayer(active ? null : layer.id)}
                      variant="bare" className="flex-1 min-w-0 rounded-xl px-1 py-1.5"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control" style={{ background: tintOf(card.color, 0.16), color: colorOf(card) }}>
                        {layerTypeIcon(layer.type)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-label font-medium ${layer.hidden ? "text-[var(--dim)] line-through" : ""}`} title={layer.name} data-i18n-ignore>
                          {layer.name}
                        </span>
                        <span className="block truncate text-caption text-[var(--dim)]">
                          {LAYER_TYPE_LABEL[layer.type]}
                          {layer.builtin ? "" : " · 添加层"}
                          {layer.hidden ? " · 已隐藏" : ""}
                          {layer.locked ? " · 已锁定" : ""}
                          {layer.opacity < 1 ? ` · ${Math.round(layer.opacity * 100)}%` : ""}
                        </span>
                      </span>
                    </RowButton>
                    {!props.readOnly && (
                      <>
                        <IconButton aria-label={`把图层「${layer.name}」上移一层`} title="上移一层" disabled={i === 0} onClick={() => moveLayerRow(layer, -1)} variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]">
                          <ChevronUpIcon />
                        </IconButton>
                        <IconButton aria-label={`把图层「${layer.name}」下移一层`} title="下移一层" disabled={i === layers.length - 1} onClick={() => moveLayerRow(layer, 1)} variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]">
                          <ChevronDown size={15} />
                        </IconButton>
                      </>
                    )}
                    <IconButton
                      aria-label={`${layer.locked ? "解锁" : "锁定"}图层「${layer.name}」`}
                      aria-pressed={layer.locked}
                      title={layer.locked ? "解锁这一层" : "锁定这一层，防误改"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "locked")}
                      variant="row" size={32} width={28} shape="square" active={layer.locked} className="shrink-0 justify-center hover:bg-[var(--surface)]"
                    >
                      {layer.locked ? <Lock size={15} /> : <LockOpen size={15} />}
                    </IconButton>
                    <IconButton
                      aria-label={`${layer.hidden ? "显示" : "隐藏"}图层「${layer.name}」`}
                      aria-pressed={layer.hidden}
                      title={layer.hidden ? "显示这一层" : "隐藏这一层"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "hidden")}
                      variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]"
                    >
                      {layer.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </IconButton>
                  </div>
                  {active && (
                    <LayerEditor
                      layer={layer}
                      card={card}
                      readOnly={props.readOnly}
                      setLayerOpacity={setLayerOpacity}
                      onPatchBuiltin={props.onPatchBuiltin}
                      onPatchOverlay={props.onPatchOverlay}
                      onDeleteOverlay={props.onDeleteOverlay}
                      onDuplicateOverlay={props.onDuplicateOverlay}
                      onSaveCardText={props.onSaveCardText}
                      onPickImage={props.onPickImage}
                      onCutout={props.onCutout}
                      onEditImageText={props.onEditImageText}
                    />
                  )}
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
          <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {props.nodes.length === 0 && (
              <EmptyState compact title="画布是空的" hint="先建一张卡。" />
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
                className={`flex w-full items-center gap-0.5 rounded-xl pr-1 ${props.selectedId === n.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${listOverId === n.id && listDragId !== n.id ? "shadow-drop" : ""} ${listDragId === n.id ? "opacity-50" : ""}`}
              >
                <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                  <GripVertical size={15} />
                </span>
                <RowButton
                  aria-label={`选中卡片「${n.title || KIND_META[n.kind].label}」`}
                  onClick={() => props.onSelect(n)}
                  variant="bare" className="flex-1 min-w-0 rounded-xl px-1 py-1.5"
                >
                  {hasCardImage(n) ? (
                    <SafeImage src={n.thumbUrl ?? n.imageUrl ?? ""} alt="" compact className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control" style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}>
                      {KIND_META[n.kind].icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-label font-medium ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`} title={n.title || KIND_META[n.kind].label} data-i18n-ignore={n.title ? true : undefined}>
                      {n.title || KIND_META[n.kind].label}
                    </span>
                    <span className="block truncate text-caption text-[var(--dim)]">
                      {KIND_META[n.kind].label}{isPinned(n) ? " · 置顶" : ""}{isHidden(n) ? " · 已隐藏" : ""}{isLayerLocked(n) ? " · 已锁定" : ""}
                    </span>
                  </span>
                </RowButton>
                {!props.readOnly && (
                  <>
                    <IconButton aria-label={`把卡片「${n.title || "未命名"}」上移一层`} title="上移一层" onClick={() => props.onMove(n, -1)} variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]">
                      <ChevronUpIcon />
                    </IconButton>
                    <IconButton aria-label={`把卡片「${n.title || "未命名"}」下移一层`} title="下移一层" onClick={() => props.onMove(n, 1)} variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]">
                      <ChevronDown size={15} />
                    </IconButton>
                  </>
                )}
                <IconButton
                  aria-label={`${isLayerLocked(n) ? "解锁" : "锁定"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isLayerLocked(n)}
                  title={isLayerLocked(n) ? "解锁卡片" : "锁定卡片（防误拖）"}
                  onClick={() => props.onToggleLock(n)}
                  variant="row" size={32} width={28} shape="square" active={isLayerLocked(n)} className="shrink-0 justify-center hover:bg-[var(--surface)]"
                >
                  {isLayerLocked(n) ? <Lock size={15} /> : <LockOpen size={15} />}
                </IconButton>
                <IconButton
                  aria-label={`${isHidden(n) ? "显示" : "隐藏"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isHidden(n)}
                  title={isHidden(n) ? "显示卡片" : "隐藏卡片"}
                  onClick={() => props.onToggleHidden(n)}
                  variant="row" size={32} width={28} shape="square" className="shrink-0 justify-center hover:bg-[var(--surface)]"
                >
                  {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
                </IconButton>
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

// v1.3.4 split: swatches/labels live in LayerSwatches.tsx.
export { LayerSwatches, LAYER_TYPE_LABEL, layerTypeIcon } from "./LayerSwatches";

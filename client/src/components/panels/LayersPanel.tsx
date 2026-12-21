import { type CardLayer, MAX_OVERLAY_LAYERS, parseOverlayLayers, cardLayersOf } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf } from "../../lib/node-utils";

import { tintOf, ICON_SIZE } from "../../lib/tokens";
import { ChevronUpIcon } from "./TimelinePanel";
import { ChevronDown, Eye, EyeOff, GripVertical, Layers, Lock, LockOpen, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LAYER_TYPE_LABEL, layerTypeIcon } from "./LayerSwatches";
import { LayerEditor } from "./LayerEditor";
import { LayersCardRow } from "./LayersCardRow";
import type { LayersPanelProps } from "./LayersPanelProps";
import { Button, IconButton, RowButton, ToggleChip } from "../ui/Button";
import { EmptyState } from "../ui/Feedback";

/** Layers panel, two scopes like the big tools:
 *  - one card selected: 图层 = that card's internal stack
 *    （背景 / 图片 / 文字 / 图形 / 描边 + added text/shape layers),
 *    each with show/hide, lock, opacity and drag reorder;
 *  - nothing / many selected: 卡片列表 = canvas card stacking.
 *  A segmented switch keeps both reachable while a card is selected. */

export function LayersPanel(props: LayersPanelProps) {
  const [tab, setTab] = useState<"card" | "list">("card");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [listDragId, setListDragId] = useState<number | null>(null);
  const [listOverId, setListOverId] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(120);
  const propsRef = useRef(props);
  propsRef.current = props;
  const listDragRef = useRef<number | null>(null);
  const listOverRef = useRef<number | null>(null);
  const rowSelect = useCallback((n: Parameters<typeof props.onSelect>[0]) => propsRef.current.onSelect(n), []);
  const rowMove = useCallback((n: Parameters<typeof props.onMove>[0], dir: -1 | 1) => propsRef.current.onMove(n, dir), []);
  const rowLock = useCallback((n: Parameters<typeof props.onToggleLock>[0]) => propsRef.current.onToggleLock(n), []);
  const rowHidden = useCallback((n: Parameters<typeof props.onToggleHidden>[0]) => propsRef.current.onToggleHidden(n), []);
  const rowDragStart = useCallback((id: number) => { listDragRef.current = id; setListDragId(id); }, []);
  const rowDragEnd = useCallback(() => {
    listDragRef.current = null; listOverRef.current = null;
    setListDragId(null); setListOverId(null);
  }, []);
  const rowDragOver = useCallback((id: number) => {
    if (listOverRef.current === id) return;
    listOverRef.current = id; setListOverId(id);
  }, []);
  const rowDrop = useCallback((id: number) => {
    const dragId = listDragRef.current;
    listDragRef.current = null; listOverRef.current = null;
    setListDragId(null); setListOverId(null);
    if (dragId == null || dragId === id) return;
    const list = [...propsRef.current.nodes];
    const from = list.findIndex((x) => x.id === dragId);
    const to = list.findIndex((x) => x.id === id);
    if (from < 0 || to < 0) return;
    const [moved] = list.splice(from, 1);
    if (!moved) return;
    list.splice(to, 0, moved);
    propsRef.current.onReorder(list);
  }, []);
  const card = props.card;
  const cardId = card?.id ?? null;
  useEffect(() => { setTab(cardId != null ? "card" : "list"); }, [cardId]);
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
      className="asset-column asset-column-in relative z-panel flex h-full w-full shrink-0 flex-col border-r border-border bg-surface sm:w-80"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 pb-2.5 pt-safe-offset-3">
        <Layers size={ICON_SIZE.md} className="shrink-0 text-accent" />
        <h2 className="min-w-0 flex-1 truncate text-body font-semibold tracking-tight" title={showCard && card ? `图层 ${card.title || KIND_META[card.kind].label} · ${layers.length} 层` : `卡片列表 ${props.nodes.length} 张卡 · 上面盖下面`} data-tooltip-text={showCard && card ? `图层 ${card.title || KIND_META[card.kind].label} · ${layers.length} 层` : `卡片列表 ${props.nodes.length} 张卡 · 上面盖下面`}>
          {showCard && card ? (
            <>
              图层
              <span className="ui-hint-inline">
                {card.title || KIND_META[card.kind].label} · {layers.length} 层
              </span>
            </>
          ) : (
            <>
              卡片列表
              <span className="ui-hint-inline">{props.nodes.length} 张卡 · 上面盖下面</span>
            </>
          )}
        </h2>
        <IconButton aria-label={showCard ? "关闭图层面板" : "关闭卡片列表"} onClick={props.onClose} variant="plain" size={32} className="shrink-0 justify-center">
          <X size={ICON_SIZE.md} />
        </IconButton>
      </div>

      {card ? (
        <div className="flex gap-1.5 border-b border-border px-3 py-2" role="group" aria-label="图层范围">
          <ToggleChip aria-label="看选中卡片内部的图层" aria-pressed={tab === "card"} onClick={() => setTab("card")} active={tab === "card"} size="sm" className="flex-1 justify-center">
            卡内图层
          </ToggleChip>
          <ToggleChip aria-label="看画布上全部卡片的列表" aria-pressed={tab === "list"} onClick={() => setTab("list")} active={tab === "list"} size="sm" className="flex-1 justify-center">
            卡片列表
          </ToggleChip>
        </div>
      ) : (
        <p className="border-b border-border px-3.5 py-2.5 text-xs leading-relaxed text-dim">
          选中卡看卡内图层；现在是全部卡片的叠放顺序。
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
              <Plus size={ICON_SIZE.sm} /> 文字层
            </Button>
            <Button variant="ghost" size="sm" className="flex-1 gap-1"
              aria-label="给这张卡添加图形层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "shape")}
            >
              <Plus size={ICON_SIZE.sm} /> 图形层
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
                  onDragOver={(e) => { e.preventDefault(); if (overId !== layer.id) setOverId(layer.id); }}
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
                  className={`rounded-xl ${active ? "bg-accent-soft" : "hover:bg-surface-2"} ${overId === layer.id && dragId !== layer.id ? "shadow-drop" : ""} ${dragId === layer.id ? "opacity-50" : ""}`}
                >
                  <div className="flex w-full items-center gap-0.5 pr-1">
                    <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-dim">
                      <GripVertical size={ICON_SIZE.sm} />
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
                        <span className={`block truncate text-label font-medium ${layer.hidden ? "text-dim line-through" : ""}`} title={layer.name} data-tooltip-text={layer.name} data-i18n-ignore>
                          {layer.name}
                        </span>
                        <span className="ui-trunc-dim">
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
                        <IconButton aria-label={`把图层「${layer.name}」上移一层`} data-tooltip-text="上移一层" disabled={i === 0} onClick={() => moveLayerRow(layer, -1)} variant="row" size={32} width={28} shape="square" className="ui-icon-center">
                          <ChevronUpIcon />
                        </IconButton>
                        <IconButton aria-label={`把图层「${layer.name}」下移一层`} data-tooltip-text="下移一层" disabled={i === layers.length - 1} onClick={() => moveLayerRow(layer, 1)} variant="row" size={32} width={28} shape="square" className="ui-icon-center">
                          <ChevronDown size={ICON_SIZE.sm} />
                        </IconButton>
                      </>
                    )}
                    <IconButton
                      aria-label={`${layer.locked ? "解锁" : "锁定"}图层「${layer.name}」`}
                      aria-pressed={layer.locked}
                      data-tooltip-text={layer.locked ? "解锁这一层" : "锁定这一层，防误改"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "locked")}
                      variant="row" size={32} width={28} shape="square" active={layer.locked} className="ui-icon-center"
                    >
                      {layer.locked ? <Lock size={ICON_SIZE.sm} /> : <LockOpen size={ICON_SIZE.sm} />}
                    </IconButton>
                    <IconButton
                      aria-label={`${layer.hidden ? "显示" : "隐藏"}图层「${layer.name}」`}
                      aria-pressed={layer.hidden}
                      data-tooltip-text={layer.hidden ? "显示这一层" : "隐藏这一层"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "hidden")}
                      variant="row" size={32} width={28} shape="square" className="ui-icon-center"
                    >
                      {layer.hidden ? <EyeOff size={ICON_SIZE.sm} /> : <Eye size={ICON_SIZE.sm} />}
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
          <p className="border-t border-border px-3.5 py-2.5 text-xs leading-relaxed text-dim">
            拖行调顺序，点图层改内容；导出时自动合并。
          </p>
        </>
      ) : (
        <>
          <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {props.nodes.length === 0 && (<EmptyState compact title="画布是空的" hint="先建一张卡。" />)}
            {props.nodes.slice(0, visibleCount).map((n) => (
              <LayersCardRow
                key={n.id}
                node={n}
                selected={props.selectedId === n.id}
                dragging={listDragId === n.id}
                over={listOverId === n.id && listDragId !== n.id}
                readOnly={props.readOnly}
                onSelect={rowSelect}
                onMove={rowMove}
                onToggleLock={rowLock}
                onToggleHidden={rowHidden}
                onDragStart={rowDragStart}
                onDragEnd={rowDragEnd}
                onDragOver={rowDragOver}
                onDrop={rowDrop}
              />
            ))}
            {props.nodes.length > visibleCount && (
              <Button variant="ghost" size="sm" className="mt-1.5 w-full justify-center"
                aria-label={`显示更多卡片（已显示 ${visibleCount} / ${props.nodes.length}）`}
                onClick={() => setVisibleCount((c) => c + 120)}
              >
                显示更多（{visibleCount} / {props.nodes.length}）
              </Button>
            )}
          </div>
          <p className="border-t border-border px-3.5 py-2.5 text-xs leading-relaxed text-dim">
            拖行调整叠放顺序；选中卡可切到卡内图层。
          </p>
        </>
      )}
    </aside>
  );
}

export { LayerSwatches, LAYER_TYPE_LABEL, layerTypeIcon } from "./LayerSwatches";

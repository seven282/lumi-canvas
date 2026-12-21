// One card-list row in the layers panel: memoised so drag-over state changes re-render only the rows whose
// selected/dragging/over flags actually flip, not the whole 5000-card list.
import { memo } from "react";
import { ChevronDown, Eye, EyeOff, GripVertical, Lock, LockOpen } from "lucide-react";
import { hasCardImage } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, isHidden, isLayerLocked, isPinned } from "../../lib/node-utils";
import { tintOf, ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { IconButton, RowButton } from "../ui/Button";
import { ChevronUpIcon } from "./TimelinePanel";

export interface LayersCardRowProps {
  node: CanvasNode;
  selected: boolean;
  dragging: boolean;
  over: boolean;
  readOnly: boolean;
  onSelect: (n: CanvasNode) => void;
  onMove: (n: CanvasNode, dir: -1 | 1) => void;
  onToggleLock: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onDragStart: (id: number) => void;
  onDragEnd: () => void;
  onDragOver: (id: number) => void;
  onDrop: (id: number) => void;
}

export const LayersCardRow = memo(function LayersCardRow(props: LayersCardRowProps) {
  const n = props.node;
  const locked = isLayerLocked(n);
  const hidden = isHidden(n);
  return (
    <div
      draggable={!props.readOnly}
      onDragStart={(e) => { props.onDragStart(n.id); e.dataTransfer.effectAllowed = "move"; }}
      onDragEnd={props.onDragEnd}
      onDragOver={(e) => { e.preventDefault(); props.onDragOver(n.id); }}
      onDrop={(e) => { e.preventDefault(); props.onDrop(n.id); }}
      className={`flex w-full items-center gap-0.5 rounded-xl pr-1 ${props.selected ? "bg-accent-soft" : "hover:bg-surface-2"} ${props.over ? "shadow-drop" : ""} ${props.dragging ? "opacity-50" : ""}`}
    >
      <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-dim">
        <GripVertical size={ICON_SIZE.sm} />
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
          <span className={`block truncate text-label font-medium ${hidden ? "text-dim line-through" : ""}`} title={n.title || KIND_META[n.kind].label} data-tooltip-text={n.title || KIND_META[n.kind].label} data-i18n-ignore={n.title ? true : undefined}>
            {n.title || KIND_META[n.kind].label}
          </span>
          <span className="ui-trunc-dim">
            {KIND_META[n.kind].label}{isPinned(n) ? " · 置顶" : ""}{hidden ? " · 已隐藏" : ""}{locked ? " · 已锁定" : ""}
          </span>
        </span>
      </RowButton>
      {!props.readOnly && (
        <>
          <IconButton aria-label={`把卡片「${n.title || "未命名"}」上移一层`} title="上移一层" onClick={() => props.onMove(n, -1)} variant="row" size={32} width={28} shape="square" className="ui-icon-center">
            <ChevronUpIcon />
          </IconButton>
          <IconButton aria-label={`把卡片「${n.title || "未命名"}」下移一层`} title="下移一层" onClick={() => props.onMove(n, 1)} variant="row" size={32} width={28} shape="square" className="ui-icon-center">
            <ChevronDown size={ICON_SIZE.sm} />
          </IconButton>
        </>
      )}
      <IconButton
        aria-label={`${locked ? "解锁" : "锁定"}卡片「${n.title || "未命名"}」`}
        aria-pressed={locked}
        title={locked ? "解锁卡片" : "锁定卡片（防误拖）"}
        onClick={() => props.onToggleLock(n)}
        variant="row" size={32} width={28} shape="square" active={locked} className="ui-icon-center"
      >
        {locked ? <Lock size={ICON_SIZE.sm} /> : <LockOpen size={ICON_SIZE.sm} />}
      </IconButton>
      <IconButton
        aria-label={`${hidden ? "显示" : "隐藏"}卡片「${n.title || "未命名"}」`}
        aria-pressed={hidden}
        title={hidden ? "显示卡片" : "隐藏卡片"}
        onClick={() => props.onToggleHidden(n)}
        variant="row" size={32} width={28} shape="square" className="ui-icon-center"
      >
        {hidden ? <EyeOff size={ICON_SIZE.sm} /> : <Eye size={ICON_SIZE.sm} />}
      </IconButton>
    </div>
  );
});

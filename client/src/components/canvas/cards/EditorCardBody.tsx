// Editor card = cover entry only (preview / shot count /
// total duration / status / open). Editing happens in the
// independent full-screen workspace, not inside the card.
import { Film } from "lucide-react";
import { useMemo } from "react";
import { ICON_SIZE } from "../../../lib/tokens";
import { editorClips, type StudioAction } from "../../../lib/studio";
import type { CanvasNode } from "../../../lib/types";
import { Button } from "../../ui/Button";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function EditorCardBody(props: {
  node: CanvasNode; shots: CanvasNode[]; nodes: CanvasNode[];
  readOnly: boolean;
  onAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onSelectShot: (id: number) => void;
}) {
  const clips = useMemo(
    () => editorClips(props.shots, props.nodes),
    [props.shots, props.nodes]);
  // Total recomputed from real clips (single source with the
  // workspace and timeline header).
  const total = clips.reduce((s, c) => s + c.dur, 0);
  const video = clips.filter((c) => c.media.hasVideo).length;
  const image = clips.filter((c) => !c.media.hasVideo && c.media.poster).length;
  const cover = clips.find((c) => c.media.poster)?.media.poster ?? null;
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3"
      onPointerDown={(e) => e.stopPropagation()}>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-card bg-surface-2">
        {cover ? (
          <img src={cover} alt="剪辑封面预览"
            className="h-full w-full object-contain" loading="lazy" decoding="async" />
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-dim">
            {clips.length ? "镜头还没有素材" : "先在画布上加镜头卡"}
          </p>
        )}
        <span className="absolute bottom-2 left-2 rounded-lg bg-surface px-2 py-1 text-xs tabular-nums">
          {clips.length} 镜 · {fmt(total)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Film size={ICON_SIZE.sm} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-xs text-dim">
          真视频 {video} · 图片动画 {image}
          {clips.length - video - image > 0
            ? ` · 缺失 ${clips.length - video - image}` : ""}
        </span>
        <Button size="sm" variant="primary"
          aria-label="打开剪辑：进入独立剪辑工作区"
          onClick={() => props.onAction("open-timeline")}>
          打开剪辑
        </Button>
      </div>
    </div>
  );
}

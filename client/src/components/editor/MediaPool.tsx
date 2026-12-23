// Media pool (v1.6.81): role-filtered thumbnail grid. Reference
// and final-film cards never mix into the shot pool; double-click
// previews in the monitor, + / drag applies to the playhead clip.
import { Plus } from "lucide-react";
import { memo, useState } from "react";
import { poolItems, type PoolTab } from "../../lib/editor-model";
import { resolveShotMedia, SHOT_ROLE_LABEL, shotRoleOf }
  from "../../lib/shot-media";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, IconButton, Pressable, ToggleChip } from "../ui/Button";
import { Slider } from "../ui/Toggles";
import { FILTERS, TRANSITIONS, type EditorClip } from "./shared";

// Shots / audio / subtitle text only — images stay in the
// canvas asset area and never enter the editor pool.
const TABS: [PoolTab, string][] = [
  ["shot", "分镜"], ["audio", "音频"], ["text", "文本"],
  ["trans", "转场"], ["filter", "特效/滤镜"], ["adjust", "调节"],
];

function MediaPoolInner(props: {
  nodes: CanvasNode[]; sel: EditorClip | null; readOnly: boolean;
  onPreviewNode: (n: CanvasNode) => void;
  onApply: (n: CanvasNode) => void;
  onPickClip: (id: number, start: number) => void;
  clips: EditorClip[];
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
}) {
  const [tab, setTab] = useState<PoolTab>("shot");
  // Review17 #572: incremental render, big boards don't mount
  // hundreds of thumbnails at once.
  const [visibleLimit, setVisibleLimit] = useState(60);
  const items = poolItems(props.nodes, tab);
  const visibleItems = items.slice(0, visibleLimit);
  const sel = props.sel;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="素材分类">
        {TABS.map(([k, label]) => (
          <ToggleChip key={k} size="sm" active={tab === k}
            aria-pressed={tab === k} aria-label={`素材分类 ${label}`}
            onClick={() => { setTab(k); setVisibleLimit(60); }}>{label}</ToggleChip>
        ))}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto">
        {tab === "trans" && sel ? (
          <div className="flex flex-col gap-1">
            {TRANSITIONS.map((v) => (
              <Button key={v || "none"} size="sm" variant="ghost"
                aria-label={`转场 ${v || "硬切"}：加在片段 ${sel.index + 1} 前`}
                disabled={props.readOnly}
                onClick={() => props.onUpdateShotData(sel.shot,
                  { transitionIn: v })}>
                {v || "硬切（默认）"}
                {(sel.shot.data.transitionIn ?? "") === v ? " ✓" : ""}
              </Button>
            ))}
            <p className="u-xs-dim">
              转场在切点标记上编辑，不占轨道；导出预检会列出。</p>
          </div>
        ) : tab === "filter" && sel ? (
          <div className="flex flex-col gap-1">
            {Object.entries(FILTERS).map(([k, label]) => (
              <Button key={k || "none"} size="sm" variant="ghost"
                aria-label={`滤镜 ${label}：片段 ${sel.index + 1}`}
                disabled={props.readOnly}
                onClick={() => props.onUpdateShotData(sel.shot,
                  { filterKey: k })}>
                {label}{(sel.shot.data.filterKey ?? "") === k ? " ✓" : ""}
              </Button>
            ))}
          </div>
        ) : tab === "adjust" && sel ? (
          <div className="flex flex-col gap-2 u-xs-dim">
            {([["adjBright", "亮度"], ["adjContrast", "对比度"],
              ["adjSat", "饱和度"]] as const).map(([k, label]) => (
              <label key={k} className="u-row2">{label}
                <Slider dense label={`${label}调节`} min={0.5} max={1.5}
                  step={0.05} value={Number(sel.shot.data[k]) || 1}
                  onChange={(v) => props.onUpdateShotData(sel.shot,
                    { [k]: String(v) })} />
                <span className="tabular-nums">
                  {(Number(sel.shot.data[k]) || 1).toFixed(2)}</span>
              </label>
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="u-xs-dim">
            这一类还没有素材，先在画布上建卡。</p>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {visibleItems.map((n) => {
              const media = n.kind === "shot"
                ? resolveShotMedia(n) : null;
              // Poster only for a real-video clip; a missing
              // clip shows 缺失, never an image stand-in.
              const thumb = media?.hasVideo ? media.poster : null;
              const dur = n.data.duration ?? "";
              return (
                <div key={n.id}
                  className="relative overflow-hidden rounded-lg bg-surface-2">
                  <Pressable type="button" draggable={!props.readOnly}
                    aria-label={`素材 ${n.title || n.kind}，双击预览，可拖到时间线`}
                    onClick={() => n.kind === "shot" &&
                      shotRoleOf(n) === "timeline"
                      ? props.onPickClip(n.id,
                          props.clips.find((c) => c.shot.id === n.id)
                            ?.start ?? 0)
                      : props.onPreviewNode(n)}
                    onDoubleClick={() => props.onPreviewNode(n)}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", String(n.id))}
                    className="flex min-h-11 w-full flex-col text-left">
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy"
                        decoding="async"
                        className="aspect-video w-full object-cover" />
                    ) : (
                      <span className="flex aspect-video w-full u-cc u-xs-dim">
                        {n.kind === "audio" ? "音频"
                          : n.kind === "text" ? "字幕文本"
                          : `缺失 · ${media?.label ?? "待生成"}`}</span>
                    )}
                    <span className="w-full overflow-hidden text-ellipsis whitespace-nowrap px-1.5 pt-1 text-xs"
                      data-i18n-ignore title={n.title || n.kind}>
                      {n.title || n.kind}</span>
                    <span className="px-1.5 pb-1 u-xs-dim">
                      {media ? `${media.hasVideo ? media.label
                        : `缺失 · ${media.label}`} · ` : ""}
                      {n.kind === "shot"
                        ? `${SHOT_ROLE_LABEL[shotRoleOf(n)]} · ` : ""}
                      {dur}</span>
                  </Pressable>
                  {!props.readOnly && sel && n.kind !== "shot" && (
                    <IconButton size={44} variant="surface"
                      className="absolute right-0.5 top-0.5"
                      aria-label={`把素材 ${n.title || n.kind} 加到播放头片段 ${sel.index + 1}`}
                      onClick={() => props.onApply(n)}>
                      <Plus size={ICON_SIZE.sm} />
                    </IconButton>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {items.length > visibleLimit && visibleLimit < 600 && tab !== "trans" && tab !== "filter" && tab !== "adjust" && (
          <Button size="sm" variant="ghost" aria-label={`显示更多素材（还有 ${items.length - visibleLimit} 个）`}
            onClick={() => setVisibleLimit((v) => Math.min(600, v + 60))}>
            显示更多（{visibleLimit}/{items.length}）
          </Button>
        )}
      </div>
    </div>
  );
}

// Review17 #572: playback clock re-renders the workspace every
// frame; the pool takes no time prop and must not re-render
// with it. Callbacks are recreated per render, so compare the
// data props only.
export const MediaPool = memo(MediaPoolInner, (a, b) =>
  a.nodes === b.nodes && a.sel === b.sel && a.clips === b.clips &&
  a.readOnly === b.readOnly);

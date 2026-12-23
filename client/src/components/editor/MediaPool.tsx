// Media pool: role-filtered LIST rows (thumbnail + title +
// duration/status on one line, never wrapping). Reference and
// final-film cards never mix into the shot pool; double-click
// previews in the monitor, + / drag applies to the playhead clip.
import { Plus } from "lucide-react";
import { memo, useState } from "react";
import { poolItems, type PoolTab } from "../../lib/editor-model";
import { resolveShotMedia, SHOT_ROLE_LABEL, shotRoleOf }
  from "../../lib/shot-media";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, IconButton, Pressable, ToggleChip } from "../ui/Button";
import { ScrollRow } from "../ui/ScrollRow";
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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-hidden p-2">
      <ScrollRow label="素材分类" regionLabel="素材分类" role="group"
        arrows={false} className="shrink-0"
        contentClassName="items-center gap-1 [&>*]:shrink-0 [--scroll-fade-left:0px]">
        {TABS.map(([k, label]) => (
          <ToggleChip key={k} size="sm" active={tab === k}
            aria-pressed={tab === k} aria-label={`素材分类 ${label}`}
            onClick={() => { setTab(k); setVisibleLimit(60); }}>{label}</ToggleChip>
        ))}
      </ScrollRow>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto">
        {tab === "trans" && sel ? (
          <div className="grid grid-cols-2 gap-1">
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
            <p className="col-span-2 u-xs-dim">
              转场在切点标记上编辑，不占轨道；导出预检会列出。</p>
          </div>
        ) : tab === "filter" && sel ? (
          <div className="grid grid-cols-2 gap-1">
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
          <div className="flex flex-col gap-0.5">
            {visibleItems.map((n) => {
              const media = n.kind === "shot"
                ? resolveShotMedia(n) : null;
              // Poster only for a real-video clip; a missing
              // clip shows 缺失, never an image stand-in.
              const thumb = media?.hasVideo ? media.poster : null;
              const dur = n.data.duration ?? "";
              const status = media
                ? (media.hasVideo ? media.label
                  : `缺失 · ${media.label}`)
                : n.kind === "audio" ? "音频" : "字幕文本";
              const active = sel?.shot.id === n.id;
              return (
                <div key={n.id}
                  className={`flex items-center gap-1 overflow-hidden rounded-lg ${active ? "bg-surface-2 ring-1 ring-accent" : ""}`}>
                  <Pressable type="button" draggable={!props.readOnly}
                    aria-label={`素材 ${n.title || n.kind}，双击预览，可拖到时间线`}
                    aria-pressed={active}
                    onClick={() => n.kind === "shot" &&
                      shotRoleOf(n) === "timeline"
                      ? props.onPickClip(n.id,
                          props.clips.find((c) => c.shot.id === n.id)
                            ?.start ?? 0)
                      : props.onPreviewNode(n)}
                    onDoubleClick={() => props.onPreviewNode(n)}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", String(n.id))}
                    className="flex min-h-11 min-w-0 u-mf items-center gap-2 px-1.5 py-1 text-left">
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy"
                        decoding="async"
                        className="h-11 w-8 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="flex h-11 w-8 shrink-0 u-cc rounded bg-surface-2 px-0.5 text-center u-xs-dim">
                        {n.kind === "audio" ? "音频"
                          : n.kind === "text" ? "文本" : "缺失"}</span>
                    )}
                    <span className="min-w-0 u-mf">
                      <span className="block truncate text-xs"
                        data-i18n-ignore title={n.title || n.kind}>
                        {n.title || n.kind}</span>
                      <span className="block truncate u-xs-dim"
                        title={`${status}${n.kind === "shot" ? ` · ${SHOT_ROLE_LABEL[shotRoleOf(n)]}` : ""}`}>
                        {status}
                        {n.kind === "shot"
                          ? ` · ${SHOT_ROLE_LABEL[shotRoleOf(n)]}` : ""}
                      </span>
                    </span>
                    {dur && (
                      <span className="shrink-0 whitespace-nowrap u-xs-dim">
                        {dur}</span>
                    )}
                  </Pressable>
                  {!props.readOnly && sel && n.kind !== "shot" && (
                    <IconButton size={36} variant="surface"
                      className="shrink-0"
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

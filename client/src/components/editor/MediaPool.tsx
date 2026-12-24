// Media pool (v1.7.7 icon chrome): icon tabs + count badges,
// thumbnail grid with duration badge + single-line name,
// transition/filter/animation preset cards that try-preview
// on hover/tap and only apply on confirm. Shots / audio /
// subtitle text only — images never enter the editor pool.
import {
  AudioLines, Blend, Check, Clapperboard, Music, Plus,
  SlidersHorizontal, Sparkles, Type, WandSparkles,
} from "lucide-react";
import { memo, useState } from "react";
import { CLIP_ANIMS, animFieldOf } from "../../lib/editor-anim";
import { poolItems, type PoolTab } from "../../lib/editor-model";
import { resolveShotMedia, shotRoleOf } from "../../lib/shot-media";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, IconButton, Pressable } from "../ui/Button";
import { Slider } from "../ui/Toggles";
import { Badge } from "../ui/Feedback";
import { ScrollRow } from "../ui/ScrollRow";
import { FILTERS, TRANSITIONS, TYPE_CLS, type EditorClip }
  from "./shared";

type Tab = PoolTab | "anim";
const TABS: [Tab, string, typeof Clapperboard][] = [
  ["shot", "分镜", Clapperboard], ["audio", "音频", Music],
  ["text", "文本", Type], ["trans", "转场", Blend],
  ["anim", "动画", Sparkles], ["filter", "特效/滤镜", WandSparkles],
  ["adjust", "调节", SlidersHorizontal],
];

function MediaPoolInner(props: {
  nodes: CanvasNode[]; sel: EditorClip | null; readOnly: boolean;
  onPreviewNode: (n: CanvasNode) => void;
  onApply: (n: CanvasNode) => void;
  onPickClip: (id: number, start: number) => void;
  clips: EditorClip[];
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  /** Try-preview an animation preset key ("" clears). */
  onTryAnim?: (key: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("shot");
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [tryKey, setTryKey] = useState("");
  const items = tab === "anim" ? [] : poolItems(props.nodes, tab);
  const visibleItems = items.slice(0, visibleLimit);
  const sel = props.sel;
  const countOf = (t: Tab) => t === "trans"
    ? TRANSITIONS.length : t === "filter"
      ? Object.keys(FILTERS).length : t === "anim"
        ? CLIP_ANIMS.length : t === "adjust" ? 3
          : poolItems(props.nodes, t).length;
  const presetCard = (key: string, label: string,
    active: boolean, apply: () => void, tryIt?: () => void) => (
    <span key={key || "none"}
      className={`flex items-center gap-1 rounded-lg px-1 py-0.5 ${active ? "bg-surface-2 ring-1 ring-accent" : "bg-ed-card"}`}>
      <Pressable type="button" disabled={props.readOnly || !sel}
        aria-label={`${label}：试看`}
        aria-pressed={tryKey === key && key !== ""}
        onMouseEnter={tryIt} onClick={tryIt ?? apply}
        title={label} className="min-h-9 min-w-0 u-mf truncate px-1 text-left text-xs">
        {label}</Pressable>
      {tryIt && (
        <IconButton size={28} aria-label={`${label}：应用到片段`}
          disabled={props.readOnly || !sel} onClick={apply}>
          {active ? <Check size={ICON_SIZE.xs} />
            : <Plus size={ICON_SIZE.xs} />}</IconButton>
      )}
    </span>
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-hidden bg-surface p-2">
      <ScrollRow label="素材分类" regionLabel="素材分类" role="group"
        arrows={false} className="shrink-0"
        contentClassName="items-center gap-0.5 u-kids0 u-fl0">
        {TABS.map(([k, label, Icon]) => (
          <span key={k} className="relative shrink-0">
            <IconButton size={36} active={tab === k}
              aria-pressed={tab === k}
              aria-label={`素材分类 ${label}`}
              data-tooltip-text={label}
              onClick={() => { setTab(k); setVisibleLimit(60); }}>
              <Icon size={ICON_SIZE.sm} /></IconButton>
            <Badge aria-hidden="true"
              className="pointer-events-none absolute -right-0.5 -top-0.5">
              {countOf(k)}</Badge>
          </span>
        ))}
      </ScrollRow>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto">
        {tab === "trans" && sel ? (
          <div className="grid grid-cols-2 gap-1">
            {TRANSITIONS.map((v) => presetCard(v, v || "硬切（默认）",
              (sel.shot.data.transitionIn ?? "") === v,
              () => props.onUpdateShotData(sel.shot,
                { transitionIn: v })))}
            <p className="col-span-2 u-xs-dim">
              转场在切点标记上编辑，不占轨道；导出预检会列出。</p>
          </div>
        ) : tab === "anim" && sel ? (
          <div className="flex flex-col gap-2">
            {(["in", "out", "loop"] as const).map((phase) => (
              <div key={phase} className="grid grid-cols-2 gap-1"
                role="group"
                aria-label={phase === "in" ? "入场动画"
                  : phase === "out" ? "出场动画" : "循环动画"}>
                {CLIP_ANIMS.filter((a) => a.phase === phase)
                  .map((a) => presetCard(
                    `${phase}:${a.key}`, a.label,
                    (sel.shot.data[animFieldOf(phase)] ?? "") ===
                      a.key,
                    () => {
                      props.onUpdateShotData(sel.shot,
                        { [animFieldOf(phase)]: a.key });
                      setTryKey("");
                      props.onTryAnim?.("");
                    },
                    () => {
                      setTryKey(`${phase}:${a.key}`);
                      props.onTryAnim?.(a.key);
                    }))}
              </div>
            ))}
            <p className="u-xs-dim">
              点预设先在预览试看，点加号才落到片段。</p>
          </div>
        ) : tab === "filter" && sel ? (
          <div className="grid grid-cols-2 gap-1">
            {Object.entries(FILTERS).map(([k, label]) =>
              presetCard(k, label,
                (sel.shot.data.filterKey ?? "") === k,
                () => props.onUpdateShotData(sel.shot,
                  { filterKey: k })))}
          </div>
        ) : tab === "adjust" && sel ? (
          <div className="flex flex-col gap-2 u-xs-dim">
            {([["adjBright", "亮度"], ["adjContrast", "对比度"],
              ["adjSat", "饱和度"]] as const).map(([k, label]) => (
              <label key={k} className="u-row2">
                <SlidersHorizontal size={ICON_SIZE.xs}
                  aria-hidden="true" />
                <Slider dense label={`${label}调节`} min={0.5}
                  max={1.5} step={0.05}
                  value={Number(sel.shot.data[k]) || 1}
                  onChange={(v) => props.onUpdateShotData(
                    sel.shot, { [k]: String(v) })} />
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
              const thumb = media?.hasVideo ? media.poster : null;
              const dur = n.data.duration ?? "";
              const status = media
                ? (media.hasVideo ? media.label
                  : `缺失 · ${media.label}`)
                : n.kind === "audio" ? "音频" : "字幕文本";
              const active = sel?.shot.id === n.id;
              const typeCls = TYPE_CLS[n.kind === "audio"
                ? "audio" : n.kind === "text" ? "subtitle"
                  : "video"] ?? "";
              return (
                <div key={n.id}
                  className={`overflow-hidden rounded-lg bg-ed-card ${active ? "ring-2 ring-accent" : ""}`}>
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
                    className="block w-full text-left">
                    <span className="relative block">
                      {thumb ? (
                        <img src={thumb} alt="" loading="lazy"
                          decoding="async"
                          className="h-14 w-full object-cover" />
                      ) : (
                        <span className={`flex h-14 w-full u-cc ${typeCls}`}>
                          {n.kind === "audio"
                            ? <AudioLines size={ICON_SIZE.md} />
                            : n.kind === "text"
                              ? <Type size={ICON_SIZE.md} />
                              : <Clapperboard size={ICON_SIZE.md} />}
                        </span>
                      )}
                      {dur && (
                        <span className="absolute bottom-1 right-1 rounded bg-overlay px-1 text-caption tabular-nums text-on-solid">
                          {dur}</span>
                      )}
                    </span>
                    <span className="block truncate px-1.5 pt-1 text-xs"
                      data-i18n-ignore title={n.title || n.kind}>
                      {n.title || n.kind}</span>
                    <span className="block truncate px-1.5 pb-1 u-xs-dim"
                      title={status}>{status}</span>
                  </Pressable>
                  {!props.readOnly && sel && n.kind !== "shot" && (
                    <IconButton size={28} variant="surface"
                      className="m-1 mt-0"
                      aria-label={`把素材 ${n.title || n.kind} 加到播放头片段 ${sel.index + 1}`}
                      data-tooltip-text="加到当前片段"
                      onClick={() => props.onApply(n)}>
                      <Plus size={ICON_SIZE.xs} /></IconButton>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {items.length > visibleLimit && visibleLimit < 600 &&
          tab !== "trans" && tab !== "filter" &&
          tab !== "adjust" && tab !== "anim" && (
          <Button size="sm" variant="ghost"
            aria-label={`显示更多素材（还有 ${items.length - visibleLimit} 个）`}
            onClick={() =>
              setVisibleLimit((v) => Math.min(600, v + 60))}>
            显示更多（{visibleLimit}/{items.length}）
          </Button>
        )}
      </div>
    </div>
  );
}

export const MediaPool = memo(MediaPoolInner, (a, b) =>
  a.nodes === b.nodes && a.sel === b.sel && a.clips === b.clips &&
  a.readOnly === b.readOnly);

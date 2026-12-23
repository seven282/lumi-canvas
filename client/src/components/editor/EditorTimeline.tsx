// Editor timeline: ONE linear geometry — fixed track heads,
// then ruler / playhead / video / subtitle / audio / cut marks
// all positioned by timeToX(t, pxPerSec), so equal durations
// are equal widths and ruler/clips/playhead always align.
// Default zoom fits the whole timeline in the measured width
// (fitPxPerSec); manual zoom opts out until 适应全部 is hit.
import {
  Eye, EyeOff, Link2, Lock, Magnet, Scissors, Trash2, Unlock,
  Volume2, VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  clipRect, fitPxPerSec, realWaveform, rollTrim, rulerTicks,
  snapPoints, snapTime, timeToX, TIMELINE_END_PAD, TRACK_HEAD_W,
  trimDur, xToTime,
} from "../../lib/editor-model";
import { resamplePeaks } from "../../lib/timeline-keyframes";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { IconButton, Pressable, ToggleChip } from "../ui/Button";
import { Slider } from "../ui/Toggles";
import { ScrollRow } from "../ui/ScrollRow";
import { fmt, type EditorClip, type SelType } from "./shared";

export function EditorTimeline(props: {
  clips: EditorClip[]; nodes: CanvasNode[]; total: number;
  time: number; selId: number | null; selType: SelType;
  readOnly: boolean; px: number; onPx: (v: number) => void;
  snap: boolean; onSnap: () => void;
  link: boolean; onLink: () => void;
  onSeek: (t: number) => void;
  onPick: (id: number, start: number, type: SelType) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  shots: CanvasNode[];
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  onBatchShotData: (u: { shot: CanvasNode; patch: StringMap }[]) => void;
  onSplit: () => void; onDeleteClip: (shot: CanvasNode) => void;
  onDropNode: (id: number) => void;
  onTransition: (clip: EditorClip) => void;
}) {
  const { clips, total, px } = props;
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [snapX, setSnapX] = useState<number | null>(null);
  const dragId = useRef<number | null>(null);
  const width = Math.max(120, timeToX(total, px));
  // Fit-all against the MEASURED section width (never a
  // hard-coded guess): default + resize + total changes refit
  // until the user zooms by hand; 适应全部 re-arms fitting.
  const sectionRef = useRef<HTMLElement>(null);
  const [availW, setAvailW] = useState(0);
  const userZoomedRef = useRef(false);
  const onPxRef = useRef(props.onPx);
  onPxRef.current = props.onPx;
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const measure = () => setAvailW((prev) =>
      prev === el.clientWidth ? prev : el.clientWidth);
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  useEffect(() => {
    if (userZoomedRef.current) return;
    const fit = fitPxPerSec(total, availW - 16);
    if (fit != null && Math.abs(fit - px) > 0.05)
      onPxRef.current(fit);
  }, [availW, total, px]);
  const fitAll = () => {
    userZoomedRef.current = false;
    const fit = fitPxPerSec(total, availW - 16);
    if (fit != null) props.onPx(fit);
  };
  const seekAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let t = xToTime(e.clientX - r.left, px);
    if (props.snap) {
      const s = snapTime(t, snapPoints(clips, props.time), 8 / px);
      setSnapX(s !== t ? timeToX(s, px) : null); t = s;
    }
    props.onSeek(Math.max(0, Math.min(total, t)));
  };
  const trim = (c: EditorClip, edge: "l" | "r",
    e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    if (props.readOnly || locked.video) return;
    const x0 = e.clientX; const d0 = c.dur;
    const prev = clips[c.index - 1];
    const move = (ev: PointerEvent) => {
      const delta = (ev.clientX - x0) / px;
      if (edge === "r") {
        props.onUpdateShotData(c.shot,
          { duration: `${trimDur(d0, delta)} 秒` });
      } else if (prev) {
        // Roll: cut point moves, total duration unchanged.
        const [a, b] = rollTrim(prev.dur, d0, delta);
        props.onBatchShotData([
          { shot: prev.shot, patch: { duration: `${a} 秒` } },
          { shot: c.shot, patch: { duration: `${b} 秒`,
            trimInSec: String(Math.max(0,
              (Number(c.shot.data.trimInSec) || 0) + delta)) } },
        ]);
      } else {
        props.onUpdateShotData(c.shot,
          { duration: `${trimDur(d0, -delta)} 秒`,
            trimInSec: String(Math.max(0,
              (Number(c.shot.data.trimInSec) || 0) + delta)) });
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const track = (label: string, type: SelType, cls: string,
    render: (c: EditorClip) => React.ReactNode) => (
    <div className="flex items-stretch" role="group"
      aria-label={`${label}轨`}>
      <span className="sticky left-0 z-raised flex shrink-0 items-center gap-0.5 bg-bg u-xs-dim"
        style={{ width: TRACK_HEAD_W }}>
        <span className="w-8 shrink-0 whitespace-nowrap">{label}</span>
        <IconButton size={ICON_SIZE.xl}
          aria-label={`${locked[type] ? "解锁" : "锁定"}${label}轨`}
          aria-pressed={!!locked[type]}
          onClick={() => setLocked({ ...locked, [type]: !locked[type] })}>
          {locked[type] ? <Lock size={ICON_SIZE.xs} />
            : <Unlock size={ICON_SIZE.xs} />}</IconButton>
        {type === "audio" ? (
          <IconButton size={ICON_SIZE.xl} aria-label={muted ? "取消静音音频轨" : "静音音频轨"}
            aria-pressed={muted} onClick={() => setMuted(!muted)}>
            {muted ? <VolumeX size={ICON_SIZE.xs} />
              : <Volume2 size={ICON_SIZE.xs} />}</IconButton>
        ) : (
          <IconButton size={ICON_SIZE.xl}
            aria-label={`${hidden[type] ? "显示" : "隐藏"}${label}轨`}
            aria-pressed={!!hidden[type]}
            onClick={() => setHidden({ ...hidden, [type]: !hidden[type] })}>
            {hidden[type] ? <EyeOff size={ICON_SIZE.xs} />
              : <Eye size={ICON_SIZE.xs} />}</IconButton>
        )}
      </span>
      <div className="relative h-10 shrink-0" style={{ width }}>
        {!hidden[type] && clips.map((c) => {
          const r = clipRect(c.start, c.dur, px);
          const selected = props.selId === c.shot.id;
          return (
            <Pressable key={c.shot.id} type="button"
              draggable={!props.readOnly && type === "video"}
              aria-label={`${label}片段 ${c.index + 1} ${c.shot.title || ""} ${c.dur}秒`}
              aria-pressed={selected && props.selType === type}
              onClick={() => props.onPick(c.shot.id, c.start, type)}
              onDragStart={() => { dragId.current = c.shot.id; }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragId.current;
                if (from == null || from === c.shot.id) return;
                const ordered = [...props.shots];
                const fi = ordered.findIndex((s) => s.id === from);
                const ti = ordered.findIndex((s) => s.id === c.shot.id);
                const [moved] = ordered.splice(fi, 1);
                if (moved) {
                  ordered.splice(ti, 0, moved);
                  props.onReorder(ordered);
                }
              }}
              style={{ left: r.left, width: r.width }}
              data-i18n-ignore
              className={`absolute inset-y-0.5 overflow-hidden rounded-sm px-1.5 text-left text-xs ${cls} ${selected ? "ring-2 ring-accent" : ""}`}>
              {render(c)}
              {type === "video" && !props.readOnly && (<>
                {(["l", "r"] as const).map((edge) => (
                  <span key={edge} role="slider" tabIndex={0}
                    aria-label={`裁剪片段 ${c.index + 1} ${edge === "l" ? "左" : "右"}边缘时长`}
                    aria-valuemin={0.5} aria-valuemax={60}
                    aria-valuenow={c.dur}
                    className={`absolute inset-y-0 ${edge === "l" ? "left-0" : "right-0"} w-3 cursor-ew-resize bg-accent-soft`}
                    onPointerDown={(e) => trim(c, edge, e)}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowLeft" &&
                          e.key !== "ArrowRight") return;
                      const d = trimDur(c.dur,
                        (e.key === "ArrowRight" ? 0.5 : -0.5) *
                        (edge === "l" ? -1 : 1));
                      props.onUpdateShotData(c.shot,
                        { duration: `${d} 秒` });
                    }} />
                ))}
              </>)}
            </Pressable>
          );
        })}
        {type === "video" && clips.slice(1).map((c) => (
          <IconButton key={`t${c.shot.id}`} size={ICON_SIZE.xl} variant="surface"
            aria-label={`切点转场 片段 ${c.index} 到 ${c.index + 1}：${c.shot.data.transitionIn || "硬切"}`}
            className="absolute top-0 z-raised -translate-x-1/2"
            style={{ left: timeToX(c.start, px) }}
            onClick={() => props.onTransition(c)}>
            <span className="text-xs">{c.shot.data.transitionIn ? "◆" : "◇"}</span>
          </IconButton>
        ))}
      </div>
    </div>
  );
  const audioNodeOf = (c: EditorClip) => props.nodes.find((n) =>
    n.kind === "audio" && Number(n.data.sourceShotId) === c.shot.id);
  return (
    <section ref={sectionRef} aria-label="多轨时间线"
      className="min-w-0 shrink-0 overflow-hidden border-t border-border px-2 pb-safe pt-1"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const id = Number(e.dataTransfer.getData("text/plain"));
        if (id) props.onDropNode(id);
      }}>
      <ScrollRow label="时间线工具" arrows={false}
        className="shrink-0 pb-1" contentClassName="items-center gap-1.5 u-kids0 u-fl0">
        <span className="shrink-0 whitespace-nowrap u-xs-dim">
          时间线 · {clips.length} 镜 · {fmt(total)}</span>
        <ToggleChip size="sm" active={props.snap} aria-pressed={props.snap}
          aria-label="吸附片段边界" onClick={props.onSnap}>
          <Magnet size={ICON_SIZE.xs} /> 吸附</ToggleChip>
        <ToggleChip size="sm" active={props.link} aria-pressed={props.link}
          aria-label="联动字幕音频" onClick={props.onLink}>
          <Link2 size={ICON_SIZE.xs} /> 联动</ToggleChip>
        <IconButton size={44} aria-label="在播放头分割"
          disabled={props.readOnly} onClick={props.onSplit}>
          <Scissors size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} aria-label="波纹删除选中片段"
          disabled={props.readOnly || props.selId == null}
          onClick={() => {
            const c = clips.find((x) => x.shot.id === props.selId);
            if (c) props.onDeleteClip(c.shot);
          }}>
          <Trash2 size={ICON_SIZE.md} /></IconButton>
        <label className="flex shrink-0 items-center gap-1 u-xs-dim">缩放
          <Slider dense label="时间线缩放" min={4} max={160} step={1}
            value={px} className="w-20"
            onChange={(v) => {
              userZoomedRef.current = true;
              props.onPx(v);
            }} />
        </label>
        <ToggleChip size="sm" aria-label="适应全部时间线"
          onClick={fitAll}>
          适应全部</ToggleChip>
      </ScrollRow>
      {clips.length === 0 ? (
        <p className="pb-2 u-xs-dim">
          还没有镜头：返回画布建镜头卡，或用 AI 助手短剧模式拆分镜。</p>
      ) : (
        <ScrollRow label="多轨时间线" regionLabel="多轨时间线轨道"
          arrows={false} className="pb-1" contentClassName="block u-fl0">
          <div className="relative"
            style={{ width: width + TRACK_HEAD_W + TIMELINE_END_PAD }}>
            <div className="flex">
              <span className="sticky left-0 z-raised shrink-0 bg-bg"
                style={{ width: TRACK_HEAD_W }} />
              <div className="relative h-5 shrink-0 cursor-pointer"
                style={{ width }} role="slider" tabIndex={0}
                aria-label="时间标尺播放头" aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={Math.round(props.time * 10) / 10}
                onPointerDown={seekAt}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") props.onSeek(props.time - 0.5);
                  if (e.key === "ArrowRight") props.onSeek(props.time + 0.5);
                }}>
                {rulerTicks(total, px).map((tick) => (
                  <span key={tick.t}
                    className="absolute top-0 whitespace-nowrap border-l border-border pl-1 u-xs-dim"
                    style={{ left: tick.x,
                      transform: tick.t >= total
                        ? "translateX(-100%)" : undefined }}>
                    {fmt(tick.t)}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              {track("视频", "video", "bg-accent-soft text-text", (c) => (
                <span className="flex h-full min-w-0 items-center gap-1">
                  {c.media.hasVideo && c.media.poster && (
                    <img src={c.media.poster} alt="" loading="lazy" decoding="async"
                      className="h-7 w-9 shrink-0 rounded-sm object-cover" />)}
                  <span className="min-w-0 truncate whitespace-nowrap"
                    title={`${c.index + 1} · ${c.media.hasVideo ? c.media.label : `缺失 · ${c.media.label}`} · ${c.dur}秒`}>
                    {c.index + 1} · {c.media.hasVideo
                      ? c.media.label
                      : `缺失 · ${c.media.label}`} · {c.dur}秒</span>
                </span>
              ))}
              {track("字幕", "subtitle", "bg-surface-2 text-text", (c) => (
                <span className="flex h-full min-w-0 items-center">
                  <span className="min-w-0 truncate whitespace-nowrap"
                    title={c.subtitle || "无字幕"}>
                    {c.subtitle || "无字幕"}</span>
                </span>
              ))}
              {track("音频", "audio", "bg-success-soft text-text", (c) => {
                const raw = realWaveform(audioNodeOf(c));
                const bars = raw.length ? resamplePeaks(raw, 48) : [];
                return (
                  <span className="flex h-full min-w-0 items-center gap-1"
                    title={c.audio || "未连音频"}>
                    {bars.length ? (
                      <span aria-hidden="true"
                        className="flex h-6 min-w-0 u-mf items-center justify-between gap-px overflow-hidden">
                        {bars.map((b, i) => (
                          <span key={i} className="w-0.5 shrink-0 bg-success"
                            style={{ height: `${Math.max(8, Math.min(100, b))}%` }} />
                        ))}
                      </span>
                    ) : (
                      <span className="min-w-0 truncate whitespace-nowrap"
                        title={c.audio || "未连音频"}>
                        {c.audio || "未连音频"}</span>
                    )}
                  </span>
                );
              })}
            </div>
            <span aria-hidden="true" data-testid="playhead"
              className="pointer-events-none absolute inset-y-0 z-sticky w-0.5 bg-accent"
              style={{ left: TRACK_HEAD_W + timeToX(props.time, px) }} />
            {snapX != null && (
              <span aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 z-sticky w-px bg-success"
                style={{ left: TRACK_HEAD_W + snapX }} />
            )}
          </div>
        </ScrollRow>
      )}
    </section>
  );
}

// Editor timeline (v1.7.7 icon chrome): ONE linear geometry
// for ruler/playhead/clips/transitions; icon toolbar grouped
// with dividers; clip-type colours match the pool; video
// filmstrip / audio waveform / subtitle colour chips;
// transitions are draggable segments at the cut point.
import type { UpdateShotDataFn, OnBatchShotDataFn, IdFn, NodeFn } from "../../lib/app-shared";
import {
  AudioLines, Captions, Clapperboard, Crosshair, Eye, EyeOff,
  Link2, Lock, Magnet, MoreHorizontal, Plus, Redo2, Scan,
  Scissors, Trash2, Undo2, Unlock, Volume2, VolumeX, ZoomIn,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { windowPointerDrag } from "../../lib/pointer-press";
import {
  clipRect, fitPxPerSec, realWaveform, rollTrim, rulerTicks,
  snapPoints, snapTime, timeToX, TIMELINE_END_PAD, TRACK_HEAD_W,
  trimDur, xToTime,
} from "../../lib/editor-model";
import { resamplePeaks } from "../../lib/timeline-keyframes";
import { observeResize } from "../../lib/compat";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { IconButton, Pressable } from "../ui/Button";
import { MenuItem, MenuPanel } from "../ui/Menu";
import { Slider } from "../ui/Toggles";
import { Divider } from "../ui/Feedback";
import { findFreeSlot } from "../../lib/editor-commands";
import { ScrollRow } from "../ui/ScrollRow";
import { fmt, TYPE_CLS, type EditorClip, type SelType }
  from "./shared";

const TRACK_ICON = { video: Clapperboard, subtitle: Captions,
  audio: AudioLines, trans: Clapperboard } as const;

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
  onUpdateShotData: UpdateShotDataFn;
  onBatchShotData: OnBatchShotDataFn;
  onSplit: () => void; onDeleteClip: NodeFn;
  onDropNode: IdFn;
  onTransition: (clip: EditorClip) => void;
  canUndo?: boolean; canRedo?: boolean;
  onUndo?: () => void; onRedo?: () => void;
  onAddClip?: () => void;
  height?: number;
}) {
  const { clips, total, px } = props;
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [solo, setSolo] = useState("");
  const [moreTrack, setMoreTrack] = useState("");
  const [snapPlayhead, setSnapPlayhead] = useState(true);
  const [snapX, setSnapX] = useState<number | null>(null);
  const dragId = useRef<number | null>(null);
  const width = Math.max(120, timeToX(total, px));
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
    return observeResize(el, measure);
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
      const pts = snapPoints(clips,
        snapPlayhead ? props.time : -999);
      const s = snapTime(t, pts, 8 / px);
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
    const trimIn0 = c.shot.data.trimInSec ?? "0";
    windowPointerDrag(move, () => {}, () => {
      if (edge === "l" && prev) props.onBatchShotData([
        { shot: prev.shot, patch: { duration: `${prev.dur} 秒` } },
        { shot: c.shot, patch: { duration: `${d0} 秒`, trimInSec: trimIn0 } }]);
      else props.onUpdateShotData(c.shot, { duration: `${d0} 秒`, trimInSec: trimIn0 });
    });
  };
  /** Transition as a segment: body drag picks alignment,
   *  edge drag resizes duration. Default stays hard cut. */
  const dragTransition = (c: EditorClip, edge: "" | "l" | "r",
    e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    props.onTransition(c);
    if (props.readOnly) return;
    const x0 = e.clientX;
    const dur0 = Number(c.shot.data.transitionDurSec) || 0.45;
    const move = (ev: PointerEvent) => {
      const delta = (ev.clientX - x0) / px;
      if (edge) {
        const dur = Math.min(2, Math.max(0.1,
          Math.round((dur0 + delta * (edge === "r" ? 1 : -1)) *
            20) / 20));
        props.onUpdateShotData(c.shot,
          { transitionDurSec: String(dur) });
      } else if (Math.abs(delta) > 0.15) {
        props.onUpdateShotData(c.shot, {
          transitionDir: delta < -0.15 ? "end"
            : delta > 0.15 ? "start" : "center" });
      }
    };
    const dir0 = c.shot.data.transitionDir || "center";
    windowPointerDrag(move, () => {}, () =>
      props.onUpdateShotData(c.shot, { transitionDurSec: String(dur0), transitionDir: dir0 }));
  };
  const track = (label: string, type: SelType,
    render: (c: EditorClip) => React.ReactNode) => {
    const Icon = TRACK_ICON[type];
    const dimmed = solo !== "" && solo !== type;
    return (
    <div className={`flex items-stretch ${dimmed ? "opacity-40" : ""}`}
      role="group" aria-label={`${label}轨`}>
      <span className="sticky left-0 z-raised flex shrink-0 items-center gap-0.5 bg-surface u-xs-dim"
        style={{ width: TRACK_HEAD_W }}>
        <Icon size={ICON_SIZE.xs} aria-hidden="true"
          className={TYPE_CLS[type]} />
        <IconButton size={ICON_SIZE.xl}
          aria-label={`${locked[type] ? "解锁" : "锁定"}${label}轨`}
          data-tooltip-text={`${locked[type] ? "解锁" : "锁定"}${label}轨`}
          aria-pressed={!!locked[type]}
          onClick={() => setLocked({ ...locked, [type]: !locked[type] })}>
          {locked[type] ? <Lock size={ICON_SIZE.xs} />
            : <Unlock size={ICON_SIZE.xs} />}</IconButton>
        {type === "audio" ? (
          <IconButton size={ICON_SIZE.xl}
            aria-label={muted ? "取消静音音频轨" : "静音音频轨"}
            data-tooltip-text={muted ? "取消静音" : "静音"}
            aria-pressed={muted} onClick={() => setMuted(!muted)}>
            {muted ? <VolumeX size={ICON_SIZE.xs} />
              : <Volume2 size={ICON_SIZE.xs} />}</IconButton>
        ) : (
          <IconButton size={ICON_SIZE.xl}
            aria-label={`${hidden[type] ? "显示" : "隐藏"}${label}轨`}
            data-tooltip-text={`${hidden[type] ? "显示" : "隐藏"}${label}轨`}
            aria-pressed={!!hidden[type]}
            onClick={() => setHidden({ ...hidden, [type]: !hidden[type] })}>
            {hidden[type] ? <EyeOff size={ICON_SIZE.xs} />
              : <Eye size={ICON_SIZE.xs} />}</IconButton>
        )}
        <span className="relative">
          <IconButton size={ICON_SIZE.xl} aria-label={`${label}轨更多`}
            data-tooltip-text={`${label}轨更多`}
            aria-expanded={moreTrack === type}
            onClick={() =>
              setMoreTrack(moreTrack === type ? "" : type)}>
            <MoreHorizontal size={ICON_SIZE.xs} /></IconButton>
          {moreTrack === type && (
            <MenuPanel className="absolute bottom-full left-0 z-menu">
              <MenuItem onClick={() => {
                setSolo(solo === type ? "" : type);
                setMoreTrack("");
              }}>{solo === type ? "取消独看此轨" : "只看此轨"}</MenuItem>
              <MenuItem onClick={() => {
                setHidden({ ...hidden, [type]: false });
                setLocked({ ...locked, [type]: false });
                setMoreTrack("");
              }}>重置轨道状态</MenuItem>
            </MenuPanel>
          )}
        </span>
      </span>
      <div className={`relative h-10 shrink-0 ${type === "subtitle" ? "bg-ed-track-alt" : "bg-ed-track"}`}
        style={{ width }}>
        {!hidden[type] && clips.map((c) => {
          const r = clipRect(c.start, c.dur, px);
          const selected = props.selId === c.shot.id;
          return (
            <Pressable key={c.shot.id} type="button"
              draggable={!props.readOnly && type === "video" &&
                !locked.video}
              aria-label={`${label}片段 ${c.index + 1} ${c.shot.title || ""} ${c.dur}秒`}
              aria-pressed={selected && props.selType === type}
              onClick={() => props.onPick(c.shot.id, c.start, type)}
              onDragStart={() => { dragId.current = c.shot.id; }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragId.current;
                if (from == null || from === c.shot.id) return;
                // Non-overlap placement: drop lands in the
                // first free slot at/after the target clip.
                const fromClip = clips.find((x) => x.shot.id === from);
                const slot = findFreeSlot(
                  clips.filter((x) => x.shot.id !== from)
                    .map((x) => ({ startSec: x.start,
                      durSec: x.dur })),
                  c.start, fromClip?.dur ?? c.dur);
                const ordered = [...props.shots];
                const fi = ordered.findIndex((s) => s.id === from);
                const ti = Math.max(0, clips.findIndex(
                  (x) => x.start >= slot.startSec));
                const [moved] = ordered.splice(fi, 1);
                if (moved) {
                  ordered.splice(ti, 0, moved);
                  props.onReorder(ordered);
                }
              }}
              style={{ left: r.left, width: r.width }}
              data-i18n-ignore
              className={`absolute inset-y-0.5 overflow-hidden rounded-sm px-1.5 text-left text-xs ${TYPE_CLS[type]} ${selected ? "ring-2 ring-accent" : ""}`}>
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
        {type === "video" && clips.slice(1).map((c) => {
          const dur = Number(c.shot.data.transitionDurSec) || 0.45;
          const w = Math.max(14, dur * px);
          const dir = c.shot.data.transitionDir || "center";
          const left = timeToX(c.start, px) -
            (dir === "start" ? 0 : dir === "end" ? w : w / 2);
          const has = Boolean(c.shot.data.transitionIn);
          return (
            <span key={`t${c.shot.id}`} role="slider" tabIndex={0}
              aria-label={`切点转场 片段 ${c.index} 到 ${c.index + 1}：${c.shot.data.transitionIn || "硬切"}，拖动调对齐，拉边调时长`}
              aria-valuemin={0.1} aria-valuemax={2}
              aria-valuenow={dur}
              data-tooltip-text={`转场 ${c.shot.data.transitionIn || "硬切"} ${dur}s`}
              className={`absolute top-0 z-raised flex h-4 cursor-ew-resize items-center justify-between rounded-sm text-caption ${has ? TYPE_CLS.trans : "bg-surface-2 text-dim"}`}
              style={{ left, width: w }}
              onPointerDown={(e) => dragTransition(c, "", e)}
              onClick={() => props.onTransition(c)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" &&
                    e.key !== "ArrowRight") return;
                const next = Math.min(2, Math.max(0.1,
                  Math.round((dur +
                    (e.key === "ArrowRight" ? 0.05 : -0.05)) *
                    20) / 20));
                props.onUpdateShotData(c.shot,
                  { transitionDurSec: String(next) });
              }}>
              <span aria-hidden="true" className="h-full w-1.5 cursor-ew-resize"
                onPointerDown={(e) => dragTransition(c, "l", e)} />
              <span aria-hidden="true">{has ? "◆" : "◇"}</span>
              <span aria-hidden="true" className="h-full w-1.5 cursor-ew-resize"
                onPointerDown={(e) => dragTransition(c, "r", e)} />
            </span>
          );
        })}
      </div>
    </div>
    );
  };
  const audioNodeOf = (c: EditorClip) => props.nodes.find((n) =>
    n.kind === "audio" && Number(n.data.sourceShotId) === c.shot.id);
  const tool = (label: string, Icon: typeof Plus,
    onClick: () => void, opts: { active?: boolean;
      disabled?: boolean; shortcut?: string } = {}) => (
    <IconButton size={36} active={opts.active}
      aria-pressed={opts.active} aria-label={label}
      data-tooltip-text={opts.shortcut
        ? `${label} ${opts.shortcut}` : label}
      disabled={opts.disabled} onClick={onClick}>
      <Icon size={ICON_SIZE.sm} /></IconButton>
  );
  const divider = <Divider vertical className="h-5 shrink-0" />;
  return (
    <section ref={sectionRef} aria-label="多轨时间线"
      className="min-w-0 shrink-0 overflow-hidden border-t border-border bg-surface px-2 pb-safe pt-1"
      style={props.height ? { height: props.height } : undefined}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const id = Number(e.dataTransfer.getData("text/plain"));
        if (id) props.onDropNode(id);
      }}>
      <ScrollRow label="时间线工具" arrows={false}
        className="shrink-0 pb-1" contentClassName="items-center gap-1 u-kids0 u-fl0">
        <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-dim">
          {clips.length} · {fmt(total)}</span>
        {tool("添加片段", Plus, () => props.onAddClip?.(),
          { disabled: props.readOnly || !props.onAddClip })}
        {divider}
        {tool("撤销", Undo2, () => props.onUndo?.(),
          { disabled: !props.canUndo, shortcut: "Ctrl+Z" })}
        {tool("重做", Redo2, () => props.onRedo?.(),
          { disabled: !props.canRedo, shortcut: "Ctrl+Shift+Z" })}
        {divider}
        {tool("在播放头分割", Scissors, props.onSplit,
          { disabled: props.readOnly, shortcut: "S" })}
        {tool("波纹删除选中片段", Trash2, () => {
          const c = clips.find((x) => x.shot.id === props.selId);
          if (c) props.onDeleteClip(c.shot);
        }, { disabled: props.readOnly || props.selId == null,
          shortcut: "Del" })}
        {divider}
        {tool("吸附片段边界", Magnet, props.onSnap,
          { active: props.snap })}
        {tool("联动字幕音频", Link2, props.onLink,
          { active: props.link })}
        {tool("吸附播放头", Crosshair,
          () => setSnapPlayhead(!snapPlayhead),
          { active: snapPlayhead })}
        {divider}
        {tool("适应全部时间线", Scan, fitAll)}
        <label className="flex shrink-0 items-center gap-1 u-xs-dim">
          <ZoomIn size={ICON_SIZE.xs} aria-hidden="true" />
          <Slider dense label="时间线缩放" min={4} max={160} step={1}
            value={px} className="w-20"
            onChange={(v) => {
              userZoomedRef.current = true;
              props.onPx(v);
            }} />
        </label>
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
              <span className="sticky left-0 z-raised shrink-0 bg-surface"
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
              {track("视频", "video", (c) => (
                <span className="relative flex h-full min-w-0 items-center gap-1">
                  {c.media.hasVideo && c.media.poster && (
                    <span aria-hidden="true"
                      className="absolute inset-0 flex overflow-hidden opacity-70">
                      {Array.from({ length: Math.max(1,
                        Math.min(8, Math.floor(c.dur * px / 44))) })
                        .map((_, i) => (
                          <img key={i} src={c.media.poster ?? ""}
                            alt="" loading="lazy" decoding="async"
                            className="h-full w-11 shrink-0 object-cover" />
                        ))}
                    </span>
                  )}
                  <span className="relative min-w-0 truncate whitespace-nowrap font-medium"
                    title={`${c.index + 1} · ${c.media.hasVideo ? c.media.label : `缺失 · ${c.media.label}`} · ${c.dur}秒`}>
                    {c.index + 1} · {c.media.hasVideo
                      ? c.media.label
                      : `缺失 · ${c.media.label}`} · {c.dur}秒</span>
                </span>
              ))}
              {track("字幕", "subtitle", (c) => (
                <span className="flex h-full min-w-0 items-center">
                  <span className="min-w-0 truncate whitespace-nowrap"
                    title={c.subtitle || "无字幕"}>
                    {c.subtitle || "无字幕"}</span>
                </span>
              ))}
              {track("音频", "audio", (c) => {
                const raw = realWaveform(audioNodeOf(c));
                const bars = raw.length ? resamplePeaks(raw, 48) : [];
                return (
                  <span className="flex h-full min-w-0 items-center gap-1"
                    title={c.audio || "未连音频"}>
                    {bars.length ? (
                      <span aria-hidden="true"
                        className="flex h-6 min-w-0 u-mf items-center justify-between gap-px overflow-hidden">
                        {bars.map((b, i) => (
                          <span key={i} className="w-0.5 shrink-0 bg-ed-audio"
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

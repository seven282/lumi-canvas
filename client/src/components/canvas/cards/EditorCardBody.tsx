// Multi-track editor node: preview + ruler + video/subtitle/
// audio tracks on the canvas; the bottom timeline stays the
// full editor and both select the same shots.
import {
  Captions, Clapperboard, Maximize2, Pause, Play, RefreshCw,
  Replace, Scissors, Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ICON_SIZE } from "../../../lib/tokens";
import {
  clampRange, editorClips, rangeLabel, type StudioAction,
} from "../../../lib/studio";
import type { CanvasNode } from "../../../lib/types";
import { Button, IconButton, Pressable, ToggleChip } from "../../ui/Button";
import { Input } from "../../ui/Input";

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
  const total = clips.reduce((s, c) => s + c.dur, 0);
  const [selId, setSelId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [range, setRange] = useState<[number, number]>([0, 3]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sel = clips.find((c) => c.shot.id === selId) ?? clips[0] ?? null;
  // #506 three tracks render a window around the selection only
  // (long films used to mount every clip three times).
  const selIdx = Math.max(0, clips.findIndex((c) => c.shot.id === sel?.shot.id));
  const winStart = Math.max(0, Math.min(selIdx - 20, Math.max(0, clips.length - 60)));
  const winClips = clips.slice(winStart, winStart + 60);
  const selShotId = sel?.shot.id;
  const selDur = sel?.dur;
  useEffect(() => {
    if (selDur) setRange([0, selDur]);
  }, [selShotId, selDur]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setTime((v) => {
      const next = v + 0.25;
      if (next >= total) { setPlaying(false); return total; }
      const clip = clips.find(
        (c) => next >= c.start && next < c.start + c.dur);
      if (clip && clip.shot.id !== selId) setSelId(clip.shot.id);
      return next;
    }), 250);
    return () => window.clearInterval(t);
  }, [playing, total, clips, selId]);
  const pick = (id: number, start: number) => {
    setSelId(id); setTime(start); props.onSelectShot(id);
  };
  const act = (a: StudioAction) => {
    if (sel) props.onAction(a, sel.shot,
      a === "range-regen" ? clampRange(sel.dur, range[0], range[1])
        : undefined);
  };
  const track = (
    label: string, render: (c: typeof clips[number]) => string,
    cls: string,
  ) => (
    <div className="flex items-stretch gap-1" role="group"
      aria-label={`${label}轨`}>
      <span className="flex w-10 shrink-0 items-center text-xs text-dim">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 gap-1">
        {winClips.map((c) => (
          <Pressable key={c.shot.id} type="button"
            aria-label={`${label}片段 ${c.index + 1} ${render(c)}`}
            aria-pressed={sel?.shot.id === c.shot.id}
            onClick={() => pick(c.shot.id, c.start)}
            style={{ flexGrow: c.dur }}
            className={`min-h-11 min-w-0 basis-0 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg px-2 text-left text-xs ${cls} ${sel?.shot.id === c.shot.id ? "ring-2 ring-accent" : ""}`}>
            {render(c)}
          </Pressable>
        ))}
      </div>
    </div>
  );
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3"
      onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1.5">
        <Clapperboard size={ICON_SIZE.sm} className="text-accent" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-label font-medium">
          多轨剪辑器 · {clips.length} 镜 · {fmt(total)}
        </span>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="智能字幕：按台词生成带时间字幕（非语音识别）"
          onClick={() => props.onAction("smart-subtitles")}>
          <Captions size={ICON_SIZE.sm} /> 智能字幕
        </Button>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="素材上轨：新建镜头片段"
          onClick={() => props.onAction("add-shot")}>
          上轨
        </Button>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="剪辑结果回流画布成片卡"
          onClick={() => props.onAction("backflow")}>
          回画布
        </Button>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="字幕样式一次应用全片"
          onClick={() => props.onAction("subtitle-style")}>
          样式
        </Button>
        <IconButton size={44} aria-label="全屏编辑：打开底部时间线"
          onClick={() => props.onAction("open-timeline")}>
          <Maximize2 size={ICON_SIZE.md} />
        </IconButton>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-card bg-surface-2">
        {sel?.media.kind === "video" && sel.media.url ? (
          <video ref={videoRef} key={sel.shot.id} src={sel.media.url}
            poster={sel.media.poster ?? undefined}
            className="h-full w-full object-contain" playsInline
            preload="metadata" aria-label={`预览片段 ${sel.index + 1}`} />
        ) : sel?.media.poster ? (
          <img src={sel.media.poster} alt={`片段 ${sel.index + 1} 预览`}
            className="h-full w-full object-contain" loading="lazy" decoding="async" />
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-dim">
            {clips.length ? "这一镜还没有素材" : "先在画布上加镜头卡"}
          </p>
        )}
        {sel?.subtitle && (
          <span className="absolute inset-x-3 bottom-2 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-surface px-2 py-1 text-center text-xs">
            {sel.subtitle}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <IconButton size={44}
          aria-label={playing ? "暂停预览" : "播放预览"}
          onClick={() => {
            const next = !playing;
            setPlaying(next);
            if (next && time >= total) setTime(0);
            if (next) void videoRef.current?.play().catch(() => {});
            else videoRef.current?.pause();
          }}>
          {playing ? <Pause size={ICON_SIZE.md} />
            : <Play size={ICON_SIZE.md} />}
        </IconButton>
        <span className="text-xs text-dim">{fmt(time)} / {fmt(total)}</span>
        <div className="relative h-6 min-w-0 flex-1" role="group"
          aria-label="时间标尺">
          {winClips.map((c) => (
            <span key={c.shot.id}
              className="absolute top-0 border-l border-border pl-1 text-xs text-dim"
              style={{ left: `${total ? (c.start / total) * 100 : 0}%` }}>
              {fmt(c.start)}
            </span>
          ))}
          <span aria-hidden="true"
            className="absolute top-0 h-full w-0.5 bg-accent"
            style={{ left: `${total ? (time / total) * 100 : 0}%` }} />
        </div>
      </div>
      {clips.length === 0 ? (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-dim">
          还没有镜头：点上方「上轨」新建片段，或先在画布建镜头卡再回来剪辑。
        </p>
      ) : (<>
      {track("视频", (c) =>
        `${c.index + 1} · ${c.media.label} · ${c.dur}秒`,
        "bg-accent-soft text-text")}
      {track("字幕", (c) => c.subtitle || "无字幕",
        "bg-surface-2 text-text")}
      {track("音频", (c) => c.audio || "未连音频",
        "bg-success-soft text-text")}
      {clips.length > winClips.length && (
        <p className="text-caption text-dim">轨道窗口 {winStart + 1}–{winStart + winClips.length} / 共 {clips.length} 镜，选中片段自动跟随</p>
      )}
      </>)}
      {sel && (
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ["reshoot", "重拍", RefreshCw],
            ["replace", "换素材", Replace],
            ["subtitles", "按台词字幕", Captions],
            ["separate-audio", "分离音频", Volume2],
          ] as const).map(([a, label, Icon]) => (
            <ToggleChip key={a} size="sm" disabled={props.readOnly}
              aria-label={`${label}：片段 ${sel.index + 1}`}
              onClick={() => act(a)}>
              <Icon size={ICON_SIZE.xs} /> {label}
            </ToggleChip>
          ))}
          <span className="flex items-center gap-1 text-xs text-dim">
            框选
            <Input aria-label="重生成开始秒" type="number" min={0}
              step={0.1} value={range[0]} className="w-16"
              onChange={(e) => setRange(
                [Number(e.target.value) || 0, range[1]])} />
            –
            <Input aria-label="重生成结束秒" type="number" min={0}
              step={0.1} value={range[1]} className="w-16"
              onChange={(e) => setRange(
                [range[0], Number(e.target.value) || 0])} />
            秒
          </span>
          <ToggleChip size="sm" disabled={props.readOnly}
            aria-label={`框选 ${rangeLabel(clampRange(sel.dur, range[0], range[1]))} 重生成，只改这一镜`}
            onClick={() => act("range-regen")}>
            <Scissors size={ICON_SIZE.xs} /> 框选重生成
          </ToggleChip>
          {([
            ["trim", "裁剪到框选"], ["split", "分割"],
            ["move-left", "前移"], ["move-right", "后移"],
          ] as const).map(([a, label]) => (
            <ToggleChip key={a} size="sm" disabled={props.readOnly}
              aria-label={`${label}：片段 ${sel.index + 1}`}
              onClick={() => props.onAction(a, sel.shot,
                clampRange(sel.dur, range[0], range[1]))}>
              {label}
            </ToggleChip>
          ))}
        </div>
      )}
    </div>
  );
}

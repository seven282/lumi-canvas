// Program monitor (v1.7.7 icon chrome): aspect fills the
// limiting stage dimension; transport is icon-only (frame
// step / solid play-pause / proxy quality / fullscreen),
// numbers stay (aspect, fps, timecode). Subtitle sits in
// the safe area with NO background bar, word-highlighted.
import {
  Crop, Droplets, Frame, Gauge, Maximize, Maximize2, Pause,
  Play, Proportions, SkipBack, SkipForward, StepBack,
  StepForward, Volume2,
} from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { animStyleAt, clipAnimStyle } from "../../lib/editor-anim";
import {
  ASPECTS, SUBTITLE_TEXT_SHADOW, stageBoxSize, subtitleBottomPct,
  type AspectInfo, type AspectKey,
} from "../../lib/editor-model";
import { EDITOR_FPS, FRAME_SEC, timecodeSec }
  from "../../lib/editor-tick";
import { activeWordIndex, wordTimings }
  from "../../lib/subtitle-words";
import { CONTENT_PAPER, ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { IconButton, ToggleChip } from "../ui/Button";
import { ScrollRow } from "../ui/ScrollRow";
import { Slider } from "../ui/Toggles";
import { resolveShotMedia } from "../../lib/shot-media";
import { observeResize } from "../../lib/compat";
import {
  filterCss, fmt, PROXY_LABEL, type EditorClip, type FitMode,
  type ProxyQuality,
} from "./shared";

export function ProgramMonitor(props: {
  sel: EditorClip | null; previewNode: CanvasNode | null;
  aspect: AspectInfo; fit: FitMode; onFit: (f: FitMode) => void;
  onAspect: (k: AspectKey) => void;
  safe: boolean; onSafe: () => void;
  playing: boolean; time: number; total: number;
  onToggle: () => void; onSeek: (t: number) => void;
  volume: number; onVolume: (v: number) => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  onFullscreen: () => void; readOnly: boolean;
  proxy?: ProxyQuality; onProxy?: (q: ProxyQuality) => void;
  /** Animation preset being try-previewed ("" = none). */
  tryAnim?: string;
}) {
  const sel = props.sel;
  const pv = props.previewNode;
  const pvMedia = pv ? resolveShotMedia(pv) : null;
  const pvUrl = pvMedia?.hasVideo ? pvMedia.url : null;
  const fitCls = props.fit === "cover" ? "object-cover"
    : "object-contain";
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [tryPhase, setTryPhase] = useState(0);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStageSize((prev) => {
      const w = el.clientWidth, h = el.clientHeight;
      return prev.w === w && prev.h === h ? prev : { w, h };
    });
    measure();
    return observeResize(el, measure);
  }, []);
  // Try-preview loops the preset on the monitor until cleared.
  useEffect(() => {
    if (!props.tryAnim) return;
    const t0 = Date.now();
    const id = window.setInterval(() =>
      setTryPhase(((Date.now() - t0) % 1200) / 1200), 50);
    return () => window.clearInterval(id);
  }, [props.tryAnim]);
  const stageBox = stageBoxSize(stageSize.w, stageSize.h,
    props.aspect.ratio);
  const localSec = sel ? props.time - sel.start : 0;
  const anim = props.tryAnim
    ? animStyleAt(props.tryAnim, tryPhase)
    : sel ? clipAnimStyle(sel.shot.data, localSec, sel.dur)
      : { transform: "none", opacity: 1 };
  const subStart = Number(sel?.shot.data.subtitleStartSec) || 0.2;
  const subEnd = Number(sel?.shot.data.subtitleEndSec) ||
    (sel?.dur ?? 0);
  const words = sel?.subtitle
    ? wordTimings(sel.subtitle, subStart, subEnd) : [];
  const activeWord = activeWordIndex(words, localSec);
  const proxy = props.proxy ?? "half";
  const cycleProxy = () => props.onProxy?.(
    proxy === "full" ? "half"
      : proxy === "half" ? "quarter" : "full");
  const proxyScale = proxy === "full" ? 1
    : proxy === "half" ? 0.5 : 0.25;
  return (
    <main className="flex min-h-0 min-w-0 u-mf flex-col gap-1 overflow-hidden bg-surface p-2">
      <div className="flex shrink-0 items-center gap-2 px-1">
        <span className="text-xs tabular-nums text-dim">
          {props.aspect.width > 0
            ? `${props.aspect.width}×${props.aspect.height}`
            : props.aspect.key} · {EDITOR_FPS}fps</span>
        <span className="u-mf" />
        <span className="text-xs tabular-nums text-dim">
          {timecodeSec(props.time)} / {fmt(props.total)}</span>
      </div>
      <div ref={stageRef} className="relative flex min-h-0 min-w-0 flex-1 u-cc overflow-hidden rounded-card bg-stage">
        <div aria-label={`节目监视器 ${props.aspect.key}`}
          className="relative max-h-full max-w-full shrink-0 overflow-hidden bg-stage"
          style={{ aspectRatio: String(props.aspect.ratio),
            width: stageBox.w > 0 ? `${stageBox.w}px` : "100%",
            height: stageBox.h > 0 ? `${stageBox.h}px` : "100%" }}>
          {props.fit === "blur" &&
            (pvUrl ?? (sel?.media.hasVideo ? sel.media.url : null)) && (
            <video aria-hidden="true" muted playsInline
              preload="metadata"
              src={pvUrl ?? sel?.media.url ?? undefined}
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
          )}
          <div className="absolute inset-0 flex u-cc"
            style={{ filter: sel ? filterCss(sel.shot.data) : "none",
              opacity: anim.opacity,
              transform: `${anim.transform} scale(${sel?.shot.data.frameScale || 1}) translate(${sel?.shot.data.frameX || 0}%, ${sel?.shot.data.frameY || 0}%)` }}>
            {pv ? (
              pvMedia?.hasVideo && pvMedia.url ? (
                <video key={pv.id} src={pvMedia.url}
                  poster={pvMedia.poster ?? undefined} controls
                  className={`h-full w-full ${fitCls}`} playsInline
                  aria-label={`素材预览 ${pv.title || pv.kind}`} />
              ) : <p className="text-sm text-dim">
                缺失：该素材没有真视频，图片不进剪辑</p>
            ) : sel?.media.kind === "video" && sel.media.url ? (
              <video ref={props.videoRef} key={sel.shot.id}
                src={sel.media.url}
                poster={sel.media.poster ?? undefined}
                className={`h-full w-full ${fitCls}`} playsInline
                preload={proxy === "full" ? "auto" : "metadata"}
                style={proxyScale < 1 ? {
                  imageRendering: "auto",
                  filter: `blur(${proxy === "quarter" ? 0.4 : 0.15}px)`,
                } : undefined}
                aria-label={`预览片段 ${sel.index + 1}`} />
            ) : (
              <p className="px-4 text-center text-sm text-dim">
                {sel
                  ? `缺失：片段 ${sel.index + 1} 还没有真视频，不用图片顶替`
                  : "还没有镜头卡"}</p>
            )}
          </div>
          {props.safe && (<>
            <span aria-hidden="true" title="动作安全区"
              className="pointer-events-none absolute inset-[5%] rounded border border-dashed border-accent" />
            <span aria-hidden="true" title="字幕安全区"
              className="pointer-events-none absolute inset-x-[8%] bottom-[8%] top-[70%] rounded border border-dashed border-success" />
            <span aria-hidden="true" title="平台遮挡区（自有规则）"
              className="pointer-events-none absolute inset-y-0 right-0 w-[14%] bg-danger-soft opacity-40" />
          </>)}
          {!pv && sel?.subtitle && (
            <span data-i18n-ignore aria-label={sel.subtitle}
              className="pointer-events-none absolute left-1/2 w-max max-w-[92%] -translate-x-1/2 overflow-hidden text-ellipsis whitespace-nowrap text-center font-semibold"
              style={{ fontSize: `${Number(sel.shot.data.subtitleFontPx) || 13}px`,
                color: sel.shot.data.subtitleColor || CONTENT_PAPER,
                textShadow: SUBTITLE_TEXT_SHADOW,
                WebkitTextStroke: "0.5px rgba(0,0,0,0.9)",
                bottom: `${subtitleBottomPct(sel.shot.data)}%` }}>
              {words.length ? words.map((w, i) => (
                <span key={i} className={i === activeWord
                  ? "text-accent" : undefined}>{w.text}</span>
              )) : sel.subtitle}</span>
          )}
          {pv && (
            <span className="absolute left-2 top-2 rounded bg-surface px-2 py-0.5 text-xs">
              素材预览 · {pv.title || pv.kind}
              {pvMedia ? ` · ${pvMedia.label}` : ""}</span>
          )}
          {!pv && sel && (
            <span className="absolute left-2 top-2 rounded bg-surface px-2 py-0.5 text-xs font-semibold"
              aria-label={`片段媒体状态 ${sel.media.label}`}>
              {sel.media.hasVideo ? "真视频"
                : `缺失 · ${sel.media.label}`}
              {sel.media.hasVideo && sel.media.label !== "真视频"
                ? ` · ${sel.media.label}` : ""}</span>
          )}
        </div>
      </div>
      <ScrollRow label="播放控制" arrows={false} className="shrink-0"
        contentClassName="items-center gap-1 u-kids0 u-fl0">
        <IconButton size={44} aria-label="上一镜"
          data-tooltip-text="上一镜"
          onClick={() => props.onSeek(
            Math.max(0, (sel?.start ?? 0) - 0.01))}>
          <SkipBack size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} aria-label="上一帧"
          data-tooltip-text="上一帧 ←"
          onClick={() => props.onSeek(props.time - FRAME_SEC)}>
          <StepBack size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44}
          aria-label={props.playing ? "暂停预览" : "播放预览"}
          data-tooltip-text={props.playing
            ? "暂停预览 Space" : "播放预览 Space"}
          onClick={props.onToggle}>
          {props.playing
            ? <Pause size={ICON_SIZE.md} fill="currentColor" />
            : <Play size={ICON_SIZE.md} fill="currentColor" />}
        </IconButton>
        <IconButton size={44} aria-label="下一帧"
          data-tooltip-text="下一帧 →"
          onClick={() => props.onSeek(props.time + FRAME_SEC)}>
          <StepForward size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} aria-label="下一镜"
          data-tooltip-text="下一镜"
          onClick={() => props.onSeek(
            Math.min(props.total, (sel?.start ?? 0) + (sel?.dur ?? 0)))}>
          <SkipForward size={ICON_SIZE.md} /></IconButton>
        <span className="shrink-0 text-xs tabular-nums text-dim">
          {fmt(props.time)} / {fmt(props.total)}</span>
        <label className="flex shrink-0 items-center gap-1 u-xs-dim">
          <Volume2 size={ICON_SIZE.xs} aria-hidden="true" />
          <Slider dense label="预览音量" min={0} max={1} step={0.05}
            value={props.volume} className="w-16"
            onChange={props.onVolume} />
        </label>
        <span className="u-mf" />
        <IconButton size={36} active={props.safe}
          aria-pressed={props.safe} aria-label="安全框"
          data-tooltip-text="安全框" onClick={props.onSafe}>
          <Frame size={ICON_SIZE.sm} /></IconButton>
        <ToggleChip size="sm" aria-label="代理清晰度"
          aria-pressed={proxy !== "full"}
          data-tooltip-text={`代理清晰度 ${PROXY_LABEL[proxy]}`}
          onClick={cycleProxy}>
          <Gauge size={ICON_SIZE.xs} />{PROXY_LABEL[proxy]}
        </ToggleChip>
        <IconButton size={44} aria-label="全屏预览"
          data-tooltip-text="全屏预览"
          onClick={props.onFullscreen}>
          <Maximize size={ICON_SIZE.md} /></IconButton>
      </ScrollRow>
      <ScrollRow label="画幅与适配" arrows={false} className="shrink-0"
        contentClassName="items-center gap-1 u-kids0 u-fl0">
        <Proportions size={ICON_SIZE.xs} aria-hidden="true"
          className="shrink-0 text-dim" />
        <span className="flex shrink-0 items-center gap-1" role="group"
          aria-label="项目画幅">
          {ASPECTS.map((a) => (
            <ToggleChip key={a.key} size="sm"
              active={props.aspect.key === a.key}
              aria-pressed={props.aspect.key === a.key}
              aria-label={`画幅 ${a.key}`}
              onClick={() => props.onAspect(a.key)}>{a.key}</ToggleChip>
          ))}
        </span>
        <span className="flex shrink-0 items-center gap-1" role="group"
          aria-label="画面适配">
          {([["contain", "完整显示", Maximize2],
            ["cover", "填满裁切", Crop],
            ["blur", "模糊背景", Droplets]] as const)
            .map(([k, label, Icon]) => (
            <IconButton key={k} size={36} active={props.fit === k}
              aria-pressed={props.fit === k}
              aria-label={`画面适配 ${label}`}
              data-tooltip-text={label}
              onClick={() => props.onFit(k)}>
              <Icon size={ICON_SIZE.sm} />
            </IconButton>
          ))}
        </span>
      </ScrollRow>
    </main>
  );
}

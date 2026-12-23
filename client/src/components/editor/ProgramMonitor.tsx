// Program monitor: the stage box carries the project
// aspect-ratio and fills the limiting stage dimension, so a
// vertical clip in a landscape project still fills the frame
// height. Aspect + fit controls live in ONE grouped row under
// the transport (never split across wrapped rows). Fit modes:
// contain (default) / cover / blurred background.
import {
  ChevronLeft, ChevronRight, Maximize, Pause, Play, Volume2,
} from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  ASPECTS, SUBTITLE_TEXT_SHADOW, stageBoxSize, subtitleBottomPct,
  type AspectInfo, type AspectKey,
}
  from "../../lib/editor-model";
import { CONTENT_PAPER, ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { IconButton, ToggleChip } from "../ui/Button";
import { ScrollRow } from "../ui/ScrollRow";
import { Slider } from "../ui/Toggles";
import { resolveShotMedia } from "../../lib/shot-media";
import { filterCss, fmt, type EditorClip, type FitMode } from "./shared";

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
}) {
  const sel = props.sel;
  const pv = props.previewNode;
  const pvMedia = pv ? resolveShotMedia(pv) : null;
  // Editor preview is real video only: an image node (or a
  // shot without a clip) previews as 缺失, never as a picture.
  const pvUrl = pvMedia?.hasVideo ? pvMedia.url : null;
  const fitCls = props.fit === "cover" ? "object-cover"
    : "object-contain";
  // #585: no container-query units (old WebView drops them and
  // the stage collapses). Measure the stage box in JS instead;
  // ResizeObserver where present, window resize as fallback.
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStageSize((prev) => {
      const w = el.clientWidth, h = el.clientHeight;
      return prev.w === w && prev.h === h ? prev : { w, h };
    });
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const stageBox = stageBoxSize(stageSize.w, stageSize.h,
    props.aspect.ratio);
  return (
    <main className="flex min-h-0 min-w-0 u-mf flex-col gap-1 overflow-hidden p-2">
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
              transform: sel
                ? `scale(${sel.shot.data.frameScale || 1}) translate(${sel.shot.data.frameX || 0}%, ${sel.shot.data.frameY || 0}%)`
                : undefined }}>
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
                preload="metadata"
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
            <span data-i18n-ignore
              className="pointer-events-none absolute left-1/2 w-max max-w-[92%] -translate-x-1/2 overflow-hidden text-ellipsis whitespace-nowrap text-center font-semibold"
              style={{ fontSize: `${Number(sel.shot.data.subtitleFontPx) || 13}px`,
                color: sel.shot.data.subtitleColor || CONTENT_PAPER,
                textShadow: SUBTITLE_TEXT_SHADOW,
                WebkitTextStroke: "0.5px rgba(0,0,0,0.9)",
                bottom: `${subtitleBottomPct(sel.shot.data)}%` }}>
              {sel.subtitle}</span>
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
        contentClassName="items-center gap-1 [&>*]:shrink-0 [--scroll-fade-left:0px]">
        <IconButton size={44} aria-label="上一镜"
          onClick={() => props.onSeek(
            Math.max(0, (sel?.start ?? 0) - 0.01))}>
          <ChevronLeft size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44}
          aria-label={props.playing ? "暂停预览" : "播放预览"}
          onClick={props.onToggle}>
          {props.playing ? <Pause size={ICON_SIZE.md} />
            : <Play size={ICON_SIZE.md} />}</IconButton>
        <IconButton size={44} aria-label="下一镜"
          onClick={() => props.onSeek(
            Math.min(props.total, (sel?.start ?? 0) + (sel?.dur ?? 0)))}>
          <ChevronRight size={ICON_SIZE.md} /></IconButton>
        <span className="shrink-0 text-xs tabular-nums text-dim">
          {fmt(props.time)} / {fmt(props.total)}</span>
        <label className="flex shrink-0 items-center gap-1 u-xs-dim">
          <Volume2 size={ICON_SIZE.xs} />
          <Slider dense label="预览音量" min={0} max={1} step={0.05}
            value={props.volume} className="w-16"
            onChange={props.onVolume} />
        </label>
        <span className="u-mf" />
        <ToggleChip size="sm" active={props.safe}
          aria-pressed={props.safe} aria-label="安全框"
          onClick={props.onSafe}>安全框</ToggleChip>
        <IconButton size={44} aria-label="全屏预览"
          onClick={props.onFullscreen}>
          <Maximize size={ICON_SIZE.md} /></IconButton>
      </ScrollRow>
      <ScrollRow label="画幅与适配" arrows={false} className="shrink-0"
        contentClassName="items-center gap-1 [&>*]:shrink-0 [--scroll-fade-left:0px]">
        <span className="shrink-0 u-xs-dim">画幅</span>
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
          {([["contain", "完整显示"], ["cover", "填满裁切"],
            ["blur", "模糊背景"]] as const).map(([k, label]) => (
            <ToggleChip key={k} size="sm" active={props.fit === k}
              aria-pressed={props.fit === k}
              aria-label={`画面适配 ${label}`}
              onClick={() => props.onFit(k)}>{label}</ToggleChip>
          ))}
        </span>
      </ScrollRow>
    </main>
  );
}

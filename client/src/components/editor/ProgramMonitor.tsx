// Program monitor (v1.6.81): the stage box carries the project
// aspect-ratio, so a vertical project is centred with side bars
// and never cropped by a landscape frame. Fit modes: contain
// (default) / cover / blurred background.
import {
  ChevronLeft, ChevronRight, Maximize, Pause, Play, Volume2,
} from "lucide-react";
import type { RefObject } from "react";
import { ASPECTS, type AspectInfo, type AspectKey }
  from "../../lib/editor-model";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { IconButton, ToggleChip } from "../ui/Button";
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
  const pvUrl = pvMedia?.url ?? pv?.imageUrl ?? pv?.thumbUrl;
  const fitCls = props.fit === "cover" ? "object-cover"
    : "object-contain";
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-1 p-2">
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-card bg-stage [container-type:size]">
        <div aria-label={`节目监视器 ${props.aspect.key}`}
          className="relative max-h-full overflow-hidden bg-stage"
          style={{ aspectRatio: String(props.aspect.ratio),
            width: `min(100cqw, calc(100cqh * ${props.aspect.ratio}))` }}>
          {props.fit === "blur" && (sel?.media.poster ?? pvUrl) && (
            <img src={sel?.media.poster ?? pvUrl ?? ""} alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" loading="lazy" decoding="async" />
          )}
          <div className="absolute inset-0 flex items-center justify-center"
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
              ) : pvUrl ? (
                <img src={pvUrl} alt={`素材预览 ${pv.title || pv.kind}`}
                  className={`h-full w-full ${fitCls}`} loading="lazy" decoding="async" />
              ) : <p className="text-sm text-dim">该素材无画面</p>
            ) : sel?.media.kind === "video" && sel.media.url ? (
              <video ref={props.videoRef} key={sel.shot.id}
                src={sel.media.url}
                poster={sel.media.poster ?? undefined}
                className={`h-full w-full ${fitCls}`} playsInline
                preload="metadata"
                aria-label={`预览片段 ${sel.index + 1}`} />
            ) : sel?.media.poster ? (
              <img src={sel.media.poster}
                alt={`片段 ${sel.index + 1} 预览`}
                className={`h-full w-full ${fitCls}`}
                loading="lazy" decoding="async" />
            ) : (
              <p className="text-sm text-dim">
                {sel ? "这一镜还没有素材" : "还没有镜头卡"}</p>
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
            <span data-i18n-ignore className="absolute inset-x-3 bottom-2 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-surface px-2 py-1 text-center text-xs"
              style={{ fontSize: `${Number(sel.shot.data.subtitleFontPx) || 13}px`,
                color: sel.shot.data.subtitleColor || undefined,
                bottom: `${Number(sel.shot.data.subtitleBottomPct) || 3}%` }}>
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
              {sel.media.hasVideo ? "真视频" : sel.media.label}
              {sel.media.hasVideo && sel.media.label !== "真视频"
                ? ` · ${sel.media.label}` : ""}</span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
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
        <span className="text-xs tabular-nums text-dim">
          {fmt(props.time)} / {fmt(props.total)}</span>
        <label className="flex items-center gap-1 text-xs text-dim">
          <Volume2 size={ICON_SIZE.xs} />
          <Slider dense label="预览音量" min={0} max={1} step={0.05}
            value={props.volume} className="w-20"
            onChange={props.onVolume} />
        </label>
        <ToggleChip size="sm" active={props.safe}
          aria-pressed={props.safe} aria-label="安全框"
          onClick={props.onSafe}>安全框</ToggleChip>
        {ASPECTS.map((a) => (
          <ToggleChip key={a.key} size="sm"
            active={props.aspect.key === a.key}
            aria-pressed={props.aspect.key === a.key}
            aria-label={`画幅 ${a.key}`}
            onClick={() => props.onAspect(a.key)}>{a.key}</ToggleChip>
        ))}
        {([["contain", "完整显示"], ["cover", "填满裁切"],
          ["blur", "模糊背景"]] as const).map(([k, label]) => (
          <ToggleChip key={k} size="sm" active={props.fit === k}
            aria-pressed={props.fit === k} aria-label={`画面适配 ${label}`}
            onClick={() => props.onFit(k)}>{label}</ToggleChip>
        ))}
        <IconButton size={44} aria-label="全屏预览"
          onClick={props.onFullscreen}>
          <Maximize size={ICON_SIZE.md} /></IconButton>
      </div>
    </main>
  );
}

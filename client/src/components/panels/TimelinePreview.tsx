// Timeline preview (v1.4.0 split from TimelinePanel.tsx;
// subject panel moved to SubjectPanel.tsx in v1.4.4).
import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { clamp, parseDurationSeconds } from "../../lib/core";
import { linkedOfKind, shotImageNode, shotSeqLabel, shotThumbUrl } from "../../lib/node-utils";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { parseVolumeDb } from "../../lib/video";
import { ChevronLeft, ChevronRight, Clapperboard, Pause, Play, X } from "lucide-react";
import { useDialogKeyboard } from "../ui";
import { useEffect, useRef, useState } from "react";

/** Timeline preview: plays shots in order — image, subtitle, linked audio. */
export function TimelinePreview(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onSelect: (shot: CanvasNode) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const dialogRef = useDialogKeyboard(props.onClose);
  const shot = props.shots[Math.min(index, props.shots.length - 1)];
  const shotDur = shot ? clamp(parseDurationSeconds(shot.data.duration) || 3, 2, 10) : 3;
  useEffect(() => { setElapsed(0); }, [index]);
  useEffect(() => {
    if (!playing || !shot) return;
    const t = window.setInterval(() => setElapsed((v) => v + 0.1), 100);
    return () => window.clearInterval(t);
  }, [playing, shot]);
  useEffect(() => {
    if (elapsed < shotDur) return;
    if (index < props.shots.length - 1) setIndex(index + 1);
    else setPlaying(false);
  }, [elapsed, shotDur, index, props.shots.length]);
  const linkedAudio = shot ? linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]).find((a) => a.imageUrl) : undefined;
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const db = parseVolumeDb(linkedAudio?.data.volume);
    el.volume = db == null ? 1 : clamp(Math.pow(10, db / 20), 0, 1);
    if (playing) void el.play().catch(() => undefined);
    else el.pause();
  }, [playing, index, linkedAudio?.id, linkedAudio?.data.volume]);
  if (!shot) return null;
  const thumb = shotThumbUrl(shot, props.nodes, props.edges);
  const animSrc = shotImageNode(shot, props.nodes, props.edges);
  const animSettings = animSrc ? animSettingsOf(animSrc.data) : null;
  const animTr =
    animSettings && animSettings.preset !== "none"
      ? animTransform(
          animSettings.preset,
          animProgressAt(elapsed, animSettings),
          animSettings.intensity,
          animSettings.easing,
        )
      : null;
  const subjects = linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]);
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="时间线预览" className="absolute inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm">
      <div className="flex items-center gap-2 px-4 pt-safe-offset-3 text-white">
        <p className="flex-1 truncate text-sm font-semibold">
          镜 {shotSeqLabel(shot, index)} · {shot.title || "未命名镜头"}
          <span className="ml-2 text-xs font-normal text-white/60">{index + 1}/{props.shots.length}{subjects.length ? ` · ${subjects.map((x) => x.title || "主体").join("、")}` : ""}{index < props.shots.length - 1 ? ` · 转场 ${shot.data.transition || "硬切"}` : ""}</span>
        </p>
        <button type="button" aria-label="定位到当前镜头卡" onClick={() => { props.onSelect(shot); props.onClose(); }} className="shrink-0 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium">定位到卡</button>
        <button type="button" aria-label="关闭时间线预览" onClick={props.onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12">
          <X size={17} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 px-4 py-3">
        {thumb ? (
          <img
            src={thumb}
            alt={`${shot.title || "镜头"}预览图`}
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-2xl object-contain"
            style={
              animTr
                ? {
                    transform: animCssTransform(animTr),
                    opacity: animTr.opacity,
                    transition: "transform 100ms linear, opacity 100ms linear",
                  }
                : undefined
            } loading="lazy" decoding="async" />
        ) : (
          <div className="flex h-full items-center justify-center text-white/50"><Clapperboard size={44} /></div>
        )}
        {(shot.data.dialogue ?? "").trim() && (
          <p className="absolute inset-x-4 bottom-5 mx-auto w-fit max-w-[92%] rounded-xl bg-black/65 px-4 py-2 text-center text-base font-semibold leading-snug text-white">
            {shot.data.dialogue}
          </p>
        )}
      </div>
      <div className="px-4 pb-safe-offset-4">
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-100" style={{ width: `${clamp((elapsed / shotDur) * 100, 0, 100)}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <button type="button" aria-label="上一镜" disabled={index === 0} onClick={() => setIndex(Math.max(0, index - 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={playing ? "暂停预览" : "播放预览"}
            onClick={() => {
              if (!playing && index === props.shots.length - 1 && elapsed >= shotDur) { setIndex(0); setElapsed(0); }
              setPlaying((v) => !v);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]"
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" aria-label="下一镜" disabled={index >= props.shots.length - 1} onClick={() => setIndex(Math.min(props.shots.length - 1, index + 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronRight size={18} />
          </button>
          <span className="ml-2 text-xs tabular-nums text-white/60">{shot.data.duration || `${shotDur} 秒`}{animSettings && animLabel(animSettings) ? ` · 动画 ${animLabel(animSettings)}` : ""}{linkedAudio ? ` · 音频「${linkedAudio.title || "音频"}」` : ""}</span>
        </div>
      </div>
      {linkedAudio?.imageUrl && <audio key={linkedAudio.id} ref={audioRef} src={linkedAudio.imageUrl} preload="auto" />}
    </div>
  );
}

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */

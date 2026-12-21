// Timeline preview (v1.4.0 split from TimelinePanel.tsx;
// subject panel moved to SubjectPanel.tsx in v1.4.4).
import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { clamp, parseDurationSeconds } from "../../lib/primitives";
import { linkedOfKind, shotImageNode, shotSeqLabel, shotThumbUrl } from "../../lib/node-utils";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { parseVolumeDb } from "../../lib/video";
import { easedProgress, keyframeEasingOf } from "../../lib/timeline-keyframes";
import { ChevronLeft, ChevronRight, Clapperboard, Pause, Play, X } from "lucide-react";
import { useDialogKeyboard } from "../ui/Dialog";
import { Button, IconButton } from "../ui/Button";
import { useEffect, useMemo, useRef, useState } from "react";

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
  // #403: link scans memoised per shot, not per 100ms tick.
  const linked = useMemo(() => shot ? {
    audio: linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]).find((a) => a.imageUrl),
    subjects: linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]),
    thumb: shotThumbUrl(shot, props.nodes, props.edges),
    animSrc: shotImageNode(shot, props.nodes, props.edges),
  } : null, [shot?.id, props.nodes, props.edges]);
  const linkedAudio = linked?.audio;
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const db = parseVolumeDb(linkedAudio?.data.volume);
    el.volume = db == null ? 1 : clamp(Math.pow(10, db / 20), 0, 1);
    if (playing) void el.play().catch(() => undefined); // accompaniment only: autoplay rejection leaves a silent visual preview, nothing is lost
    else el.pause();
  }, [playing, index, linkedAudio?.id, linkedAudio?.data.volume]);
  if (!shot) return null;
  const thumb = linked?.thumb ?? null;
  const animSrc = linked?.animSrc ?? null;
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
  const subjects = linked?.subjects ?? [];
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="时间线预览" className="absolute inset-0 z-dialog flex flex-col bg-stage-overlay dialog-backdrop backdrop-blur-sm">
      <div className="flex items-center gap-2 px-4 pt-safe-offset-3 text-on-solid">
        <p className="flex-1 truncate text-sm font-semibold" title={`镜 ${shotSeqLabel(shot, index)} · ${shot.title || "未命名镜头"} ${index + 1}/${props.shots.length}${subjects.length ? ` · ${subjects.map((x) => x.title || "主体").join("、")}` : ""}${index < props.shots.length - 1 ? ` · 转场 ${shot.data.transition || "叠化"}` : ""}`}>
          镜 {shotSeqLabel(shot, index)} · {shot.title || "未命名镜头"}
          <span className="ml-2 text-xs font-normal text-on-solid-dim">{index + 1}/{props.shots.length}{subjects.length ? ` · ${subjects.map((x) => x.title || "主体").join("、")}` : ""}{index < props.shots.length - 1 ? ` · 转场 ${shot.data.transition || "叠化"}` : ""}</span>
        </p>
        <Button aria-label="定位到当前镜头卡" onClick={() => { props.onSelect(shot); props.onClose(); }} variant="overlay" size="sm" className="shrink-0 py-1.5 text-xs bg-solid-fill">定位到卡</Button>
        <IconButton aria-label="关闭时间线预览" onClick={props.onClose} variant="overlayStrong" className="shrink-0 justify-center bg-solid-fill">
          <X size={17} />
        </IconButton>
      </div>
      <div className="relative min-h-0 flex-1 px-4 py-3">
        {thumb ? (
          <img
            src={thumb}
            alt={`${shot.title || "镜头"}预览图`}
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-card object-contain"
            style={
              animTr
                ? {
                    transform: animCssTransform(animTr),
                    opacity: animTr.opacity,
                    transition: "transform var(--dur-micro) linear, opacity var(--dur-micro) linear",
                  }
                : undefined
            } loading="lazy" decoding="async" />
        ) : (
          <div className="flex h-full items-center justify-center text-on-solid-faint"><Clapperboard size={44} /></div>
        )}
        {(shot.data.dialogue ?? "").trim() && (
          <p className="absolute inset-x-4 bottom-5 mx-auto w-fit max-w-[92%] rounded-xl bg-overlay-strong px-4 py-2 text-center text-base font-semibold leading-snug text-on-solid">
            {shot.data.dialogue}
          </p>
        )}
      </div>
      <div className="px-4 pb-safe-offset-4">
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-solid-fill-hover">
          <div className="h-full rounded-full bg-accent trans-width dur-micro" style={{ width: `${easedProgress(elapsed / shotDur, keyframeEasingOf(shot.data.keyframeEasing)) * 100}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <IconButton aria-label="上一镜" disabled={index === 0} onClick={() => setIndex(Math.max(0, index - 1))} variant="overlayStrong" size={40} className="justify-center bg-solid-fill">
            <ChevronLeft size={17} />
          </IconButton>
          <IconButton
            aria-label={playing ? "暂停预览" : "播放预览"}
            onClick={() => {
              if (!playing && index === props.shots.length - 1 && elapsed >= shotDur) { setIndex(0); setElapsed(0); }
              setPlaying((v) => !v);
            }}
            variant="accent" size={44} className="justify-center"
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </IconButton>
          <IconButton aria-label="下一镜" disabled={index >= props.shots.length - 1} onClick={() => setIndex(Math.min(props.shots.length - 1, index + 1))} variant="overlayStrong" size={40} className="justify-center bg-solid-fill">
            <ChevronRight size={17} />
          </IconButton>
          <span className="ml-2 text-xs tabular-nums text-on-solid-dim">{shot.data.duration || `${shotDur} 秒`}{animSettings && animLabel(animSettings) ? ` · 动画 ${animLabel(animSettings)}` : ""}{linkedAudio ? ` · 音频「${linkedAudio.title || "音频"}」` : ""}</span>
        </div>
      </div>
      {linkedAudio?.imageUrl && <audio key={linkedAudio.id} ref={audioRef} src={linkedAudio.imageUrl} preload="auto" />}
    </div>
  );
}

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */

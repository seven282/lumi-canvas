// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { clamp, parseDurationSeconds } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { linkedOfKind, shotImageNode, shotSeqLabel, shotThumbUrl, waveformPeaks } from "../../lib/node-utils";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { audioMixHint, dialogueFit, formatTimecode, parseVolumeDb, shotTimeRanges } from "../../lib/video";
import { SafeImage } from "../canvas/SafeImage";
import { Chip, Input } from "../ui";
import { KEYFRAME_EASINGS, KEYFRAME_STOPS, TRANSITION_PRESETS, keyframeEasingOf, parseKeyframes, resamplePeaks, SUBTITLE_SIZES, SUBTITLE_STYLES, subtitleStyleOf, toggleKeyframe, transitionPresetOf } from "../../lib/timeline-keyframes";
import { AssetsHeader } from "./BoardMenu";
import { analyzeShotRhythm } from "../../lib/video-rhythm";
import { suggestMusic } from "../../lib/music-suggest";
import { EmotionCurve, ExportNamingPicker } from "./TimelineInsights";
import { TimelineDialogue } from "./TimelineDialogue";
import { TimelineDeps } from "./TimelineDeps";
import { TimelineVoice } from "./TimelineVoice";
import { TimelineCheck } from "./TimelineCheck";
import { useQuery } from "@tanstack/react-query";
import { AudioLines, ChevronLeft, ChevronRight, Clapperboard, Film, Fingerprint, Pause, Play, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ChevronUpIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

/** The card whose picture represents a shot on the timeline: the
 *  shot's own image, else its first frame, else a linked subject /
 *  character / image card. Its animation settings ride along. */
export function TimelinePanel(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedId: number | null;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
  onMove: (shot: CanvasNode, dir: -1 | 1) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onPreview: () => void;
  onExportSrt: () => void;
  onExportAss: () => void;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
  onApplySubtitleStyle: (styleKey: string) => void;
  onApplySubtitleSize: (sizeKey: string) => void;
  onExportEditList: () => void;
  onExportStoryboardBatch: () => void;
  onApplyMusic: (targets: CanvasNode[], soundLine: string) => void;
  boardName: string;
  showNotice: (t: string) => void;
  onAddShot: () => void;
  onClose: () => void;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  const totalSec = props.shots.reduce((sum, s) => sum + parseDurationSeconds(s.data.duration), 0);
  const ranges = shotTimeRanges(props.shots.map((x) => parseDurationSeconds(x.data.duration)));
  const widths = props.shots.map((shot) =>
    Math.round(clamp(104 + parseDurationSeconds(shot.data.duration) * 22, 112, 240)),
  );
  const unchecked = props.shots.filter((x) => !x.data.qcVerdict || x.data.qcVerdict === "未检").length;
  const needsFix = props.shots.filter((x) => x.data.qcVerdict === "需修复").length;
  return (
    <section
      aria-label="时间线"
      className="glass-panel banner-in absolute inset-x-2 bottom-safe-offset-20 z-30 max-h-[64%] overflow-y-auto rounded-[20px] sm:inset-x-4 sm:bottom-[64px]"
    >
      <div className="flex items-center gap-2 px-3.5 pt-2.5">
        <Film size={15} className="shrink-0 text-[var(--accent)]" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          时间线
          <span className="ml-2 text-xs font-normal tabular-nums text-[var(--dim)]">
            {props.shots.length} 镜{totalSec > 0 ? ` · 约 ${formatTimecode(totalSec)}` : ""}
            {props.shots.length > 0 && unchecked > 0 ? ` · 未质检 ${unchecked}` : ""}
            {needsFix > 0 ? ` · 需修复 ${needsFix}` : ""}
          </span>
        </h2>
        {props.shots.length > 0 && (
          <>
            <button
              type="button"
              aria-label="导出字幕 SRT"
              onClick={props.onExportSrt}
              className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium sm:flex"
            >
              字幕 SRT
            </button>
            <button
              type="button"
              aria-label="导出带样式字幕 ASS"
              onClick={props.onExportAss}
              className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium sm:flex"
            >
              字幕 ASS
            </button>
            <button
              type="button"
              aria-label="导出剪辑清单"
              onClick={props.onExportEditList}
              className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium sm:flex"
            >
              剪辑清单
            </button>
            <button
              type="button"
              aria-label="分镜批量导出 ZIP：分镜表、提示词包、说明和分镜图打包"
              onClick={props.onExportStoryboardBatch}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium"
            >
              分镜批量导出
            </button>
            <button
              type="button"
              aria-label="预览播放时间线"
              onClick={props.onPreview}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
            >
              <Play size={13} /> 预览
            </button>
          </>
        )}
        {!props.readOnly && (
          <button type="button" aria-label="在时间线末尾新建镜头" onClick={props.onAddShot} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium">
            <Plus size={13} /> 镜头
          </button>
        )}
        <button type="button" aria-label="关闭时间线" onClick={props.onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]">
          <X size={15} />
        </button>
      </div>
      {props.shots.length >= 2 && (() => {
        const rhythm = analyzeShotRhythm(props.shots.map((s) => parseDurationSeconds(s.data.duration)));
        return (
          <p aria-label="镜头节奏分析" className="px-3.5 pt-1 text-xs leading-relaxed text-[var(--dim)]">
            节奏分析：平均 {rhythm.avgSec}s · 中位 {rhythm.medianSec}s · 最长第 {rhythm.longestIndex + 1} 镜 {rhythm.longestSec}s · 最短 {rhythm.shortestSec}s — {rhythm.verdict}
          </p>
        );
      })()}
      {props.shots.length > 0 && (() => {
        const music = suggestMusic(props.shots, props.shots.map((s) => parseDurationSeconds(s.data.duration)));
        const emptySound = props.shots.filter((s) => !(s.data.sound ?? "").trim());
        return (
          <div aria-label="配乐建议" className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 pt-1 text-xs leading-relaxed text-[var(--dim)]">
            <span className="min-w-0">
              配乐建议：{music.mood} · {music.style} · {music.bpm} BPM · {music.instruments}（{music.reason}）
            </span>
            {!props.readOnly && emptySound.length > 0 && (
              <button type="button"
                aria-label={`把配乐建议写入 ${emptySound.length} 个还没填音效配乐的镜头`}
                onClick={() => props.onApplyMusic(emptySound, music.soundLine)}
                className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]">
                写入空缺镜（{emptySound.length}）
              </button>
            )}
          </div>
        );
      })()}
      <EmotionCurve shots={props.shots} selectedId={props.selectedId} onSelect={props.onSelect} />
      <TimelineDialogue shots={props.shots} nodes={props.nodes} edges={props.edges} boardName={props.boardName} showNotice={props.showNotice} />
      <TimelineDeps shots={props.shots} nodes={props.nodes} edges={props.edges} onSelect={props.onSelect} />
      <TimelineVoice shots={props.shots} boardName={props.boardName} showNotice={props.showNotice} />
      <TimelineCheck shots={props.shots} boardName={props.boardName} readOnly={props.readOnly} onSelect={props.onSelect} onUpdateShotData={props.onUpdateShotData} showNotice={props.showNotice} />
      {props.shots.length > 0 && (
        <ExportNamingPicker boardName={props.boardName} showNotice={props.showNotice} />
      )}
      {props.shots.length === 0 ? (
        <p className="px-3.5 pb-3.5 pt-1 text-sm text-[var(--dim)]">
          还没有镜头卡。建镜头卡后会按镜号排成视频/字幕/音频三轨，可拖动调序、预览播放。
        </p>
      ) : (
        <div className="no-scrollbar overflow-x-auto px-3.5 pb-3 pt-2">
          <div className="flex gap-2" role="group" aria-label="视频轨">
            {props.shots.map((shot, i) => {
              const dur = parseDurationSeconds(shot.data.duration);
              const thumb = shotThumbUrl(shot, props.nodes, props.edges);
              const subjects = linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]);
              const active = props.selectedId === shot.id;
              const verdict = shot.data.qcVerdict;
              return (
                <div
                  key={shot.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => { setDragId(shot.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId == null || dragId === shot.id) return;
                    const list = [...props.shots];
                    const from = list.findIndex((x) => x.id === dragId);
                    const to = list.findIndex((x) => x.id === shot.id);
                    if (from < 0 || to < 0) return;
                    const [moved] = list.splice(from, 1);
                    if (!moved) return;
                    list.splice(to, 0, moved);
                    props.onReorder(list);
                    setDragId(null);
                  }}
                  className={`shrink-0 overflow-hidden rounded-2xl border ${active ? "border-[var(--selection)]" : "border-[var(--border)]"} bg-[var(--surface)] ${dragId === shot.id ? "opacity-50" : ""}`}
                  style={{ width: widths[i] }}
                >
                  <button
                    type="button"
                    aria-label={`定位到镜 ${shotSeqLabel(shot, i)}「${shot.title || "未命名镜头"}」`}
                    onClick={() => props.onSelect(shot)}
                    className="block w-full text-left"
                  >
                    <span className="relative block h-[40px] bg-[var(--surface-2)] sm:h-[62px]">
                      {thumb ? (
                        <SafeImage src={thumb} alt="" compact className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[var(--dim)]"><Clapperboard size={20} /></span>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                        镜 {shotSeqLabel(shot, i)}
                      </span>
                      {verdict && verdict !== "未检" && (
                        <span className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white ${verdict === "通过" ? "bg-emerald-600/85" : verdict === "需修复" ? "bg-amber-600/90" : "bg-red-600/85"}`}>
                          {verdict}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                        {formatTimecode(ranges[i]?.start ?? 0)}
                      </span>
                      {dur > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] tabular-nums text-white">{shot.data.duration}</span>
                      )}
                      {parseKeyframes(shot.data.keyframes).map((stop) => (
                        <span
                          key={stop}
                          aria-hidden="true"
                          title={`关键帧 ${stop}%`}
                          className="absolute bottom-1 h-2 w-2 rotate-45 bg-[var(--accent)] ring-1 ring-white"
                          style={{ left: `calc(${stop}% - 4px)` }}
                        />
                      ))}
                    </span>
                    <span className="block truncate px-2 pt-1.5 text-xs font-semibold">{shot.title || "未命名镜头"}</span>
                    <span className="block truncate px-2 pb-1 text-[11px] text-[var(--dim)]">
                      {[
                        shot.data.shotSize,
                        shot.data.camera,
                        subjects.map((x) => x.title || "主体").join("、"),
                        (() => {
                          const src = shotImageNode(shot, props.nodes, props.edges);
                          const label = src ? animLabel(animSettingsOf(src.data)) : null;
                          return label ? `动画 ${label}` : "";
                        })(),
                      ]
                        .filter(Boolean)
                        .join(" · ") || shot.data.scene || "还没填内容"}
                    </span>
                  </button>
                  {!props.readOnly && (
                    <div className="flex items-center justify-between border-t border-[var(--border)] px-1 py-0.5">
                      <button type="button" aria-label={`把镜 ${shotSeqLabel(shot, i)} 前移`} disabled={i === 0} onClick={() => props.onMove(shot, -1)} className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] disabled:opacity-30">
                        <ChevronLeft size={14} />
                      </button>
                      <span aria-hidden="true" className="truncate text-[10px] text-[var(--dim)]">
                        {i < props.shots.length - 1 ? `转场 ${shot.data.transition || "硬切"}` : `${i + 1}/${props.shots.length}`}
                      </span>
                      <button type="button" aria-label={`把镜 ${shotSeqLabel(shot, i)} 后移`} disabled={i === props.shots.length - 1} onClick={() => props.onMove(shot, 1)} className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] disabled:opacity-30">
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="字幕轨">
            {props.shots.map((shot, i) => {
              const fit = dialogueFit(shot.data.dialogue ?? "", parseDurationSeconds(shot.data.duration));
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center overflow-hidden rounded-lg px-2 text-[11px] leading-tight ${
                    shot.data.dialogue
                      ? fit.level === "over"
                        ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                        : "bg-[var(--surface-2)] text-[var(--text)]"
                      : "bg-[var(--surface-2)] text-[var(--dim)] opacity-60"
                  }`}
                  title={shot.data.dialogue ? `${shot.data.dialogue}（${fit.hint}）` : "无台词"}
                >
                  <span className="truncate">{shot.data.dialogue ? `「${shot.data.dialogue}」` : "字幕 · 无台词"}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="音频轨">
            {props.shots.map((shot, i) => {
              const audios = linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]);
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center gap-1 overflow-hidden rounded-lg px-2 text-[11px] leading-tight ${
                    audios.length
                      ? "bg-[rgba(26,158,143,0.14)] text-[var(--text)]"
                      : "bg-[var(--surface-2)] text-[var(--dim)] opacity-60"
                  }`}
                  title={audios.length ? audios.map((a) => audioMixHint(a.data)).join("；") : "还没连音频卡"}
                >
                  <AudioLines size={11} className="shrink-0" />
                  {audios[0] && (audios[0].data.waveform ?? "").split(",").filter(Boolean).length >= 8 && (
                    <span aria-hidden="true" className="flex h-4 shrink-0 items-center gap-[1.5px]" title={`音频波形：${audios[0].title || "音频"}`}>
                      {resamplePeaks(waveformPeaks(audios[0]), 18).map((peak, bi) => (
                        <span key={bi} className="w-[2px] rounded-full bg-[var(--accent)]" style={{ height: `${Math.max(18, peak)}%` }} />
                      ))}
                    </span>
                  )}
                  <span className="truncate">
                    {audios.length
                      ? audios
                          .map((a) => {
                            const db = parseVolumeDb(a.data.volume);
                            return `${a.title || "音频"}${db != null ? ` ${db > 0 ? "+" : ""}${db}dB` : ""}`;
                          })
                          .join("、")
                      : shot.data.sound || "音频 · 未连"}
                  </span>
                </div>
              );
            })}
          </div>
          {!props.readOnly && (() => {
            const selectedShot = props.shots.find((s) => s.id === props.selectedId) ?? props.shots[0];
            if (!selectedShot) return null;
            const frames = parseKeyframes(selectedShot.data.keyframes);
            const styleKey = subtitleStyleOf(props.shots[0]?.data.subtitleStyle).key;
            return (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`镜头「${selectedShot.title || "未命名镜头"}」关键帧`}>
                  <span className="text-[11px] font-medium text-[var(--dim)]">
                    关键帧 · {selectedShot.title || "未命名镜头"}{frames.length > 0 ? `（${frames.length} 个）` : ""}
                  </span>
                  {KEYFRAME_STOPS.map((stop) => (
                    <Chip
                      key={stop}
                      label={`${stop}%`}
                      ariaLabel={`${frames.includes(stop) ? "移除" : "添加"} ${stop}% 关键帧`}
                      pressed={frames.includes(stop)}
                      onClick={() => props.onUpdateShotData(selectedShot, {
                        keyframes: toggleKeyframe(selectedShot.data.keyframes, stop),
                      })}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="关键帧缓动">
                  <span className="text-[11px] font-medium text-[var(--dim)]">缓动</span>
                  {KEYFRAME_EASINGS.map((easing) => (
                    <Chip
                      key={easing.key}
                      label={easing.label}
                      ariaLabel={`关键帧缓动：${easing.label}`}
                      pressed={keyframeEasingOf(selectedShot.data.keyframeEasing) === easing.key}
                      onClick={() => props.onUpdateShotData(selectedShot, {
                        keyframeEasing: easing.key,
                      })}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="转场预设">
                  <span className="text-[11px] font-medium text-[var(--dim)]">转场</span>
                  {TRANSITION_PRESETS.map((preset) => (
                    <Chip
                      key={preset.key}
                      label={preset.label}
                      ariaLabel={`转场预设：${preset.label}（剪辑清单导出带转场）`}
                      pressed={transitionPresetOf(selectedShot.data.transition)?.key === preset.key}
                      onClick={() => props.onUpdateShotData(selectedShot, {
                        transition: preset.label,
                      })}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="字幕样式">
                  <span className="text-[11px] font-medium text-[var(--dim)]">字幕样式</span>
                  {SUBTITLE_STYLES.map((style) => (
                    <Chip
                      key={style.key}
                      label={style.label}
                      ariaLabel={`字幕样式：${style.label}（ASS 导出带样式）`}
                      pressed={styleKey === style.key}
                      onClick={() => props.onApplySubtitleStyle(style.key)}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="字幕字号（全部镜头）">
                  <span className="text-[11px] font-medium text-[var(--dim)]">字幕字号</span>
                  {SUBTITLE_SIZES.map((size) => (
                    <Chip
                      key={size.key}
                      label={size.label}
                      ariaLabel={`字幕字号：${size.label}（应用到全部镜头，ASS 导出带字号）`}
                      pressed={(props.shots[0]?.data.subtitleSize ?? "standard") === size.key}
                      onClick={() => props.onApplySubtitleSize(size.key)}
                    />
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </section>
  );
}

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
    <div role="dialog" aria-modal="true" aria-label="时间线预览" className="absolute inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm">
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

/** Subject library （主体库）: every subject/character across projects,
 *  insert into this canvas or reference straight onto the selected shot. */
export function SubjectPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  readOnly: boolean;
  selectedShotTitle: string | null;
  onInsert: (id: number) => void;
  onInsertAndLink: (id: number) => void;
  onCreateSubject: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.listLibrary({}) });
  const items = (library.data?.items ?? []).filter(
    (it) =>
      (it.kind === "subject" || it.kind === "character") &&
      (!query.trim() || it.title.toLowerCase().includes(query.trim().toLowerCase()) || it.summary.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="主体库"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange} countLabel={`${items.length} 个主体`} onClose={props.onClose} />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]" style={{ transform: "translateY(-50%)" }} />
          <Input
            aria-label="搜索主体"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索主体…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!props.readOnly && (
          <button type="button" aria-label="新建主体卡" onClick={props.onCreateSubject} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
            <Plus size={13} /> 主体
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {library.isPending && <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">加载主体库…</p>}
        {!library.isPending && items.length === 0 && (
          <p className="px-3 py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
            还没有主体。建一张主体卡，挂多张参考图、写一致性提示词，镜头引用后生成自动带上。
          </p>
        )}
        {items.map((it) => (
          <div key={it.id} className="mb-1.5 flex items-center gap-2.5 rounded-2xl bg-[var(--surface-2)] p-2">
            {it.imageUrl ? (
              <SafeImage src={it.imageUrl} alt="" compact className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Fingerprint size={22} /></span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{it.title || "未命名主体"}</span>
              <span className="block truncate text-xs text-[var(--dim)]">{it.boardName} · {KIND_META[it.kind].label}</span>
              <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--dim)]">{it.summary || "还没写外观/提示词"}</span>
            </span>
            {!props.readOnly && (
              <span className="flex shrink-0 flex-col gap-1">
                <button type="button" aria-label={`把主体「${it.title || "未命名"}」放入当前画布`} onClick={() => props.onInsert(it.id)} className="rounded-full bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium">
                  放入画布
                </button>
                {props.selectedShotTitle && (
                  <button type="button" aria-label={`把主体「${it.title || "未命名"}」引用到当前镜头`} onClick={() => props.onInsertAndLink(it.id)} className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
                    引用到镜头
                  </button>
                )}
              </span>
            )}
          </div>
        ))}
      </div>
      {props.selectedShotTitle && (
        <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--dim)]">
          当前镜头「{props.selectedShotTitle}」：点「引用到镜头」直接连上，生成自动带主体提示词。
        </p>
      )}
    </aside>
  );
}

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */

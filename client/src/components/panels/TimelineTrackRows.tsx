// Lower timeline tracks (v1.6.60 split from TimelinePanel):
// subtitle / audio / picture-in-picture rows aligned under
// the video track, same windowing spacers.
import { AudioLines } from "lucide-react";
import { parseDurationSeconds } from "../../lib/primitives";
import { waveformPeaks } from "../../lib/node-utils";
import type { CanvasNode } from "../../lib/types";
import { audioMixHint, dialogueFit, parseVolumeDb } from "../../lib/video";
import { resamplePeaks } from "../../lib/timeline-keyframes";
import { PIP_TRANSITIONS, pipTransitionOf } from "../../lib/keyframe-motion";

function Spacer(props: { width: number }) {
  if (props.width <= 0) return null;
  return <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, props.width - 8) }} />;
}

export function TimelineTrackRows(props: {
  shownShots: { shot: CanvasNode; i: number }[];
  widths: number[];
  leftSpacer: number;
  rightSpacer: number;
  total: number;
  audiosByShot: Map<number, CanvasNode[]>;
}) {
  const { shownShots, widths, total, audiosByShot } = props;
  const win = { leftSpacer: props.leftSpacer, rightSpacer: props.rightSpacer };
  return (
    <>
      <div className="mt-1.5 flex gap-2" role="group" aria-label="字幕轨">
        <Spacer width={win.leftSpacer} />
        {shownShots.map(({ shot, i }) => {
          const fit = dialogueFit(shot.data.dialogue ?? "", parseDurationSeconds(shot.data.duration));
          return (
            <div
              key={shot.id}
              style={{ width: widths[i] }}
              className={`flex h-6 shrink-0 items-center overflow-hidden rounded-lg px-2 text-xs leading-tight ${
                shot.data.dialogue
                  ? fit.level === "over"
                    ? "bg-danger-soft text-danger"
                    : "bg-surface-2 text-text"
                  : "bg-surface-2 text-dim opacity-60"
              }`}
              title={shot.data.dialogue ? `${shot.data.dialogue}（${fit.hint}）` : "无台词"}
            >
              <span className="truncate">{shot.data.dialogue ? `「${shot.data.dialogue}」` : "字幕 · 无台词"}</span>
            </div>
          );
        })}
        <Spacer width={win.rightSpacer} />
      </div>
      <div className="mt-1.5 flex gap-2" role="group" aria-label="音频轨">
        <Spacer width={win.leftSpacer} />
        {shownShots.map(({ shot, i }) => {
          const audios = audiosByShot.get(shot.id) ?? [];
          return (
            <div
              key={shot.id}
              style={{ width: widths[i] }}
              className={`flex h-6 shrink-0 items-center gap-1 overflow-hidden rounded-lg px-2 text-xs leading-tight ${
                audios.length
                  ? "bg-success-soft text-text"
                  : "bg-surface-2 text-dim opacity-60"
              }`}
              title={audios.length ? audios.map((a) => audioMixHint(a.data)).join("；") : "还没连音频卡"}
            >
              <AudioLines size={11} className="shrink-0" />
              {audios[0] && (audios[0].data.waveform ?? "").split(",").filter(Boolean).length >= 8 && (
                <span aria-hidden="true" className="flex h-4 shrink-0 items-center gap-px" title={`音频波形：${audios[0].title || "音频"}`}>
                  {resamplePeaks(waveformPeaks(audios[0]), 18).map((peak, bi) => (
                    <span key={bi} className="w-0.5 rounded-full bg-accent" style={{ height: `${Math.max(18, peak)}%` }} />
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
        <Spacer width={win.rightSpacer} />
      </div>
      <div className="mt-1.5 flex gap-2" role="group" aria-label="画中画轨">
        <Spacer width={win.leftSpacer} />
        {shownShots.map(({ shot, i }) => {
          const pip = pipTransitionOf(shot.data);
          const label = PIP_TRANSITIONS.find((x) => x.key === pip)?.label ?? "硬切·动作匹配（默认）";
          return (
            <div
              key={shot.id}
              style={{ width: widths[i] }}
              className={`flex h-6 shrink-0 items-center overflow-hidden rounded-lg px-2 text-xs leading-tight ${
                pip !== "cut" ? "bg-accent-soft text-text" : "bg-surface-2 text-dim opacity-60"
              }`}
              title={i < total - 1 ? `转场到下一镜：${label}` : "最后一镜，无转场"}
            >
              <span className="truncate">画中画 · {i < total - 1 ? label : "—"}</span>
            </div>
          );
        })}
        <Spacer width={win.rightSpacer} />
      </div>
    </>
  );
}

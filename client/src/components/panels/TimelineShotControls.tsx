// Selected-shot controls under the timeline tracks (v1.4.5 split
// from TimelinePanel): multi-keyframes + notes, easing,
// transition, subtitle style/size and smart subtitle alignment.
import { parseDurationSeconds } from "../../lib/core";
import {
  KEYFRAME_EASINGS,
  KEYFRAME_STOPS,
  SUBTITLE_SIZES,
  SUBTITLE_STYLES,
  TRANSITION_PRESETS,
  keyframeEasingOf,
  parseKeyframes,
  serializeKeyframes,
  subtitleStyleOf,
  toggleKeyframe,
  transitionPresetOf,
} from "../../lib/timeline-keyframes";
import type { CanvasNode } from "../../lib/types";
import {
  KEYFRAME_PRESETS,
  misalignedShots,
  parseKeyframeNotes,
  withKeyframeNote,
} from "../../lib/video-batch";
import { Chip } from "../ui";

export function TimelineShotControls(props: {
  shots: CanvasNode[];
  selectedId: number | null;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
  onApplySubtitleStyle: (styleKey: string) => void;
  onApplySubtitleSize: (sizeKey: string) => void;
  onBatchShotData: (updates: { shot: CanvasNode; patch: Record<string, string> }[]) => void;
  showNotice: (t: string) => void;
}) {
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
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="多关键帧预设">
        {KEYFRAME_PRESETS.map((preset) => (
          <Chip
            key={preset.key}
            label={preset.label}
            ariaLabel={`多关键帧预设：${preset.label}（${preset.stops.join("、")}%）`}
            pressed={frames.join(",") === preset.stops.join(",")}
            onClick={() => props.onUpdateShotData(selectedShot, {
              keyframes: serializeKeyframes([...preset.stops]),
            })}
          />
        ))}
      </div>
      {frames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="关键帧描述（生成提示词与剪辑清单带上）">
          {frames.map((stop) => {
            const note = parseKeyframeNotes(selectedShot.data.keyframeNotes)[stop] ?? "";
            return (
              <label key={`${selectedShot.id}-${stop}`} className="flex items-center gap-1 text-[11px] text-[var(--dim)]">
                {stop}%
                <input
                  aria-label={`${stop}% 关键帧描述`}
                  defaultValue={note}
                  placeholder={stop === 0 ? "起始状态" : stop === 100 ? "收束状态" : "中段动作"}
                  maxLength={120}
                  onBlur={(e) => {
                    if (e.target.value.trim() !== note) {
                      props.onUpdateShotData(selectedShot, {
                        keyframeNotes: withKeyframeNote(selectedShot.data.keyframeNotes, stop, e.target.value),
                      });
                    }
                  }}
                  className="w-28 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </label>
            );
          })}
        </div>
      )}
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
      {(() => {
        const misaligned = misalignedShots(props.shots, (shot) => parseDurationSeconds(shot.data.duration));
        const withDialogue = props.shots.some((shot) => (shot.data.dialogue ?? "").trim());
        if (!withDialogue) return null;
        return (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="字幕智能对齐">
            <span className="text-[11px] font-medium text-[var(--dim)]">字幕对齐</span>
            {misaligned.length > 0 ? (
              <Chip
                label={`按台词定时长（${misaligned.length} 镜）`}
                ariaLabel={`字幕智能对齐：把 ${misaligned.length} 个台词说不完或没定长的镜头时长按台词改好`}
                pressed={false}
                onClick={() => {
                  props.onBatchShotData(misaligned.map(({ shot, nextSec }) => ({
                    shot,
                    patch: { duration: `${nextSec} 秒` },
                  })));
                  props.showNotice(`已对齐 ${misaligned.length} 镜时长，长台词导出字幕会自动拆条`);
                }}
              />
            ) : (
              <span className="text-[11px] text-[var(--dim)]">台词都说得完，长句导出自动拆条</span>
            )}
          </div>
        );
      })()}
    </div>
  );
}

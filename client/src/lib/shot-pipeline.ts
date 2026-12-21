// Shot pipeline plans (v1.6.57): QC autofill, per-shot
// generation queue, merged-film export planning. Pure; DOM side
// in lib/film-export.ts. Shots generate/accept one by one.
import { parseDurationSeconds } from "./primitives";
import { parseVolumeDb } from "./video-audio";

export interface PipelineShot {
  id: number;
  title: string;
  data: Record<string, string>;
}
export interface PipelineAudio {
  id: number;
  title: string;
  data: Record<string, string>;
  /** Shot this audio is linked to (timeline alignment). */
  shotId: number;
  url: string | null;
}

export const STANDARD_NEGATIVE =
  "deformed hands, extra limbs, extra characters, morphing face, " +
  "changing proportions, subtitles, text, logo, watermark";

/** One-click QC autofill: suggest values only for empty fields,
 *  never overwrite what the user wrote. Subject linking and
 *  frame hanging are returned as suggestions for the caller to
 *  apply (edge creation / firstFrameId) when candidates exist. */
export function planQcAutofill(
  data: Record<string, string>,
  ctx: {
    linkedSubjects: number;
    subjectCandidateId?: number | null;
    imageNodeId?: number | null;
  },
): {
  patch: Record<string, string>;
  linkSubjectId: number | null;
  filled: string[];
} {
  const patch: Record<string, string> = {};
  const filled: string[] = [];
  const fill = (key: string, label: string, value: string) => {
    if (!(data[key] ?? "").trim() && value) {
      patch[key] = value;
      filled.push(label);
    }
  };
  const durationSec = parseDurationSeconds(data.duration) || 3;
  fill("duration", "时长", "3");
  fill("shotSize", "景别", "全景");
  fill("camera", "运镜", "固定机位");
  fill("angle", "机位角度", "平视");
  fill("screenDir", "运动方向", "静止");
  const scene = (data.scene ?? "").trim();
  fill(
    "lighting",
    "光线",
    /夜|晚/.test(scene)
      ? "夜晚，暖色 practical 光源（软光），背景压暗"
      : /黄昏|傍晚/.test(scene)
        ? "黄昏，低角度暖色侧光（软光），长投影"
        : "白天，左侧大窗柔光（软光），影棚级柔和补光",
  );
  const action = (data.action ?? "").trim();
  const third = Math.max(0.5, Math.round((durationSec / 3) * 10) / 10);
  fill(
    "beats",
    "节拍",
    action
      ? `0-${third}s 起势：${action}；${third}-${third * 2}s 动作展开；${third * 2}-${durationSec}s 收束定格`
      : `0-${third}s 起势看镜头；${third}-${third * 2}s 主动作展开；${third * 2}-${durationSec}s 收束定格`,
  );
  fill("negative", "负面词", STANDARD_NEGATIVE);
  fill("trans", "转场", "叠化");
  fill("visualAnchor", "视觉锚点", "主体居中，头顶留白与相邻镜一致");
  fill("cutPoint", "切点时机", "动作落点切");
  if (!(data.firstFrameId ?? "").trim() && ctx.imageNodeId) {
    patch.firstFrameId = String(ctx.imageNodeId);
    filled.push("首帧");
  }
  if (!(data.lastFrameId ?? "").trim() && ctx.imageNodeId) {
    patch.lastFrameId = String(ctx.imageNodeId);
    filled.push("尾帧");
  }
  const linkSubjectId =
    ctx.linkedSubjects === 0 && ctx.subjectCandidateId
      ? ctx.subjectCandidateId
      : null;
  if (linkSubjectId) filled.push("主体引用");
  return { patch, linkSubjectId, filled };
}

export interface ShotGenJob {
  key: string;
  nodeId: number;
  title: string;
  instruction: string;
  orientation: "portrait";
}

/** Per-shot generation queue: one independent job per shot in
 *  storyboard order, skipping shots already accepted （质检
 *  通过） so re-running the pipeline only redoes unchecked /
 *  needs-fix shots. Never one whole-film job. */
export function planShotGeneration(shots: PipelineShot[]): {
  jobs: ShotGenJob[];
  skippedPassed: number;
} {
  const jobs: ShotGenJob[] = [];
  let skippedPassed = 0;
  for (const shot of shots) {
    if ((shot.data.qcVerdict ?? "").trim() === "通过") {
      skippedPassed++;
      continue;
    }
    const instruction =
      (shot.data.prompt ?? "").trim() ||
      [
        (shot.data.action ?? "").trim(),
        (shot.data.camera ?? "").trim() &&
          `运镜：${(shot.data.camera ?? "").trim()}`,
        (shot.data.beats ?? "").trim() &&
          `节拍：${(shot.data.beats ?? "").trim()}`,
      ]
        .filter(Boolean)
        .join("；");
    jobs.push({
      key: `shot-${shot.id}`,
      nodeId: shot.id,
      title: shot.title || `镜头 ${shot.id}`,
      instruction,
      orientation: "portrait",
    });
  }
  return { jobs, skippedPassed };
}

export interface FilmSegment {
  shotId: number;
  title: string;
  startSec: number;
  durationSec: number;
  subtitle: string;
  /** Transition into the next segment. */
  transition: string;
  /** Cross-dissolve into next segment, seconds (0.45 default,
   *  0.4-0.5 explicit; 0 for an explicit hard cut). */
  crossfadeSec: number;
  /** Subtitle window shift (字幕跟随切点偏移）, seconds. */
  subtitleShiftSec: number;
}
/** Join crossfade: explicit frames field wins (clamped to
 *  the 6-8 frame house range), hard cut opts out, otherwise
 *  the default 7-frame dissolve smooths every join. */
export function crossfadeSecOf(data: Record<string, string>): number {
  // Default join is a hard cut on action match; a blend only
  // when the user picks one (preset / transition text / frames).
  const trans = (data.trans ?? data.transition ?? "").trim();
  const pip = (data.pipTransition ?? "").trim();
  if (pip === "cut" || /硬切/.test(trans)) return 0;
  const dur = Number(data.transDur);
  if (Number.isFinite(dur) && data.transDur?.trim() &&
      (pip || /叠化|溶解|圆形|蒙版|淡/.test(trans)))
    return Math.min(2, Math.max(0.1, dur));
  const frames = Number(data.crossfadeFrames);
  if (Number.isFinite(frames) && frames > 0)
    return Math.min(2, Math.max(0.1, frames / 30));
  return pip || /叠化|溶解|圆形|蒙版|淡/.test(trans) ? 0.45 : 0;
}

export interface FilmAudioClip {
  audioId: number;
  title: string;
  url: string;
  startSec: number;
  gainDb: number;
  fadeInSec: number;
  fadeOutSec: number;
  category: string;
}

/** Merged-film plan: segments in storyboard order with
 *  transitions + dialogue subtitles, audio clips aligned to
 *  their linked shot's start (+ startAt offset) with mix gain
 *  (配乐 defaults -18dB under dialogue, effects -6dB) and
 *  fades parsed from the audio card. */
export function planFilmExport(
  shots: PipelineShot[],
  audios: PipelineAudio[],
): {
  segments: FilmSegment[];
  audioClips: FilmAudioClip[];
  totalSec: number;
} {
  const segments: FilmSegment[] = [];
  let cursor = 0;
  for (const shot of shots) {
    const durationSec = parseDurationSeconds(shot.data.duration) || 3;
    segments.push({
      shotId: shot.id,
      title: shot.title,
      startSec: cursor,
      durationSec,
      subtitle: (shot.data.dialogue ?? "").trim(),
      transition: (shot.data.trans ?? shot.data.transition ?? "").trim(),
      crossfadeSec: crossfadeSecOf(shot.data),
      subtitleShiftSec: Math.min(1, Math.max(-1,
        Number(shot.data.cutOffset) || 0)),
    });
    cursor += durationSec;
  }
  const startByShot = new Map(segments.map((s) => [s.shotId, s.startSec]));
  const audioClips: FilmAudioClip[] = [];
  for (const audio of audios) {
    if (!audio.url) continue;
    const category = (audio.data.category ?? "").trim() || "音效";
    const offset = Number(audio.data.startAt) || 0;
    const fade = audio.data.fade ?? "";
    const fadeIn = /淡入\s*([\d.]+)\s*s/.exec(fade);
    const fadeOut = /淡出\s*([\d.]+)\s*s/.exec(fade);
    audioClips.push({
      audioId: audio.id,
      title: audio.title,
      url: audio.url,
      // Sound bridge (J-cut): effects/voice start 0.2s before
      // their shot so the ear crosses the cut first; music
      // beds keep their planned start.
      startSec: Math.max(
        0,
        (startByShot.get(audio.shotId) ?? 0) + offset -
          (category === "配乐" ? 0 : 0.2),
      ),
      gainDb: parseVolumeDb(audio.data.volume) ?? (category === "配乐" ? -18 : -6),
      fadeInSec: fadeIn ? Number(fadeIn[1]) : category === "配乐" ? 0.8 : 0,
      fadeOutSec: fadeOut ? Number(fadeOut[1]) : category === "配乐" ? 1.2 : 0,
      category,
    });
  }
  return { segments, audioClips, totalSec: cursor };
}

// Shot QC autofill. Shots generate/accept one by one.
import { clipSeconds } from "./primitives";
import type { StringMap } from "./types";

export interface PipelineShot {
  id: number;
  title: string;
  data: StringMap;
}
export interface PipelineAudio {
  id: number;
  title: string;
  data: StringMap;
  /** Shot this audio is linked to (timeline alignment). */
  shotId: number;
  url: string | null;
}

export const STANDARD_NEGATIVE =
  "deformed hands, extra limbs, extra characters, morphing face, " +
  "changing proportions, subtitles, text, logo, watermark";

/** One-click QC autofill: suggest values only for empty fields, never overwrite what the user wrote. Subject
 *  linking and frame hanging are returned as suggestions for the caller to apply (edge creation / firstFrameId)
 *  when candidates exist. */
export function planQcAutofill(
  data: StringMap,
  ctx: {
    linkedSubjects: number;
    subjectCandidateId?: number | null;
    imageNodeId?: number | null;
  },
): {
  patch: StringMap;
  linkSubjectId: number | null;
  filled: string[];
} {
  const patch: StringMap = {};
  const filled: string[] = [];
  const fill = (key: string, label: string, value: string) => {
    if (!(data[key] ?? "").trim() && value) {
      patch[key] = value;
      filled.push(label);
    }
  };
  const durationSec = clipSeconds(data) || 3;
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
    ctx.linkedSubjects === 0 && ctx.subjectCandidateId ? ctx.subjectCandidateId : null;
  if (linkSubjectId) filled.push("主体引用");
  return { patch, linkSubjectId, filled };
}




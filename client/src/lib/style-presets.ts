// Style preset library + batch variants （风格预设库 / 批量变体，
import { BATCH_VARIANT_COUNT } from "./constants";

export interface StylePreset {
  key: string;
  label: string;
  /** English prompt suffix appended to the instruction. */
  suffix: string;
}

export const STYLE_PRESETS: StylePreset[] = ([["photo","写实摄影","photorealistic, natural light, detailed skin texture, 85mm lens"],["anime","日系动漫","anime style, clean line art, cel shading, vibrant colors"],["watercolor","水彩手绘","watercolor painting, soft washes, visible paper texture"],["clay3d","3D 黏土","3D clay render, soft studio light, rounded shapes, plush material"],["guofeng","国风水墨","Chinese ink painting style, elegant brush strokes, muted palette"],["pixel","像素风","pixel art, 16-bit game sprite, crisp pixels, limited palette"],["flat","扁平插画","flat vector illustration, minimal shapes, bold color blocks"],["cinematic","电影感","cinematic still, dramatic lighting, shallow depth of field, film grain"]] as [string,string,string][]).map(([key,label,suffix])=>({key,label,suffix}));

/** Which preset (if any) an instruction already carries. */
export function activeStylePreset(instruction: string): StylePreset | null {
  return STYLE_PRESETS.find((p) => instruction.includes(p.suffix)) ?? null;
}

/** Apply a style preset: strip any previous preset suffix (and the separator that joined it), then append the new
 *  one. Applying the active preset again removes it (toggle). */
export function applyStylePreset(
  instruction: string,
  preset: StylePreset,
): string {
  let base = instruction.trim();
  for (const p of STYLE_PRESETS) {
    if (base.includes(p.suffix)) {
      base = base
        .replace(p.suffix, "")
        .replace(/[,，、\s]+$/, "")
        .replace(/^[,，、\s]+/, "")
        .trim();
      if (p.key === preset.key) return base;
    }
  }
  return base ? `${base}, ${preset.suffix}` : preset.suffix;
}

/** Directed variation axes for batch variants, in rotation order. */
export const VARIANT_AXES = ([["composition","换构图","换一个构图和视角，主体不变"],["light","换光线","换一种光线氛围（时段/光源方向），主体不变"],["expression","换表情动作","换一个表情和动作，主体不变"],["backdrop","换背景","换一个背景场景，主体不变"]] as [string,string,string][]).map(([key,label,instruction])=>({key,label,instruction}));

export interface BatchVariantJob {
  nodeId: number;
  title: string;
  instruction: string;
  axisLabel: string;
}

/** Fan targets out into `perCard` variant jobs each. Axes rotate by card index so a batch does not produce the same
 *  variation for every card, and titles carry the axis so results are tellable apart on the canvas. */
export function batchVariantJobs(
  targets: { id: number; title: string }[],
  perCard: number = BATCH_VARIANT_COUNT,
): BatchVariantJob[] {
  const count = Math.max(1, Math.min(perCard, VARIANT_AXES.length));
  const jobs: BatchVariantJob[] = [];
  targets.forEach((target, i) => {
    for (let v = 0; v < count; v++) {
      const axis = VARIANT_AXES[(i + v) % VARIANT_AXES.length];
      if (!axis) continue;
      jobs.push({
        nodeId: target.id,
        title: `${target.title || "未命名"} · ${axis.label}`,
        instruction: axis.instruction,
        axisLabel: axis.label,
      });
    }
  });
  return jobs;
}

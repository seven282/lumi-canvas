// Style preset library + batch variants （风格预设库 / 批量变体，
// v1.2.4). A style preset is a named prompt suffix the generate
// panel appends to the instruction; applying another preset swaps
// the suffix instead of stacking, so the instruction stays readable.
// Batch variants fan each selected card out into a few directed
// variations (composition / light / expression / backdrop) that run
// through the same generation queue as 批量出图.
import { BATCH_VARIANT_COUNT } from "./constants";

export interface StylePreset {
  key: string;
  label: string;
  /** English prompt suffix appended to the instruction. */
  suffix: string;
}

export const STYLE_PRESETS: StylePreset[] = [
  { key: "photo", label: "写实摄影", suffix: "photorealistic, natural light, detailed skin texture, 85mm lens" },
  { key: "anime", label: "日系动漫", suffix: "anime style, clean line art, cel shading, vibrant colors" },
  { key: "watercolor", label: "水彩手绘", suffix: "watercolor painting, soft washes, visible paper texture" },
  { key: "clay3d", label: "3D 黏土", suffix: "3D clay render, soft studio light, rounded shapes, plush material" },
  { key: "guofeng", label: "国风水墨", suffix: "Chinese ink painting style, elegant brush strokes, muted palette" },
  { key: "pixel", label: "像素风", suffix: "pixel art, 16-bit game sprite, crisp pixels, limited palette" },
  { key: "flat", label: "扁平插画", suffix: "flat vector illustration, minimal shapes, bold color blocks" },
  { key: "cinematic", label: "电影感", suffix: "cinematic still, dramatic lighting, shallow depth of field, film grain" },
];

/** Which preset (if any) an instruction already carries. */
export function activeStylePreset(instruction: string): StylePreset | null {
  return STYLE_PRESETS.find((p) => instruction.includes(p.suffix)) ?? null;
}

/** Apply a style preset: strip any previous preset suffix (and the
 *  separator that joined it), then append the new one. Applying the
 *  active preset again removes it (toggle). */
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
export const VARIANT_AXES = [
  { key: "composition", label: "换构图", instruction: "换一个构图和视角，主体不变" },
  { key: "light", label: "换光线", instruction: "换一种光线氛围（时段/光源方向），主体不变" },
  { key: "expression", label: "换表情动作", instruction: "换一个表情和动作，主体不变" },
  { key: "backdrop", label: "换背景", instruction: "换一个背景场景，主体不变" },
] as const;

export interface BatchVariantJob {
  nodeId: number;
  title: string;
  instruction: string;
  axisLabel: string;
}

/** Fan targets out into `perCard` variant jobs each. Axes rotate by
 *  card index so a batch does not produce the same variation for
 *  every card, and titles carry the axis so results are tellable
 *  apart on the canvas. */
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

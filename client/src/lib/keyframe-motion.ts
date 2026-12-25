// Stored keyframe/transition fields, read for prompts and the edit list.
import { clamp } from "./primitives";
import type { StringMap } from "./types";

export interface PropKeyframe {
  /** Percent through the shot, 0..100. */
  t: number;
  x: number; // px offset at 720 wide
  y: number;
  scale: number; // 1 = full frame
  rotate: number; // degrees
  opacity: number; // 0..1
  mask: number; // mask wipe position 0..100
}

const num = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

function cleanKf(raw: unknown): PropKeyframe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.t !== "number" || !Number.isFinite(r.t)) return null;
  return {
    t: clamp(Math.round(r.t * 10) / 10, 0, 100),
    x: clamp(num(r.x, 0), -360, 360),
    y: clamp(num(r.y, 0), -640, 640),
    scale: clamp(num(r.scale, 1), 0.2, 3),
    rotate: clamp(num(r.rotate, 0), -180, 180),
    opacity: clamp(num(r.opacity, 1), 0, 1),
    mask: clamp(num(r.mask, 100), 0, 100),
  };
}

export function parsePropKeyframes(raw: string | undefined): PropKeyframe[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const byT = new Map<number, PropKeyframe>();
    for (const item of list) {
      const kf = cleanKf(item);
      if (kf) byT.set(kf.t, kf);
    }
    return [...byT.values()].sort((a, b) => a.t - b.t).slice(0, 24);
  } catch {
    return [];
  }
}

/* ---- Speed keyframes （曲线变速） ---- */
interface SpeedKeyframe { t: number; speed: number }
export function parseSpeedKeyframes(raw: string | undefined): SpeedKeyframe[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const byT = new Map<number, SpeedKeyframe>();
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      if (typeof r.t !== "number" || typeof r.speed !== "number") continue;
      if (!Number.isFinite(r.t) || !Number.isFinite(r.speed)) continue;
      const t = clamp(Math.round(r.t), 0, 100);
      byT.set(t, { t, speed: clamp(Math.round(r.speed * 20) / 20, 0.25, 3) });
    }
    return [...byT.values()].sort((a, b) => a.t - b.t).slice(0, 12);
  } catch {
    return [];
  }
}

/* ---- PiP / mask transition presets （画中画 + 蒙版） ---- */
// directional wipes = page turn, optional-only, listed last.
export const PIP_TRANSITIONS = ([["cut", "硬切·动作匹配（默认）"], ["cross", "交叉溶解"], ["dissolve", "叠化+缩放"], ["mask-circle", "圆形扩散"], ["pip-zoom", "画中画缩放"], ["pip-fade", "画中画淡入"], ["mask-linear", "线性蒙版擦除（可选）"], ["mask-diagonal", "斜切蒙版（可选）"]] as const).map(([key,label])=>({key,label}));

export type PipTransition = (typeof PIP_TRANSITIONS)[number]["key"];
export const pipTransitionOf = (data: StringMap): PipTransition =>
  data.pipTransition === "none" ? "dissolve" // legacy default key
  : PIP_TRANSITIONS.some((p) => p.key === data.pipTransition) ? (data.pipTransition as PipTransition) : "cut";
/** User-tunable join: duration 0.1-2s, feather 0-50%, cut offset ±1s, alignment centre/start/end of the cut. */
export const transDurOf = (data: StringMap): number => {
  const v = Number(data.transDur);
  return Number.isFinite(v) && data.transDur?.trim()
    ? clamp(v, 0.1, 2) : 0.45;
};

export const exportFpsOf = (data: StringMap): number => {
  const fps = Number(data.exportFps);
  return [24, 30, 60].includes(fps) ? fps : 30;
};

export const frameInterpOn = (data: StringMap) =>
  data.frameInterp === "1";
export const motionBlurOn = (data: StringMap) =>
  data.motionBlur === "1";

/** One-line smooth summary for the edit list / prompts. */
export function smoothSummaryLine(data: StringMap): string {
  const parts: string[] = [];
  const frames = parsePropKeyframes(data.propKeyframes);
  if (frames.length) parts.push(`属性关键帧 ${frames.map((f) => `${f.t}%`).join("/")}`);
  const speed = parseSpeedKeyframes(data.speedKeyframes);
  if (speed.length) parts.push(`速度曲线 ${speed.map((s) => `${s.t}%×${s.speed}`).join("/")}`);
  const pip = pipTransitionOf(data);
  if (pip !== "cut") parts.push(
    `${PIP_TRANSITIONS.find((p) => p.key === pip)?.label ?? pip} ${Math.round(transDurOf(data) * 1000)}ms`);
  if (frameInterpOn(data)) parts.push("补帧开");
  if (motionBlurOn(data)) parts.push("运动模糊开");
  if (parts.length) parts.push(`导出 ${exportFpsOf(data)}fps`);
  return parts.join(" · ");
}

// Professional keyframes (v1.6.60): property/speed keyframes,
import { parseDurationSeconds } from "./primitives";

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
export const IDENTITY_KF: Omit<PropKeyframe, "t"> = {
  x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, mask: 100,
};
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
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
    const list = JSON.parse(raw) as unknown;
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
export const serializePropKeyframes = (frames: PropKeyframe[]): string =>
  frames.length
    ? JSON.stringify(
        [...frames].sort((a, b) => a.t - b.t).map((f) => ({
          ...f,
          scale: Math.round(f.scale * 100) / 100,
          opacity: Math.round(f.opacity * 100) / 100,
        })),
      )
    : "";
export function upsertPropKeyframe(
  raw: string | undefined,
  kf: PropKeyframe,
): string {
  const clean = cleanKf(kf);
  if (!clean) return raw ?? "";
  return serializePropKeyframes([
    ...parsePropKeyframes(raw).filter((f) => f.t !== clean.t),
    clean,
  ]);
}
export const removePropKeyframe = (raw: string | undefined, t: number) =>
  serializePropKeyframes(parsePropKeyframes(raw).filter((f) => f.t !== t));

/* ---- Cubic bezier easing (graph-editor handles) ---- */
export interface Bezier { x1: number; y1: number; x2: number; y2: number }
export const BEZIER_PRESETS: { key: string; label: string; bezier: Bezier }[] = [
  { key: "linear", label: "线性", bezier: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  { key: "ease-in", label: "缓入", bezier: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { key: "ease-out", label: "缓出", bezier: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { key: "ease-in-out", label: "缓入缓出", bezier: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { key: "s-curve", label: "S 曲线", bezier: { x1: 0.65, y1: 0, x2: 0.35, y2: 1 } },
];
export function bezierOf(data: Record<string, string>): Bezier {
  const parts = (data.bezier ?? "").split(",").map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite)) {
    return {
      x1: clamp(parts[0]!, 0, 1), y1: clamp(parts[1]!, -0.5, 1.5),
      x2: clamp(parts[2]!, 0, 1), y2: clamp(parts[3]!, -0.5, 1.5),
    };
  }
  return (
    BEZIER_PRESETS.find((p) => p.key === data.keyframeEasing)?.bezier ??
    BEZIER_PRESETS[3]!.bezier
  );
}
export const serializeBezier = (b: Bezier): string =>
  [b.x1, b.y1, b.x2, b.y2].map((v) => Math.round(v * 100) / 100).join(",");

/** y for x on cubic-bezier(x1,y1,x2,y2), Newton + bisection. */
export function bezierY(x: number, b: Bezier): number {
  const cx = clamp(x, 0, 1);
  if (cx === 0 || cx === 1) return cx;
  const sample = (t: number, a: number, c: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * c + t * t * t;
  let lo = 0;
  let hi = 1;
  let t = cx;
  for (let i = 0; i < 24; i++) {
    const err = sample(t, b.x1, b.x2) - cx;
    if (Math.abs(err) < 1e-5) break;
    if (err > 0) hi = t; else lo = t;
    t = (lo + hi) / 2;
  }
  return sample(t, b.y1, b.y2);
}

/** Sample the property transform at percent t (0..100),
 *  bezier-eased between the surrounding keyframes. */
export function samplePropKeyframe(
  frames: PropKeyframe[],
  t: number,
  bezier: Bezier,
): Omit<PropKeyframe, "t"> {
  if (!frames.length) return { ...IDENTITY_KF };
  const at = clamp(t, 0, 100);
  const strip = (f: PropKeyframe) => {
    const { t: _t, ...rest } = f;
    return rest;
  };
  if (at <= frames[0]!.t) return strip(frames[0]!);
  const last = frames[frames.length - 1]!;
  if (at >= last.t) return strip(last);
  const i = frames.findIndex((f) => f.t >= at);
  const b = frames[i]!;
  const a = frames[i - 1]!;
  const span = b.t - a.t;
  const p = bezierY(span > 0 ? (at - a.t) / span : 1, bezier);
  const mix = (u: number, v: number) => u + (v - u) * p;
  return {
    x: mix(a.x, b.x), y: mix(a.y, b.y), scale: mix(a.scale, b.scale),
    rotate: mix(a.rotate, b.rotate), opacity: mix(a.opacity, b.opacity),
    mask: mix(a.mask, b.mask),
  };
}

/* ---- Speed keyframes （曲线变速） ---- */
export interface SpeedKeyframe { t: number; speed: number }
export function parseSpeedKeyframes(raw: string | undefined): SpeedKeyframe[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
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
export const serializeSpeedKeyframes = (frames: SpeedKeyframe[]): string =>
  frames.length ? JSON.stringify([...frames].sort((a, b) => a.t - b.t)) : "";
export const SPEED_PRESETS: { key: string; label: string; frames: SpeedKeyframe[] }[] = [
  { key: "slow-fast-slow", label: "慢-快-慢", frames: [{ t: 0, speed: 0.6 }, { t: 50, speed: 1.6 }, { t: 100, speed: 0.6 }] },
  { key: "ramp-in", label: "渐入加速", frames: [{ t: 0, speed: 0.5 }, { t: 100, speed: 1.5 }] },
  { key: "ramp-out", label: "渐出减速", frames: [{ t: 0, speed: 1.5 }, { t: 100, speed: 0.5 }] },
  { key: "normal", label: "匀速", frames: [] },
];
export function sampleSpeed(frames: SpeedKeyframe[], t: number): number {
  if (!frames.length) return 1;
  const at = clamp(t, 0, 100);
  if (at <= frames[0]!.t) return frames[0]!.speed;
  const last = frames[frames.length - 1]!;
  if (at >= last.t) return last.speed;
  const i = frames.findIndex((f) => f.t >= at);
  const b = frames[i]!;
  const a = frames[i - 1]!;
  const p = b.t > a.t ? (at - a.t) / (b.t - a.t) : 1;
  // S-curve between speed stops: no abrupt velocity step.
  const eased = p * p * (3 - 2 * p);
  return a.speed + (b.speed - a.speed) * eased;
}
/** Map output progress (0..1) to source progress under the
 *  speed curve, normalised so the shot still ends at 1. */
export function remapSpeedProgress(frames: SpeedKeyframe[], progress: number): number {
  const p = clamp(progress, 0, 1);
  if (!frames.length) return p;
  const steps = 100;
  let total = 0;
  let upto = 0;
  for (let i = 0; i < steps; i++) {
    const s = sampleSpeed(frames, ((i + 0.5) / steps) * 100);
    total += s;
    if ((i + 1) / steps <= p) upto += s;
    else if (i / steps < p) upto += s * (p * steps - i);
  }
  return total > 0 ? clamp(upto / total, 0, 1) : p;
}

/** Snap a keyframe percent to the frame grid and to the cut
 *  points (0 / 100) when close — transition keyframes land
 *  exactly on the cut instead of a frame off. */
export function snapKeyframeT(
  t: number,
  durationSec: number,
  fps = 30,
  snap = true,
): number {
  const at = clamp(t, 0, 100);
  if (!snap) return Math.round(at * 10) / 10;
  if (at <= 3) return 0;
  if (at >= 97) return 100;
  const frames = Math.max(1, Math.round(durationSec * fps));
  return Math.round((Math.round((at / 100) * frames) / frames) * 1000) / 10;
}

/* ---- PiP / mask transition presets （画中画 + 蒙版） ---- */
// Default join (v1.6.62 去翻页感）: dissolve+zoom, then circle;
// directional wipes = page turn, optional-only, listed last.
export const PIP_TRANSITIONS = [
  { key: "cut", label: "硬切·动作匹配（默认）" },
  { key: "cross", label: "交叉溶解" },
  { key: "dissolve", label: "叠化+缩放" },
  { key: "mask-circle", label: "圆形扩散" },
  { key: "pip-zoom", label: "画中画缩放" },
  { key: "pip-fade", label: "画中画淡入" },
  { key: "mask-linear", label: "线性蒙版擦除（可选）" },
  { key: "mask-diagonal", label: "斜切蒙版（可选）" },
] as const;
/** Directional wipes: sweep one way across the frame, the
 *  page-turn feel — opt-in only, QC suggests circle. */
export const DIRECTIONAL_TRANSITIONS: readonly string[] = [
  "mask-linear", "mask-diagonal",
];
export const isDirectionalTransition = (key: string): boolean =>
  DIRECTIONAL_TRANSITIONS.includes(key);
/** Join length: 0.45s dissolve/circle, wide feather,
 *  so the seam is felt as continuity, not an effect.
 *  v1.6.63 去闪烁： true cross-dissolve 0.45s (0.4-0.5 range),
 *  outgoing/incoming weights sum to 1, no brightness peak. */
export const TRANSITION_SEC = 0.45;
export type PipTransition = (typeof PIP_TRANSITIONS)[number]["key"];
export const pipTransitionOf = (data: Record<string, string>): PipTransition =>
  data.pipTransition === "none" ? "dissolve" // legacy default key
  : PIP_TRANSITIONS.some((p) => p.key === data.pipTransition)
    ? (data.pipTransition as PipTransition)
    : "cut";
/** User-tunable join: duration 0.1-2s, feather 0-50%, cut
 *  offset ±1s, alignment centre/start/end of the cut. */
export const transDurOf = (data: Record<string, string>): number => {
  const v = Number(data.transDur);
  return Number.isFinite(v) && data.transDur?.trim()
    ? clamp(v, 0.1, 2) : TRANSITION_SEC;
};
export const transFeatherOf = (data: Record<string, string>): number | null => {
  const v = Number(data.transFeather);
  return Number.isFinite(v) && data.transFeather?.trim()
    ? clamp(v, 0, 50) / 100 : null;
};
export const cutOffsetOf = (data: Record<string, string>): number => {
  const v = Number(data.cutOffset);
  return Number.isFinite(v) && data.cutOffset?.trim()
    ? clamp(v, -1, 1) : 0;
};
export const TRANS_ALIGNS = [
  { key: "center", label: "居中切点" },
  { key: "start", label: "始于切点" },
  { key: "end", label: "终于切点" },
] as const;
export type TransAlign = (typeof TRANS_ALIGNS)[number]["key"];
export const transAlignOf = (data: Record<string, string>): TransAlign =>
  data.transAlign === "start" || data.transAlign === "end"
    ? data.transAlign : "center";
/** Redundant-frame handles (seconds kept either side). */
export const handleOf = (data: Record<string, string>, key: string): number => {
  const v = Number(data[key]);
  return Number.isFinite(v) && data[key]?.trim() ? clamp(v, 0, 2) : 0;
};
/** Character centre % for composition lock. */
function charPosOf(data: Record<string, string>):
  { x: number; y: number } | null {
  const x = Number(data.charX); const y = Number(data.charY);
  return data.charX?.trim() && data.charY?.trim() &&
    Number.isFinite(x) && Number.isFinite(y)
    ? { x: clamp(Math.round(x), 0, 100), y: clamp(Math.round(y), 0, 100) }
    : null;
}
export interface PipPlan {
  opacity: number; scale: number; maskKind: "none" | "linear" | "circle" | "diagonal";
  maskPos: number; feather: number;
}
/** Next-shot layer state at transition progress p (0..1):
 *  PiP ramps opacity/scale to full frame, masks sweep a
 *  feathered edge — both bezier-eased, never linear. */
export function pipPlanAt(kind: PipTransition, p: number, bezier: Bezier): PipPlan {
  const e = clamp(bezierY(p, bezier), 0, 1);
  switch (kind) {
    case "pip-fade":
      return { opacity: e, scale: 1, maskKind: "none", maskPos: 1, feather: 0 };
    case "pip-zoom":
      return { opacity: e, scale: 0.82 + 0.18 * e, maskKind: "none", maskPos: 1, feather: 0 };
    case "mask-linear":
      return { opacity: 1, scale: 1, maskKind: "linear", maskPos: e, feather: 0.22 };
    case "mask-circle":
      // Centre-out, no direction, wide feather: no page turn.
      return { opacity: 1, scale: 1, maskKind: "circle", maskPos: e, feather: 0.18 };
    case "mask-diagonal":
      return { opacity: 1, scale: 1, maskKind: "diagonal", maskPos: e, feather: 0.2 };
    case "cut":
      return { opacity: 0, scale: 1, maskKind: "none", maskPos: 1, feather: 0 };
    default:
      // Dissolve/cross: next shot settles 1.08 -> 1
      // while fading in over the outgoing shot.
      return { opacity: e, scale: 1.08 - 0.08 * e, maskKind: "none", maskPos: 1, feather: 0 };
  }
}

/* ---- Smooth switches + dropped-frame QC （掉帧质检） ---- */
export const EXPORT_FPS = [24, 30, 60] as const;
export const exportFpsOf = (data: Record<string, string>): number => {
  const fps = Number(data.exportFps);
  return (EXPORT_FPS as readonly number[]).includes(fps) ? fps : 30;
};
export const pushCapOf = (data: Record<string, string>): number => {
  const v = Number(data.pushCap);
  return Number.isFinite(v) && data.pushCap?.trim()
    ? clamp(v, 0, 15) : 5;
};
export const frameInterpOn = (data: Record<string, string>) =>
  data.frameInterp === "1";
export const motionBlurOn = (data: Record<string, string>) =>
  data.motionBlur === "1";

export interface SmoothIssue { shotId: number; label: string; fix: Record<string, string> }
/** Shot brightness 0-100 (data.brightness), null when unset. */
export function brightnessOf(data: Record<string, string>): number | null {
  const v = Number(data.brightness);
  return Number.isFinite(v) && data.brightness?.trim()
    ? clamp(Math.round(v), 0, 100) : null;
}
/** Character size % of frame: charScale field wins, else the
 *  percent written in shotSize （占画面高约 60%). */
export function charScaleOf(data: Record<string, string>): number | null {
  const v = Number(data.charScale);
  if (Number.isFinite(v) && data.charScale?.trim())
    return clamp(Math.round(v), 1, 100);
  const m = /(\d+(?:\.\d+)?)\s*%/.exec(data.shotSize ?? "");
  return m ? clamp(Math.round(Number(m[1])), 1, 100) : null;
}
/** Dropped-frame/judder checks per shot + one-tap fix patch:
 *  interp/blur, speed-stop spacing, export fps, cut anchors,
 *  directional-wipe page-turn. */
export function smoothIssues(
  shots: { id: number; title: string; data: Record<string, string> }[],
): SmoothIssue[] {
  const issues: SmoothIssue[] = [];
  shots.forEach((shot, i) => {
    const d = shot.data;
    // 去闪烁： brightness peak / character-size jump across the
    // join flickers even under a dissolve; align to previous.
    if (i > 0) {
      const prev = shots[i - 1]!.data;
      const b = brightnessOf(d); const pb = brightnessOf(prev);
      if (b !== null && pb !== null && Math.abs(b - pb) >= 15) {
        issues.push({
          shotId: shot.id,
          label: `镜 ${i + 1} 转场亮度峰差 ${Math.abs(b - pb)}，易闪烁`,
          fix: { brightness: String(pb), pipTransition: "cross",
            trans: "叠化", transition: "叠化+缩放（0.45秒）" },
        });
      }
      const pos = charPosOf(d); const ppos = charPosOf(prev);
      if (pos && ppos && (Math.abs(pos.x - ppos.x) > 10 ||
          Math.abs(pos.y - ppos.y) > 10)) {
        issues.push({
          shotId: shot.id,
          label: `镜 ${i + 1} 构图未锁定：角色中心偏移 ${Math.abs(pos.x - ppos.x)}/${Math.abs(pos.y - ppos.y)}%`,
          fix: { charX: String(ppos.x), charY: String(ppos.y), compLock: "1" },
        });
      }
      const c = charScaleOf(d); const pc = charScaleOf(prev);
      if (c !== null && pc !== null && Math.abs(c - pc) >= 15) {
        issues.push({
          shotId: shot.id,
          label: `镜 ${i + 1} 角色大小差 ${Math.abs(c - pc)}%，转场跳变`,
          fix: { charScale: String(pc) },
        });
      }
    }
    const name = `镜 ${i + 1}${shot.title ? `「${shot.title}」` : ""}`;
    const dur = parseDurationSeconds(d.duration) || 3;
    const speed = parseSpeedKeyframes(d.speedKeyframes);
    const fast = /推近|拉远|摇|甩|跟|快速|冲/.test(d.camera ?? "") ||
      speed.some((s) => s.speed >= 1.4 || s.speed <= 0.6);
    if (fast && !frameInterpOn(d)) {
      issues.push({ shotId: shot.id, label: `${name} 快速运动未开补帧，易掉帧`, fix: { frameInterp: "1" } });
    }
    if (fast && !motionBlurOn(d)) {
      issues.push({ shotId: shot.id, label: `${name} 快速运动未开运动模糊，边缘生硬`, fix: { motionBlur: "1" } });
    }
    for (let j = 1; j < speed.length; j++) {
      const gapFrames = ((speed[j]!.t - speed[j - 1]!.t) / 100) * dur * 30;
      if (gapFrames < 10 && Math.abs(speed[j]!.speed - speed[j - 1]!.speed) >= 0.5) {
        issues.push({
          shotId: shot.id,
          label: `${name} 变速过渡仅 ${Math.round(gapFrames)} 帧（需 ≥10 帧）`,
          fix: { frameInterp: "1", motionBlur: "1" },
        });
        break;
      }
    }
    const sourceFps = Number(d.sourceFps);
    if (Number.isFinite(sourceFps) && sourceFps > exportFpsOf(d)) {
      issues.push({
        shotId: shot.id,
        label: `${name} 导出 ${exportFpsOf(d)}fps 低于源 ${sourceFps}fps，会丢帧`,
        fix: { exportFps: String(sourceFps >= 60 ? 60 : 30) },
      });
    }
    const pip = pipTransitionOf(d);
    if (isDirectionalTransition(pip) && i < shots.length - 1) {
      issues.push({
        shotId: shot.id,
        label: `${name} 线性擦除有翻页感，建议改圆形扩散`,
        fix: { pipTransition: "mask-circle" },
      });
    }
    // 防变形： safe-frame edge warning.
    const add = (label: string, fix: Record<string, string>) =>
      issues.push({ shotId: shot.id, label: `镜 ${i + 1} ${label}`, fix });
    const spos = charPosOf(d);
    if (spos && (spos.x < 15 || spos.x > 85 || spos.y < 12 || spos.y > 88))
      add("主体贴边，安全框警告", { charX: String(clamp(spos.x, 20, 80)),
        charY: String(clamp(spos.y, 18, 82)) });
    const csc = charScaleOf(d);
    if (csc !== null && csc > 85)
      add(`主体占比 ${csc}%，贴边易裁切变形`, { charScale: "75" });
    if (/推/.test(d.camera ?? "") && pushCapOf(d) > 8)
      add(`推近上限 ${pushCapOf(d)}%，过大易变形`, { pushCap: "5" });
    if (d.actionLevel === "大幅" && /推/.test(d.camera ?? ""))
      add("大幅动作叠推近，易变形", { pushCap: "3" });
    if (d.subjectBound === "1" && !(d.subjectRef ?? "").trim())
      add("主体绑定矛盾：已绑定但无主体引用", { subjectBound: "" });
    if (d.deformCheck === "变形")
      add("变形质检未过（耳朵/鹿角/斑点）", { deformCheck: "待重生成" });
    else if (d.deformCheck === "未检")
      add("未做变形质检（耳朵/鹿角/斑点）", { deformCheck: "待检" });
    if ((d.negative ?? "").trim() && !/变形/.test(d.negative ?? ""))
      add("负面词缺防变形约束",
        { negative: `${d.negative}，变形，多余肢体，斑点错位` });
    if (d.bgFrame === "双层") {
      add("背景双层框线警告", { bgFrame: "无" });
    }
    if (i > 0) {
      const bg = (d.bgColor ?? "").trim().toLowerCase();
      const pbg = (shots[i - 1]!.data.bgColor ?? "").trim().toLowerCase();
      if (bg && pbg && bg !== pbg)
        add(`背景不统一：${pbg} → ${bg}`, { bgColor: pbg });
    }
    if (d.compLock === "1" && !charPosOf(d)) {
      issues.push({ shotId: shot.id,
        label: `镜 ${i + 1} 构图锁定缺角色位置`,
        fix: { charX: "50", charY: "55" } });
    }
    if (i < shots.length - 1 && handleOf(d, "tailHandle") < 0.3 &&
        d.tailHandle?.trim()) {
      issues.push({ shotId: shot.id,
        label: `镜 ${i + 1} 尾冗余帧手柄不足 0.3 秒`,
        fix: { tailHandle: "0.5" } });
    }
    if (pip !== "cut" && i < shots.length - 1) {
      const frames = parsePropKeyframes(d.propKeyframes);
      const anchored = frames.some((f) => f.t === 0) && frames.some((f) => f.t === 100);
      if (!anchored) {
        issues.push({
          shotId: shot.id,
          label: `${name} ${PIP_TRANSITIONS.find((p) => p.key === pip)?.label}缺切点锚帧`,
          fix: {
            propKeyframes: serializePropKeyframes([
              { t: 0, ...IDENTITY_KF },
              ...frames.filter((f) => f.t !== 0 && f.t !== 100),
              { t: 100, ...IDENTITY_KF },
            ]),
          },
        });
      }
    }
  });
  return issues;
}

/** One-line smooth summary for the edit list / prompts. */
export function smoothSummaryLine(data: Record<string, string>): string {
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

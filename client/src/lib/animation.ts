// Picture animation （图片动画）: pure preset math + GIF89a / animated
// WebP encoders. No DOM, no React — everything here is unit-tested in
// tests/animation.test.ts. App.tsx keeps the canvas rasterisation
// (draw each frame, feed pixels / still-WebP payloads in here).
//
// Model follows Jimeng 图生视频 / CapCut 动效 / 剪映动画： a preset
// （推拉摇移 / 呼吸 / 弹跳…), one-cycle duration, speed, loop mode
// （循环 / 往返 / 单次）, intensity, easing — stored as short strings
// in the card's data record (animPreset / animDuration / …), so no
// schema change and old cards simply have no animation.

export type AnimPresetKey =
  | "none"
  | "kenburns"
  | "zoom-in"
  | "zoom-out"
  | "pan"
  | "breathe"
  | "float"
  | "bounce"
  | "wiggle"
  | "heartbeat"
  | "shake"
  | "spin"
  | "flash";

export type AnimLoop = "loop" | "pingpong" | "once";
export type AnimBg = "transparent" | "white" | "black";
export type AnimEasing = "smooth" | "linear";

export interface AnimPreset {
  key: AnimPresetKey;
  label: string;
  hint: string;
  group: "镜头" | "表情";
  /** Loop mode that looks right for this preset; picking the preset
   *  applies it (the user can still change it afterwards). */
  loop: AnimLoop;
  easing: AnimEasing;
  /** camera = cover-fit with overscan so pan/zoom never reveals an
   *  edge; contain = whole picture visible with a small margin so
   *  bounce/rotate is not clipped (sticker style). */
  fit: "camera" | "contain";
}

export const ANIM_PRESETS: AnimPreset[] = [
  { key: "none", label: "无动画", hint: "静态图片", group: "镜头", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "kenburns", label: "推拉摇移", hint: "缓慢推近并横移，照片变视频", group: "镜头", loop: "pingpong", easing: "smooth", fit: "camera" },
  { key: "zoom-in", label: "推近", hint: "镜头慢慢推向主体", group: "镜头", loop: "pingpong", easing: "smooth", fit: "camera" },
  { key: "zoom-out", label: "拉远", hint: "从特写拉开到全景", group: "镜头", loop: "pingpong", easing: "smooth", fit: "camera" },
  { key: "pan", label: "摇移", hint: "镜头左右横扫画面", group: "镜头", loop: "pingpong", easing: "smooth", fit: "camera" },
  { key: "breathe", label: "呼吸", hint: "轻轻起伏，活着的感觉", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "float", label: "浮动", hint: "上下飘浮带一点摆动", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "bounce", label: "弹跳", hint: "落地压扁、腾空拉长", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "wiggle", label: "摇摆", hint: "左右晃头，卖萌专用", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "heartbeat", label: "心跳", hint: "咚咚两下放大", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
  { key: "shake", label: "抖动", hint: "气到发抖，耷拉眼专用", group: "表情", loop: "loop", easing: "linear", fit: "contain" },
  { key: "spin", label: "旋转", hint: "整圈转一圈", group: "表情", loop: "loop", easing: "linear", fit: "contain" },
  { key: "flash", label: "闪烁", hint: "明暗闪两下，提醒注意", group: "表情", loop: "loop", easing: "smooth", fit: "contain" },
];

export function animPresetOf(key: string | undefined): AnimPreset {
  return ANIM_PRESETS.find((p) => p.key === key) ?? ANIM_PRESETS[0]!;
}

export interface AnimSettings {
  preset: AnimPresetKey;
  /** Seconds for one cycle, before speed. */
  durationSec: number;
  speed: number;
  loop: AnimLoop;
  /** 0..1 amplitude. */
  intensity: number;
  easing: AnimEasing;
  bg: AnimBg;
  /** Export long-edge pixels. */
  size: number;
}

export const ANIM_SIZES = [240, 360, 480, 720] as const;
export const ANIM_SPEEDS = [0.5, 1, 1.5, 2] as const;

function num(raw: string | undefined, fallback: number, lo: number, hi: number): number {
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, v)) : fallback;
}

/** Parse animation settings from a card's data record. Anything
 *  missing or malformed falls back to a sane default, so imported
 *  project JSON can never break the preview or an export. */
export function animSettingsOf(data: Record<string, string>): AnimSettings {
  const preset = animPresetOf(data.animPreset);
  const loop: AnimLoop =
    data.animLoop === "pingpong" || data.animLoop === "once" || data.animLoop === "loop"
      ? data.animLoop
      : preset.loop;
  const sizeRaw = Math.round(num(data.animSize, 360, 120, 1080));
  return {
    preset: preset.key,
    durationSec: num(data.animDuration, 2, 0.4, 12),
    speed: num(data.animSpeed, 1, 0.25, 4),
    loop,
    intensity: Math.min(1, Math.max(0, Number(data.animIntensity) || 0.6)),
    easing: data.animEasing === "linear" ? "linear" : data.animEasing === "smooth" ? "smooth" : preset.easing,
    bg: data.animBg === "white" || data.animBg === "black" ? data.animBg : "transparent",
    size: ANIM_SIZES.includes(sizeRaw as (typeof ANIM_SIZES)[number]) ? sizeRaw : 360,
  };
}

export function animSettingsToData(s: AnimSettings): Record<string, string> {
  return {
    animPreset: s.preset,
    animDuration: String(Math.round(s.durationSec * 100) / 100),
    animSpeed: String(s.speed),
    animLoop: s.loop,
    animIntensity: String(Math.round(s.intensity * 100) / 100),
    animEasing: s.easing,
    animBg: s.bg,
    animSize: String(s.size),
  };
}

/** One-click sticker recipe （动态表情包）: bounce, transparent, 360px
 *  — the size chat apps accept without recompressing to mush. */
export const STICKER_SETTINGS: AnimSettings = {
  preset: "bounce",
  durationSec: 1.2,
  speed: 1,
  loop: "loop",
  intensity: 0.7,
  easing: "smooth",
  bg: "transparent",
  size: 360,
};

export function cycleSec(s: AnimSettings): number {
  return s.durationSec / s.speed;
}

const LOOP_LABEL: Record<AnimLoop, string> = {
  loop: "循环",
  pingpong: "往返",
  once: "单次",
};

export function animLabel(s: AnimSettings): string | null {
  if (s.preset === "none") return null;
  const c = cycleSec(s);
  return `${animPresetOf(s.preset).label} · ${Math.round(c * 10) / 10}秒 · ${LOOP_LABEL[s.loop]}`;
}

/** Map elapsed seconds to cycle progress 0..1 under the loop mode.
 *  pingpong period is two cycles (there and back, seamless for
 *  directional moves); once holds the final frame. */
export function animProgressAt(elapsedSec: number, s: AnimSettings): number {
  const cycles = Math.max(0, elapsedSec) / cycleSec(s);
  if (s.loop === "once") return Math.min(1, cycles);
  if (s.loop === "pingpong") {
    const m = cycles % 2;
    return m <= 1 ? m : 2 - m;
  }
  return cycles % 1;
}

/** How long an exported file plays. GIF/WebP carry a loop flag, so
 *  one period is enough (pingpong period = two cycles); a video
 *  file has no loop flag, so loop mode records two cycles. */
export function exportDurationSec(s: AnimSettings, format: "gif" | "webp" | "video"): number {
  const c = cycleSec(s);
  if (s.loop === "once") return c;
  if (s.loop === "pingpong") return c * 2;
  return format === "video" ? c * 2 : c;
}

export interface AnimFramePlan {
  count: number;
  delayMs: number;
  durationSec: number;
}

/** Frame plan for GIF/WebP: 20fps is the sticker sweet spot (smooth
 *  enough, file stays small); count is capped so a 12s cycle at
 *  720px cannot lock the phone up. */
export function animFramePlan(s: AnimSettings, format: "gif" | "webp"): AnimFramePlan {
  const durationSec = exportDurationSec(s, format);
  const fps = 20;
  const count = Math.min(160, Math.max(6, Math.round(durationSec * fps)));
  return { count, delayMs: Math.round((durationSec * 1000) / count), durationSec };
}

export interface AnimTransform {
  scaleX: number;
  scaleY: number;
  /** Translation as a fraction of the frame width / height. */
  tx: number;
  ty: number;
  rotateDeg: number;
  opacity: number;
}

const IDENTITY: AnimTransform = { scaleX: 1, scaleY: 1, tx: 0, ty: 0, rotateDeg: 0, opacity: 1 };

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function pulse(t: number, centre: number, width: number): number {
  let d = Math.abs(t - centre);
  d = Math.min(d, 1 - d);
  return Math.exp(-((d / width) ** 2));
}

/** The transform for one cycle progress t (0..1). Directional
 *  presets （推近/摇移/旋转） travel from t=0 to t=1; cyclic presets
 *  （呼吸/弹跳…) are seamless at the wrap. Intensity scales every
 *  amplitude, so 0 is always a still picture. */
export function animTransform(
  preset: AnimPresetKey,
  tRaw: number,
  intensity: number,
  easing: AnimEasing = "smooth",
): AnimTransform {
  const t = Math.min(1, Math.max(0, tRaw));
  const a = Math.min(1, Math.max(0, intensity));
  if (a === 0 || preset === "none") return { ...IDENTITY };
  const e = easing === "smooth" ? easeInOut(t) : t;
  const tau = Math.PI * 2;
  switch (preset) {
    case "kenburns": {
      const s = 1 + 0.3 * a * e;
      return { ...IDENTITY, scaleX: s, scaleY: s, tx: (-0.04 + 0.08 * e) * a, ty: (0.025 - 0.05 * e) * a };
    }
    case "zoom-in": {
      const s = 1 + 0.45 * a * e;
      return { ...IDENTITY, scaleX: s, scaleY: s };
    }
    case "zoom-out": {
      const s = 1 + 0.45 * a * (1 - e);
      return { ...IDENTITY, scaleX: s, scaleY: s };
    }
    case "pan": {
      const s = 1 + 0.18 * a;
      return { ...IDENTITY, scaleX: s, scaleY: s, tx: (-0.09 + 0.18 * e) * a };
    }
    case "breathe": {
      const s = 1 + 0.07 * a * Math.sin(tau * t);
      return { ...IDENTITY, scaleX: s, scaleY: s, ty: -0.012 * a * Math.sin(tau * t) };
    }
    case "float": {
      return {
        ...IDENTITY,
        ty: -0.045 * a * Math.sin(tau * t),
        rotateDeg: 2.2 * a * Math.sin(tau * t + 0.6),
      };
    }
    case "bounce": {
      const hop = Math.sin(Math.PI * t);
      const squash = Math.cos(tau * t);
      return {
        ...IDENTITY,
        ty: -0.14 * a * hop,
        scaleX: 1 + 0.07 * a * squash,
        scaleY: 1 - 0.1 * a * squash,
      };
    }
    case "wiggle": {
      return {
        ...IDENTITY,
        rotateDeg: 10 * a * Math.sin(tau * 2 * t),
        ty: -0.015 * a * Math.abs(Math.sin(tau * t)),
      };
    }
    case "heartbeat": {
      const s = 1 + 0.15 * a * Math.max(pulse(t, 0.14, 0.07), 0.75 * pulse(t, 0.36, 0.07));
      return { ...IDENTITY, scaleX: s, scaleY: s };
    }
    case "shake": {
      return {
        ...IDENTITY,
        tx: 0.028 * a * Math.sin(tau * 6 * t),
        rotateDeg: 3 * a * Math.sin(tau * 6 * t + 1),
      };
    }
    case "spin": {
      return { ...IDENTITY, rotateDeg: 360 * e };
    }
    case "flash": {
      const dip = 0.5 - 0.5 * Math.cos(tau * 2 * t);
      const s = 1 + 0.04 * a * dip;
      return { ...IDENTITY, scaleX: s, scaleY: s, opacity: 1 - 0.72 * a * dip };
    }
    default:
      return { ...IDENTITY };
  }
}

/** CSS transform for previews. Translate percentages refer to the
 *  element box, which fills the preview frame, so tx/ty fractions
 *  map directly. */
export function animCssTransform(tr: AnimTransform): string {
  return `translate(${(tr.tx * 100).toFixed(3)}%, ${(tr.ty * 100).toFixed(3)}%) rotate(${tr.rotateDeg.toFixed(2)}deg) scale(${tr.scaleX.toFixed(4)}, ${tr.scaleY.toFixed(4)})`;
}

export * from "./anim-encode";
export * from "./gif-stream";

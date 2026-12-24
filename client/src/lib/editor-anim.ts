// Clip animation presets (v1.7.7): in / out / loop motion
// for a timeline clip, previewed on the card (hover/tap
// try-out) and only written on confirm. Transform sampling
// is pure so preview and export agree.
export type AnimPhase = "in" | "out" | "loop";
export interface ClipAnimPreset {
  key: string; label: string; phase: AnimPhase;
}
export const CLIP_ANIMS: ClipAnimPreset[] = [
  { key: "", label: "无", phase: "in" },
  { key: "fade-in", label: "淡入", phase: "in" },
  { key: "rise-in", label: "上浮入场", phase: "in" },
  { key: "zoom-in", label: "推近入场", phase: "in" },
  { key: "slide-in", label: "滑入", phase: "in" },
  { key: "fade-out", label: "淡出", phase: "out" },
  { key: "sink-out", label: "下沉出场", phase: "out" },
  { key: "zoom-out", label: "拉远出场", phase: "out" },
  { key: "breathe", label: "呼吸", phase: "loop" },
  { key: "float", label: "浮动", phase: "loop" },
  { key: "pulse", label: "脉冲", phase: "loop" },
];
export const animFieldOf = (phase: AnimPhase): string =>
  phase === "in" ? "clipAnimIn"
    : phase === "out" ? "clipAnimOut" : "clipAnimLoop";
const ease = (p: number) => 1 - (1 - p) * (1 - p);
/** CSS transform+opacity at progress p (0..1 through the
 *  preset's window). Identity for unknown/none. */
export function animStyleAt(
  key: string, p: number,
): { transform: string; opacity: number } {
  const t = Math.min(1, Math.max(0, p));
  const e = ease(t);
  switch (key) {
    case "fade-in": return { transform: "none", opacity: e };
    case "rise-in":
      return { transform: `translateY(${(1 - e) * 6}%)`,
        opacity: e };
    case "zoom-in":
      return { transform: `scale(${0.92 + e * 0.08})`,
        opacity: e };
    case "slide-in":
      return { transform: `translateX(${(1 - e) * -8}%)`,
        opacity: e };
    case "fade-out": return { transform: "none", opacity: 1 - e };
    case "sink-out":
      return { transform: `translateY(${e * 6}%)`,
        opacity: 1 - e };
    case "zoom-out":
      return { transform: `scale(${1 - e * 0.08})`,
        opacity: 1 - e };
    case "breathe":
      return { transform:
        `scale(${1 + Math.sin(t * Math.PI * 2) * 0.02})`,
        opacity: 1 };
    case "float":
      return { transform:
        `translateY(${Math.sin(t * Math.PI * 2) * -1.5}%)`,
        opacity: 1 };
    case "pulse":
      return { transform:
        `scale(${1 + Math.abs(Math.sin(t * Math.PI)) * 0.04})`,
        opacity: 1 };
    default: return { transform: "none", opacity: 1 };
  }
}
/** Combined clip style at clip-local time: in-window 0.45s,
 *  out-window last 0.45s, loop over the whole clip. */
export function clipAnimStyle(
  data: Record<string, string>, localSec: number, durSec: number,
): { transform: string; opacity: number } {
  const win = 0.45;
  if (data.clipAnimIn && localSec < win)
    return animStyleAt(data.clipAnimIn, localSec / win);
  if (data.clipAnimOut && durSec > win &&
      localSec > durSec - win)
    return animStyleAt(data.clipAnimOut,
      (localSec - (durSec - win)) / win);
  if (data.clipAnimLoop)
    return animStyleAt(data.clipAnimLoop,
      durSec > 0 ? (localSec % 2) / 2 : 0);
  return { transform: "none", opacity: 1 };
}

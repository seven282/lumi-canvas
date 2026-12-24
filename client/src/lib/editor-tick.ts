// Integer-tick editor time (v1.7.7): every clip start /
// duration / cut / subtitle / transition time is an integer
// tick internally; floats exist only at display/export edges.
// TICKS_PER_SEC is divisible by every common frame rate
// (24/25/30/48/50/60/120) and by 44.1kHz audio, so frame
// snapping is exact integer maths with ONE rounding rule.
export const TICKS_PER_SEC = 705_600;
export const EDITOR_FPS = 30;

/** A position on the timeline (ticks from zero). */
export type TickPos = number & { readonly __tickPos: unique symbol };
/** A length of time (ticks). Never mix with TickPos. */
export type TickDur = number & { readonly __tickDur: unique symbol };

const int = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0);
export const tickPos = (ticks: number): TickPos =>
  Math.max(0, int(ticks)) as TickPos;
export const tickDur = (ticks: number): TickDur =>
  Math.max(0, int(ticks)) as TickDur;

/** Seconds (float edge) -> ticks, the single rounding rule. */
export const secToTicks = (sec: number): number =>
  int((Number.isFinite(sec) ? sec : 0) * TICKS_PER_SEC);
export const ticksToSec = (ticks: number): number =>
  ticks / TICKS_PER_SEC;
/** Round a second value onto the tick grid and back: the
 *  value the editor stores/displays after any edit. Lossless
 *  for the legacy 0.1s grid (0.1s = 70560 ticks exactly). */
export const quantizeSec = (sec: number): number =>
  ticksToSec(secToTicks(sec));
/** Stored duration string form, tick-quantized: "3 秒" /
 *  "2.5 秒". Keeps the legacy field shape, no migration. */
export const durationFieldOf = (sec: number): string => {
  const q = Math.round(quantizeSec(sec) * 1000) / 1000;
  return `${q} 秒`;
};

/** Ticks in one frame at fps (exact for common rates). */
export const frameTicks = (fps: number = EDITOR_FPS): number =>
  Math.max(1, Math.round(TICKS_PER_SEC / Math.max(1, fps)));
/** Snap ticks to the frame grid (nearest frame, half up). */
export function snapTicksToFrame(
  ticks: number, fps: number = EDITOR_FPS,
): number {
  const f = frameTicks(fps);
  return Math.round(ticks / f) * f;
}
/** Frame-snapped seconds: split/trim/step land on frames. */
export const snapSecToFrame = (
  sec: number, fps: number = EDITOR_FPS,
): number => ticksToSec(snapTicksToFrame(secToTicks(sec), fps));
/** One frame in seconds at the editor rate. */
export const FRAME_SEC = ticksToSec(frameTicks());


/** HH:MM:SS:FF timecode from ticks (display edge only). */
export function timecodeOf(
  ticks: number, fps: number = EDITOR_FPS,
): string {
  const totalFrames = Math.max(0,
    Math.round(ticks / frameTicks(fps)));
  const ff = totalFrames % fps;
  const totalSec = Math.floor(totalFrames / fps);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(Math.floor(totalSec / 3600))}:` +
    `${pad(Math.floor(totalSec / 60) % 60)}:` +
    `${pad(totalSec % 60)}:${pad(ff)}`;
}
export const timecodeSec = (sec: number, fps?: number) =>
  timecodeOf(secToTicks(sec), fps);

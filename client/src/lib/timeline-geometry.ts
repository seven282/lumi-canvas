// Timeline geometry (v1.6.67): every track (video/subtitle/
// audio/transition) and the ruler share one width rule — clip
// width is strictly proportional to duration, clamped only so
// a 1s clip stays tappable and a 30s clip cannot hog the row.
import { clamp } from "./primitives";

export const PX_PER_SEC = 44;
export const MIN_CLIP_W = 112;
export const MAX_CLIP_W = 360;
export const TRACK_GAP = 8;

export function clipWidth(durationSec: number): number {
  const sec = Number.isFinite(durationSec) && durationSec > 0
    ? durationSec : 3;
  return Math.round(clamp(sec * PX_PER_SEC, MIN_CLIP_W, MAX_CLIP_W));
}

export function clipWidths(durations: number[]): number[] {
  return durations.map(clipWidth);
}

/** Left edge (px, incl. gaps) of each clip in the track row. */
export function clipOffsets(widths: number[]): number[] {
  const out: number[] = [];
  let x = 0;
  for (const w of widths) {
    out.push(x);
    x += w + TRACK_GAP;
  }
  return out;
}

export function trackWidth(widths: number[]): number {
  if (widths.length === 0) return 0;
  return widths.reduce((a, b) => a + b, 0) +
    TRACK_GAP * (widths.length - 1);
}

/** Ruler ticks: one per clip start plus the end, labelled by
 *  the caller with formatTimecode. */
export function rulerTicks(
  durations: number[],
  widths: number[],
): { x: number; sec: number }[] {
  const offsets = clipOffsets(widths);
  const ticks: { x: number; sec: number }[] = [];
  let sec = 0;
  durations.forEach((d, i) => {
    ticks.push({ x: offsets[i] ?? 0, sec });
    sec += Number.isFinite(d) && d > 0 ? d : 3;
  });
  ticks.push({ x: trackWidth(widths), sec });
  return ticks;
}

/** Playhead x for a timeline second (linear inside its clip). */
export function playheadX(
  durations: number[],
  widths: number[],
  atSec: number,
): number {
  const offsets = clipOffsets(widths);
  let sec = 0;
  for (let i = 0; i < durations.length; i++) {
    const d = durations[i] && durations[i]! > 0 ? durations[i]! : 3;
    if (atSec < sec + d || i === durations.length - 1) {
      const frac = clamp((atSec - sec) / d, 0, 1);
      return (offsets[i] ?? 0) + frac * (widths[i] ?? 0);
    }
    sec += d;
  }
  return 0;
}

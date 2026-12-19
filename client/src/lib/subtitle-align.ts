// Subtitle smart alignment (v1.4.5, researched batch 3): long
// dialogue splits into readable cues timed by reading length,
// and shot durations can be aligned to their dialogue in one tap.
import { estimateSpeechSeconds } from "./video-audio";

/* ---- Subtitle alignment （智能字幕对齐） --------------------------- */

const CUE_MAX_CHARS = 16;

/** Split one dialogue line into readable cues: break on sentence
 *  punctuation first, then hard-wrap over-long runs, then merge
 *  stubs into their neighbour so no cue flashes by. */
export function splitDialogueCues(text: string): string[] {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  const sentences =
    clean.match(/[^。！？!?；;…]+[。！？!?；;…]?/g)?.map((s) => s.trim()) ??
    [clean];
  const pieces: string[] = [];
  for (const sentence of sentences.filter(Boolean)) {
    if (sentence.length <= CUE_MAX_CHARS) {
      pieces.push(sentence);
      continue;
    }
    const clauses =
      sentence.match(/[^，、,]+[，、,]?/g)?.map((s) => s.trim()) ?? [sentence];
    let buffer = "";
    for (const clause of clauses.filter(Boolean)) {
      if (buffer && buffer.length + clause.length > CUE_MAX_CHARS) {
        pieces.push(buffer);
        buffer = clause;
      } else {
        buffer += clause;
      }
      while (buffer.length > CUE_MAX_CHARS * 1.5) {
        pieces.push(buffer.slice(0, CUE_MAX_CHARS));
        buffer = buffer.slice(CUE_MAX_CHARS);
      }
    }
    if (buffer) pieces.push(buffer);
  }
  const merged: string[] = [];
  for (const piece of pieces) {
    const last = merged[merged.length - 1];
    if (last && (piece.length <= 4 || last.length <= 4) &&
        last.length + piece.length <= CUE_MAX_CHARS + 4) {
      merged[merged.length - 1] = last + piece;
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

/** Shot duration that fits its dialogue with a breath of air,
 *  rounded up to the nearest half second (2s floor, 15s cap). */
export function alignedDurationSec(dialogue: string): number {
  const speech = estimateSpeechSeconds(dialogue);
  if (!speech) return 0;
  return Math.min(15, Math.max(2, Math.ceil((speech + 0.8) * 2) / 2));
}

/** Shots whose dialogue cannot fit (or has no duration yet) —
 *  the ones 一键对齐 rewrites; comfortable shots stay untouched. */
export function misalignedShots<T extends { data: Record<string, string> }>(
  shots: T[],
  durationOf: (shot: T) => number,
): { shot: T; nextSec: number }[] {
  return shots.flatMap((shot) => {
    const dialogue = (shot.data.dialogue ?? "").trim();
    if (!dialogue) return [];
    const nextSec = alignedDurationSec(dialogue);
    const current = durationOf(shot);
    return current > 0 && current >= nextSec - 0.5
      ? []
      : [{ shot, nextSec }];
  });
}

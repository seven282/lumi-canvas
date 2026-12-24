// Chinese subtitle word segmentation (v1.7.7): word-level
// line breaking + karaoke highlight timing. Segmenter
// where the WebView has it, guarded fallback otherwise
// (old Android: punctuation/character chunking, never a
// crash). Pure and unit-tested.
import { wordSegments } from "./compat";

export interface SubWord { text: string; start: number; end: number }

/** Split subtitle text into words (CJK words / latin runs /
 *  punctuation kept with the previous word). */
function segmentWords(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const segmented = wordSegments(clean);
  let parts: string[];
  if (segmented) {
    parts = segmented;
  } else {
    parts = clean.match(
      /[A-Za-z0-9]+|[\u4e00-\u9fff]{1,2}|[^\s]/g) ?? [];
  }
  const out: string[] = [];
  for (const p of parts) {
    if (/^\s+$/.test(p)) continue;
    if (/^[，。！？、；：,.!?;:%）」』]$/.test(p) && out.length)
      out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}
/** Distribute words over [startSec, endSec] by character
 *  weight, for per-word highlight in the preview. */
export function wordTimings(
  text: string, startSec: number, endSec: number,
): SubWord[] {
  const words = segmentWords(text);
  if (!words.length || !(endSec > startSec)) return [];
  const weights = words.map((w) => Math.max(1, w.length));
  const total = weights.reduce((s, w) => s + w, 0);
  let cursor = startSec;
  return words.map((w, i) => {
    const span = ((weights[i] ?? 1) / total) * (endSec - startSec);
    const word = { text: w, start: cursor, end: cursor + span };
    cursor += span;
    return word;
  });
}
/** Index of the word being spoken at t (-1 before/after). */
export function activeWordIndex(
  words: SubWord[], t: number,
): number {
  return words.findIndex((w) => t >= w.start && t < w.end);
}
/** Break into lines of at most maxChars without splitting a
 *  word (long words overflow whole, never cut mid-word). */
export function wrapSubtitleLines(
  text: string, maxChars = 16,
): string[] {
  const words = segmentWords(text);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && line.length + w.length > maxChars) {
      lines.push(line);
      line = w;
    } else line += w;
  }
  if (line) lines.push(line);
  return lines;
}

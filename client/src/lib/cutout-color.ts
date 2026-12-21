// Cutout colour helpers (split from cutout.ts, v1.6.57).

export function medianOf(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 255;
}

/** Perceptual-ish colour distance (redmean / 3, so a grey step of
 *  36 reads as ~36, matching the old tolerance slider's scale). */
export function colorDistance(
  r: number,
  g: number,
  b: number,
  tr: number,
  tg: number,
  tb: number,
): number {
  const rm = (r + tr) / 2;
  const dr = r - tr;
  const dg = g - tg;
  const db = b - tb;
  return (
    Math.sqrt(
      (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db,
    ) / 3
  );
}


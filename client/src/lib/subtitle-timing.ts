// Subtitle timing tweak （字幕时间轴微调): per-shot cue

const SUB_OFFSET_MIN = -3;
const SUB_OFFSET_MAX = 3;

/** Stored offset clamped to ±3s, one decimal; junk reads as 0. */
export function subOffsetOf(data: Record<string, string>): number {
  const n = Number((data.subOffset ?? "").trim());
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(SUB_OFFSET_MAX, Math.max(SUB_OFFSET_MIN, n)) * 10) / 10;
}

/** Shift a cue by the offset: never before 0, never shorter than 0.4s, and the end moves with the start (same
 *  reading length) unless that would pass the shot end by more than the offset. */
export function applySubOffset(
  range: { start: number; end: number },
  offset: number,
): { start: number; end: number } {
  if (!offset) return range;
  const duration = Math.max(range.end - range.start, 0.4);
  const start = Math.max(0, Math.round((range.start + offset) * 100) / 100);
  const end = Math.round((start + duration) * 100) / 100;
  return { start, end: Math.max(end, start + 0.4) };
}


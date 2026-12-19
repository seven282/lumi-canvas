// Subtitle timing tweak （字幕时间轴微调， v1.3.2): per-shot cue
// offset in seconds (data.subOffset, ±) so a line can start a
// beat earlier/later than its shot without re-cutting durations.
// subtitleCuesOf applies it; SRT/ASS exports inherit the tweak.

export const SUB_OFFSET_MIN = -3;
export const SUB_OFFSET_MAX = 3;
export const SUB_OFFSET_STEPS = [-0.5, -0.1, 0.1, 0.5] as const;

/** Stored offset clamped to ±3s, one decimal; junk reads as 0. */
export function subOffsetOf(data: Record<string, string>): number {
  const n = Number((data.subOffset ?? "").trim());
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(SUB_OFFSET_MAX, Math.max(SUB_OFFSET_MIN, n)) * 10) / 10;
}

export function serializeSubOffset(value: number): string {
  const clamped = Math.round(
    Math.min(SUB_OFFSET_MAX, Math.max(SUB_OFFSET_MIN, value)) * 10,
  ) / 10;
  return clamped === 0 ? "" : String(clamped);
}

/** Shift a cue by the offset: never before 0, never shorter than
 *  0.4s, and the end moves with the start (same reading length)
 *  unless that would pass the shot end by more than the offset. */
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

export function subOffsetLabel(offset: number): string {
  if (offset === 0) return "与镜头对齐";
  return offset > 0 ? `晚 ${offset.toFixed(1)}s 出` : `早 ${Math.abs(offset).toFixed(1)}s 出`;
}

/** How many dialogue shots carry a tweak, for the fold summary. */
export function subTimingSummary(
  shots: { data: Record<string, string> }[],
): string {
  const withDialogue = shots.filter((s) => (s.data.dialogue ?? "").trim());
  if (withDialogue.length === 0) return "还没有带台词的镜头，填台词后可微调字幕出入点";
  const tweaked = withDialogue.filter((s) => subOffsetOf(s.data) !== 0).length;
  return tweaked === 0
    ? `${withDialogue.length} 句字幕都与镜头对齐，点 ± 微调出入点`
    : `${withDialogue.length} 句字幕里 ${tweaked} 句已微调，导出 SRT/ASS 会带上`;
}

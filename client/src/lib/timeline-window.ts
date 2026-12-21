// Timeline track windowing (#365): slice + spacers keep the
// scroll width exact; panel windows only above a threshold.
export interface TrackWindow {
  start: number;
  end: number; // exclusive
  leftSpacer: number;
  rightSpacer: number;
}

export function trackWindow(
  widths: number[],
  gap: number,
  scrollLeft: number,
  viewportWidth: number,
  overscan = 480,
): TrackWindow {
  const total = widths.reduce((s, w) => s + w, 0) +
    gap * Math.max(0, widths.length - 1);
  if (widths.length === 0 || viewportWidth <= 0) {
    return { start: 0, end: widths.length, leftSpacer: 0, rightSpacer: 0 };
  }
  const lo = Math.max(0, scrollLeft - overscan);
  const hi = scrollLeft + viewportWidth + overscan;
  let x = 0;
  let start = widths.length;
  let end = widths.length;
  let leftSpacer = total;
  for (let i = 0; i < widths.length; i++) {
    const w = widths[i] ?? 0;
    if (start === widths.length && x + w >= lo) {
      start = i;
      leftSpacer = x;
    }
    if (x > hi) { end = i; break; }
    x += w + gap;
  }
  if (start === widths.length) {
    return { start: widths.length, end: widths.length, leftSpacer: total, rightSpacer: 0 };
  }
  let rendered = 0;
  for (let i = start; i < end; i++) rendered += (widths[i] ?? 0) + gap;
  if (end > start) rendered -= gap;
  const rightSpacer = Math.max(
    0,
    total - leftSpacer - rendered - (end < widths.length ? gap : 0),
  );
  return { start, end, leftSpacer, rightSpacer };
}

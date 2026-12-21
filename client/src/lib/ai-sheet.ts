// AI assistant bottom-sheet maths (v1.6.81): three snap stops
// (collapsed / half / full) as fractions of the host container
// height — never dynamic viewport units, so old Android WebViews and the on-screen
// keyboard only compress the sheet, never shift its bottom.
export const SHEET_SNAPS = [0.36, 0.62, 0.92] as const;
export const SHEET_DEFAULT = 0.62;
export const clampSheet = (f: number) =>
  Math.max(0.2, Math.min(0.96, Number.isFinite(f) ? f : SHEET_DEFAULT));
export function snapSheet(f: number): number {
  return SHEET_SNAPS.reduce((best, s) =>
    Math.abs(s - f) < Math.abs(best - f) ? s : best);
}
/** Dragging the handle up (dy<0) grows the sheet. */
export const dragSheet = (startFrac: number, dy: number,
  containerH: number) =>
  clampSheet(startFrac - dy / Math.max(1, containerH));
/** Released below the collapsed stop: close back to the canvas. */
export const sheetShouldClose = (f: number) => f < 0.26;
export const sheetLabel = (f: number) =>
  f >= 0.8 ? "全屏" : f >= 0.5 ? "半屏" : "收起";

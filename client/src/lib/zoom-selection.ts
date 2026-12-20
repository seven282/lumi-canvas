// Zoom to selection （缩放至选区， v1.6.0, Figma Shift+2 / tldraw
// zoom-to-selection idea, own code): frame the selected cards'
// bounding box inside the chrome insets. Pure logic — the hook
// feeds selected rects (locked cards included: this only looks,
// never moves) and animates to the returned viewport, which
// already honours prefers-reduced-motion via animateViewport.
// fitAll / tidy share viewportForBounds so the insets and the
// centring math live in exactly one place.
import { clamp } from "./primitives";
import type { Viewport } from "./types";

/** Canvas zoom limits, same as wheel / pinch / zoom buttons. */
export const ZOOM_MIN_K = 0.12;
export const ZOOM_MAX_K = 2.5;
/** Fit-all stops earlier so a small board is not blown up. */
export const FIT_ALL_MAX_K = 1.4;

export interface ZoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZoomBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Bounding box of the rects, or null when there is nothing to
 *  frame (empty selection, or every rect non-finite). Negative
 *  w/h normalise instead of inverting the box. */
export function selectionBounds(rects: ZoomRect[]): ZoomBounds | null {
  let bounds: ZoomBounds | null = null;
  for (const r of rects) {
    if (![r.x, r.y, r.w, r.h].every(Number.isFinite)) continue;
    const minX = Math.min(r.x, r.x + r.w);
    const maxX = Math.max(r.x, r.x + r.w);
    const minY = Math.min(r.y, r.y + r.h);
    const maxY = Math.max(r.y, r.y + r.h);
    bounds = bounds
      ? {
          minX: Math.min(bounds.minX, minX),
          minY: Math.min(bounds.minY, minY),
          maxX: Math.max(bounds.maxX, maxX),
          maxY: Math.max(bounds.maxY, maxY),
        }
      : { minX, minY, maxX, maxY };
  }
  return bounds;
}

/** Chrome insets the framed box must clear: header pills on top,
 *  left rail / asset column on the sides, dock + zoom below.
 *  These insets are the margin around the framed selection. */
export function chromeInsets(viewWidth: number): {
  side: number;
  top: number;
  bottom: number;
} {
  const narrow = viewWidth < 640;
  return { side: narrow ? 76 : 88, top: 84, bottom: narrow ? 96 : 72 };
}

/** Viewport that centres `bounds` inside the chrome insets at
 *  the largest zoom that still frames it, clamped to
 *  [ZOOM_MIN_K, maxK]. Null when the view is too small to frame
 *  anything (same 80px floor fitAll has always used). A
 *  degenerate zero-size box zooms to maxK, centred on the point. */
export function viewportForBounds(
  bounds: ZoomBounds,
  view: { width: number; height: number },
  maxK: number,
): Viewport | null {
  if (view.width < 80 || view.height < 80) return null;
  const { side, top, bottom } = chromeInsets(view.width);
  const availW = view.width - side * 2;
  const availH = view.height - top - bottom;
  if (availW <= 0 || availH <= 0) return null;
  const bw = bounds.maxX - bounds.minX;
  const bh = bounds.maxY - bounds.minY;
  const fitK = Math.min(
    bw > 0 ? availW / bw : Number.POSITIVE_INFINITY,
    bh > 0 ? availH / bh : Number.POSITIVE_INFINITY,
  );
  const k = clamp(fitK, ZOOM_MIN_K, maxK);
  return {
    k,
    x: view.width / 2 - ((bounds.minX + bounds.maxX) / 2) * k,
    y: top + availH / 2 - ((bounds.minY + bounds.maxY) / 2) * k,
  };
}

/** Zoom-to-selection target for the selected rects, or null for
 *  an empty selection (the caller falls back to fit-all). */
export function zoomToSelectionViewport(
  rects: ZoomRect[],
  view: { width: number; height: number },
): Viewport | null {
  const bounds = selectionBounds(rects);
  return bounds ? viewportForBounds(bounds, view, ZOOM_MAX_K) : null;
}

// Soft-keyboard visible-rect math (v1.6.97): how much of the
// layout viewport's bottom the keyboard currently covers.
// Split from shell-layout.ts (file-size ratchet); the guard
// there publishes this as --kb-inset for bottom chrome.

export interface VisualViewportLike {
  height: number;
  offsetTop?: number;
  scale?: number;
}

/** Pixels of the layout viewport's bottom covered by the soft
 *  keyboard: innerHeight minus the visual viewport's visible
 *  rect bottom (height + offsetTop), the full-rect reading
 *  tldraw moved to. No visualViewport (old Android WebView),
 *  non-finite geometry, or pinch-zoom scale (not a keyboard)
 *  all fall back to 0 — layout then behaves exactly as before.
 *  Capped at 80% of innerHeight against bogus rects; sub-2px
 *  residue is rounding noise, not a keyboard. */
export function keyboardInsetPx(
  innerHeight: number,
  visual: VisualViewportLike | null | undefined,
): number {
  if (!visual || !Number.isFinite(innerHeight) || innerHeight <= 0 ||
      !Number.isFinite(visual.height) || visual.height <= 0) return 0;
  if (visual.scale != null && Number.isFinite(visual.scale) &&
      Math.abs(visual.scale - 1) > 0.01) return 0;
  const offsetTop = visual.offsetTop != null &&
      Number.isFinite(visual.offsetTop)
    ? Math.max(0, visual.offsetTop)
    : 0;
  const raw = innerHeight - visual.height - offsetTop;
  if (raw < 2) return 0;
  return Math.min(Math.round(raw), Math.floor(innerHeight * 0.8));
}


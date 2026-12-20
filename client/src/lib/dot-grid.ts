// Dot-grid layer geometry (fix 300): the dots live on their own
// oversized layer moved with transform (composite) instead of
// rewriting backgroundPosition/backgroundSize on the full canvas
// every pan frame (paint). The layer is inset by
// DOT_LAYER_INSET on every side — more than the largest dot
// spacing (52 * max zoom 2.5 = 130) — and translated by the
// viewport offset modulo the spacing, so the pattern phase
// matches the old backgroundPosition exactly and no edge is
// ever exposed. backgroundSize only changes on zoom.
export const DOT_LAYER_INSET = 160;

export function dotGridLayer(
  viewport: { x: number; y: number; k: number },
  spacing: number,
): { size: number; transform: string } {
  const size = Math.max(1, spacing) * viewport.k;
  const mod = (v: number) => ((v % size) + size) % size;
  const tx = mod(viewport.x + DOT_LAYER_INSET);
  const ty = mod(viewport.y + DOT_LAYER_INSET);
  return { size, transform: `translate3d(${tx}px, ${ty}px, 0)` };
}

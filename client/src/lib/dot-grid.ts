// Dot-grid layer geometry: dots on their own oversized layer so
// pan/zoom transforms it instead of repainting a background.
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

// Minimap geometry （迷你地图点击跳转， v1.2.4 split): the layout
// math behind the minimap, pure and unit-tested, so the component
// only paints and forwards pointer/keyboard jumps. Clicking or
// dragging jumps the view centre to that world point; arrow keys
// step the centre by half a viewport.

export interface MinimapLayout {
  scale: number;
  ox: number;
  oy: number;
  viewX: number;
  viewY: number;
  viewW: number;
  viewH: number;
}

export function minimapLayout(input: {
  width: number;
  height: number;
  viewport: { x: number; y: number; k: number };
  canvasW: number;
  canvasH: number;
  nodes: { x: number; y: number; w: number; h: number }[];
  pad?: number;
}): MinimapLayout {
  const { width: W, height: H, viewport: v, nodes } = input;
  const viewW = input.canvasW / v.k;
  const viewH = input.canvasH / v.k;
  const viewX = -v.x / v.k;
  const viewY = -v.y / v.k;
  const pad = input.pad ?? 80;
  const minX = Math.min(viewX, ...nodes.map((n) => n.x)) - pad;
  const minY = Math.min(viewY, ...nodes.map((n) => n.y)) - pad;
  const maxX = Math.max(viewX + viewW, ...nodes.map((n) => n.x + n.w)) + pad;
  const maxY = Math.max(viewY + viewH, ...nodes.map((n) => n.y + n.h)) + pad;
  const scale = Math.min(W / (maxX - minX), H / (maxY - minY));
  return {
    scale,
    ox: (W - (maxX - minX) * scale) / 2 - minX * scale,
    oy: (H - (maxY - minY) * scale) / 2 - minY * scale,
    viewX,
    viewY,
    viewW,
    viewH,
  };
}

/** Minimap pixel -> world point (the jump target). */
export function minimapToWorld(
  layout: MinimapLayout,
  px: number,
  py: number,
): { x: number; y: number } {
  return {
    x: (px - layout.ox) / layout.scale,
    y: (py - layout.oy) / layout.scale,
  };
}

/** Arrow-key jump: step the view centre half a viewport that way.
 *  Returns null for keys that are not arrows. */
export function minimapKeyJump(
  layout: MinimapLayout,
  key: string,
): { x: number; y: number } | null {
  const cx = layout.viewX + layout.viewW / 2;
  const cy = layout.viewY + layout.viewH / 2;
  switch (key) {
    case "ArrowLeft":
      return { x: cx - layout.viewW / 2, y: cy };
    case "ArrowRight":
      return { x: cx + layout.viewW / 2, y: cy };
    case "ArrowUp":
      return { x: cx, y: cy - layout.viewH / 2 };
    case "ArrowDown":
      return { x: cx, y: cy + layout.viewH / 2 };
    default:
      return null;
  }
}

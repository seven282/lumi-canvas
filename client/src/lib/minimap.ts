// Minimap geometry （迷你地图点击跳转 split): the layout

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
  let minX = viewX, minY = viewY, maxX = viewX + viewW, maxY = viewY + viewH;
  if (nodes.length > 0) {
    minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
    for (const n of nodes) {
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.w > maxX) maxX = n.x + n.w;
      if (n.y + n.h > maxY) maxY = n.y + n.h;
    }
  }
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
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
  return { x: (px - layout.ox) / layout.scale, y: (py - layout.oy) / layout.scale, };
}

/** Arrow-key jump: step the view centre half a viewport that
 *  way (Shift: a full viewport). Null for non-arrow keys. */
export function minimapKeyJump(
  layout: MinimapLayout,
  key: string,
  shift = false,
): { x: number; y: number } | null {
  const cx = layout.viewX + layout.viewW / 2;
  const cy = layout.viewY + layout.viewH / 2;
  const f = shift ? 1 : 0.5;
  switch (key) {
    case "ArrowLeft": return { x: cx - layout.viewW * f, y: cy };
    case "ArrowRight": return { x: cx + layout.viewW * f, y: cy };
    case "ArrowUp": return { x: cx, y: cy - layout.viewH * f };
    case "ArrowDown": return { x: cx, y: cy + layout.viewH * f };
    default: return null;
  }
}

/** +/- zoom while the minimap is focused (same 1.25 step as the
 *  global zoom keys; "=" / "_" are the unshifted keycaps). */
export function minimapZoomFactor(key: string): number | null {
  if (key === "+" || key === "=") return 1.25;
  if (key === "-" || key === "_") return 1 / 1.25;
  return null;
}

/** Where focus lands after Esc / Alt+M closes a focused minimap:
 *  back on its toggle button, else the canvas (phone hides the
 *  toggle), else nowhere. */
export function minimapFocusReturn(
  toggleVisible: boolean,
  canvasAvailable: boolean,
): "toggle" | "canvas" | null {
  return toggleVisible ? "toggle" : canvasAvailable ? "canvas" : null;
}

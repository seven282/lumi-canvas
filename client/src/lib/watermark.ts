// Watermark preview + export burn-in （水印预览， v1.2.5). The PNG
// export dialog previews the mark over the picture and, when on,
// draws the same mark into the exported canvas — preview geometry
// and export geometry share this module so they cannot drift.

import { CONTENT_PAPER } from "./tokens";
export type WatermarkPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "center"
  | "tile";

export const WATERMARK_POSITIONS: { key: WatermarkPosition; label: string }[] =
  ([
    ["bottom-right", "右下"], ["bottom-left", "左下"],
    ["top-right", "右上"], ["center", "居中"], ["tile", "平铺"],
  ] as [WatermarkPosition, string][]).map(([key, label]) => ({ key, label }));

export interface WatermarkSettings {
  text: string;
  position: WatermarkPosition;
  /** 10-90 percent. */
  opacity: number;
}

export const WATERMARK_DEFAULTS: WatermarkSettings = {
  text: "",
  position: "bottom-right",
  opacity: 45,
};

export function normalizeWatermark(
  raw: Partial<WatermarkSettings>,
): WatermarkSettings {
  const position = WATERMARK_POSITIONS.some((p) => p.key === raw.position)
    ? (raw.position as WatermarkPosition)
    : "bottom-right";
  const opacity = Number.isFinite(raw.opacity)
    ? Math.min(90, Math.max(10, Math.round(raw.opacity as number)))
    : WATERMARK_DEFAULTS.opacity;
  return { text: (raw.text ?? "").trim().slice(0, 40), position, opacity };
}

/** Font size for a canvas: readable at export size, never huge. */
export function watermarkFontPx(width: number, height: number): number {
  const base = Math.min(width, height);
  return Math.round(Math.min(96, Math.max(14, base * 0.045)));
}

/** Anchor point (textAlign/textBaseline centre) for one mark. */
export function watermarkAnchor(
  position: WatermarkPosition,
  width: number,
  height: number,
  fontPx: number,
): { x: number; y: number } {
  const pad = Math.round(fontPx * 0.9);
  switch (position) {
    case "bottom-left":
      return { x: pad * 2, y: height - pad };
    case "top-right":
      return { x: width - pad * 2, y: pad };
    case "center":
      return { x: width / 2, y: height / 2 };
    case "tile":
      return { x: width / 2, y: height / 2 };
    default:
      return { x: width - pad * 2, y: height - pad };
  }
}

/** Draw the watermark into an export canvas context. No-op when the
 *  text is empty. Tile mode repeats diagonally across the picture. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: WatermarkSettings,
): void {
  const s = normalizeWatermark(settings);
  if (!s.text || width <= 0 || height <= 0) return;
  const fontPx = watermarkFontPx(width, height);
  ctx.save();
  ctx.font = `600 ${fontPx}px system-ui, -apple-system, "PingFang SC", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = s.opacity / 100;
  ctx.fillStyle = CONTENT_PAPER;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = Math.max(2, fontPx / 8);
  if (s.position === "tile") {
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 7);
    const stepX = Math.max(fontPx * 9, width / 3);
    const stepY = Math.max(fontPx * 4.5, height / 4);
    for (let y = -height; y <= height; y += stepY) {
      for (let x = -width; x <= width; x += stepX) {
        ctx.fillText(s.text, x, y);
      }
    }
  } else {
    const a = watermarkAnchor(s.position, width, height, fontPx);
    ctx.fillText(s.text, a.x, a.y);
  }
  ctx.restore();
}

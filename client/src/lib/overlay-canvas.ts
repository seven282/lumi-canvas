// Painting added overlay layers onto export canvases (pixels only;
// the stored image stays clean).
import { blendCanvas, cardLayersOf, curvedTextLayout, fontPresetOf } from "./card-layers";
import { roundRectPath } from "./image-canvas";
import { hexToRgba, strokeColorFor, TEXT_LINE_HEIGHT } from "./text-style";
import type { CanvasNode } from "./types";
import { CONTENT_BLACK, CONTENT_BRAND } from "./tokens";

export const fontFamily =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

/** Merge a card's added text/shape layers onto an export canvas.
 *  Coordinates are card fractions mapped onto the target box, in
 *  stacking order, honouring hidden + opacity. This is the only
 *  place overlays touch pixels — the stored image stays clean. */
export function drawOverlaysOnCanvas(
  ctx: CanvasRenderingContext2D,
  node: CanvasNode,
  ox: number,
  oy: number,
  boxW: number,
  boxH: number,
) {
  for (const layer of cardLayersOf(node)) {
    const l = layer.overlay;
    if (!l || l.hidden) continue;
    ctx.save();
    ctx.globalAlpha = l.opacity;
    ctx.globalCompositeOperation = blendCanvas(l.blend);
    if (l.shadow > 0) {
      ctx.shadowColor = hexToRgba(l.shadowColor || CONTENT_BLACK, 0.45);
      ctx.shadowBlur = l.shadow;
      ctx.shadowOffsetY = Math.round(l.shadow / 3);
    }
    const cx = ox + l.x * boxW;
    const cy = oy + l.y * boxH;
    if (l.type === "shape") {
      const w = Math.max(8, l.w * boxW);
      const h = Math.max(8, l.h * boxH);
      const x = cx - w / 2;
      const y = cy - h / 2;
      const pad = Math.max(2, l.strokeWidth);
      ctx.fillStyle = l.fill || "transparent";
      ctx.strokeStyle = l.strokeColor || "transparent";
      ctx.lineWidth = l.strokeWidth;
      ctx.lineJoin = "round";
      ctx.beginPath();
      if (l.shapeType === "ellipse") ctx.ellipse(cx, cy, Math.max(1, w / 2 - pad), Math.max(1, h / 2 - pad), 0, 0, Math.PI * 2);
      else if (l.shapeType === "triangle") { ctx.moveTo(cx, y + pad); ctx.lineTo(x + w - pad, y + h - pad); ctx.lineTo(x + pad, y + h - pad); ctx.closePath(); }
      else if (l.shapeType === "diamond") { ctx.moveTo(cx, y + pad); ctx.lineTo(x + w - pad, cy); ctx.lineTo(cx, y + h - pad); ctx.lineTo(x + pad, cy); ctx.closePath(); }
      else if (l.shapeType === "line" || l.shapeType === "arrow") { ctx.moveTo(x + pad, cy); ctx.lineTo(x + w - pad, cy); }
      else roundRectPath(ctx, x + pad / 2, y + pad / 2, Math.max(1, w - pad), Math.max(1, h - pad), Math.min(14, w / 2, h / 2));
      if (l.shapeType !== "line" && l.shapeType !== "arrow" && l.fill) ctx.fill();
      if (l.strokeWidth > 0 && l.strokeColor) ctx.stroke();
      if (l.shapeType === "arrow") {
        ctx.beginPath();
        ctx.moveTo(x + w - pad, cy);
        ctx.lineTo(x + w - pad - 14, cy - 7);
        ctx.lineTo(x + w - pad - 14, cy + 7);
        ctx.closePath();
        ctx.fillStyle = l.strokeColor || l.fill;
        ctx.fill();
      }
    } else {
      const text = l.text.trim();
      if (text) {
        const fontPx = Math.max(10, l.size * boxW);
        ctx.font = `${l.bold ? 700 : 400} ${fontPx}px ${fontPresetOf(l.font).family}`;
        ctx.textAlign = l.align;
        ctx.textBaseline = "middle";
        const lines = text.split("\n");
        const lineH = fontPx * TEXT_LINE_HEIGHT;
        const blockH = lines.length * lineH;
        const maxLineW = Math.max(...lines.map((line) => ctx.measureText(line).width));
        const anchorX = l.align === "left" ? cx - maxLineW / 2 : l.align === "right" ? cx + maxLineW / 2 : cx;
        if (l.bg) {
          const padX = fontPx * 0.45;
          const padY = fontPx * 0.28;
          roundRectPath(ctx, cx - maxLineW / 2 - padX, cy - blockH / 2 - padY, maxLineW + padX * 2, blockH + padY * 2, fontPx * 0.32);
          ctx.fillStyle = hexToRgba(l.bg, l.bg === CONTENT_BRAND ? 0.92 : 0.55);
          ctx.fill();
        }
        const strokeW = l.strokeTextWidth > 0 ? l.strokeTextWidth : l.textStroke ? Math.max(2, fontPx / 7) : 0;
        if (l.curve && lines.length === 1) {
          const chars = [...(lines[0] ?? "")];
          const widths = chars.map((ch) => ctx.measureText(ch).width);
          const layout = curvedTextLayout(widths, l.curve);
          ctx.textAlign = "center";
          chars.forEach((ch, i) => {
            const pos = layout[i];
            if (!pos) return;
            ctx.save();
            ctx.translate(cx + pos.x, cy + pos.y);
            ctx.rotate(pos.angle);
            if (strokeW > 0) {
              ctx.lineWidth = strokeW;
              ctx.strokeStyle = l.strokeTextColor || strokeColorFor(l.color);
              ctx.lineJoin = "round";
              ctx.strokeText(ch, 0, 0);
            }
            ctx.fillStyle = l.color;
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          });
        } else {
          lines.forEach((line, i) => {
            const ly = cy - blockH / 2 + lineH * (i + 0.5);
            if (strokeW > 0) {
              ctx.lineWidth = strokeW;
              ctx.strokeStyle = l.strokeTextColor || strokeColorFor(l.color);
              ctx.lineJoin = "round";
              ctx.strokeText(line, anchorX, ly);
            }
            ctx.fillStyle = l.color;
            ctx.fillText(line, anchorX, ly);
          });
        }
        ctx.textAlign = "left";
      }
    }
    ctx.restore();
  }
}

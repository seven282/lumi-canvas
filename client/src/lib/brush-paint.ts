// Brush-stroke rasterisation for the image editor (v1.4.0
// split from useImageEditor.ts): paint + inpaint-mask modes.

import { CONTENT_PAPER } from "./tokens";
export type BrushStroke = { color: string; size: number; erase: boolean; points: { x: number; y: number }[] };

  export function paintBrushStrokes(ctx: CanvasRenderingContext2D, w: number, h: number, list: BrushStroke[], maskOnly = false) {
    for (const stroke of list) {
      ctx.save();
      ctx.globalCompositeOperation = stroke.erase && !maskOnly ? "destination-out" : "source-over";
      ctx.strokeStyle = maskOnly ? CONTENT_PAPER : stroke.color;
      ctx.fillStyle = maskOnly ? CONTENT_PAPER : stroke.color;
      ctx.lineWidth = Math.max(2, stroke.size * w);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const x = pt.x * w; const y = pt.y * h;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        if (pt) { ctx.beginPath(); ctx.arc(pt.x * w, pt.y * h, Math.max(1, stroke.size * w / 2), 0, Math.PI * 2); ctx.fill(); }
      } else ctx.stroke();
      ctx.restore();
    }
  }

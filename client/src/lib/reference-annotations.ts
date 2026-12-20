// Reference-image annotations （参考图标注， v1.3.9): the circles a
// user draws on a reference card in the image editor （圈注） used to
// stop at a comment card. Now they ride along with generation: the
// reference picture sent for vision description carries numbered
// orange circles, and the notes travel as text the server appends
// to the prompt — so "耳朵再小一点" marked on the 定稿图 actually
// constrains the next generation. Pure logic + a canvas painter
// over a minimal ctx shape, unit-tested in tests/optimize-139.

import { CONTENT_BRAND, CONTENT_PAPER } from "./tokens";
/** One circled spot on a card image; x/y/w/h are 0-1 fractions. */
export interface ReferenceAnnotation {
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
}

const clamp01 = (v: number) =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

/** Where on the picture a circle sits, in words a prompt can use:
 *  thirds grid （左上 / 上中 / … / 中央）. */
export function annotationRegionLabel(a: ReferenceAnnotation): string {
  const cx = clamp01(a.x + a.w / 2);
  const cy = clamp01(a.y + a.h / 2);
  const col = cx < 1 / 3 ? "左" : cx > 2 / 3 ? "右" : "中";
  const row = cy < 1 / 3 ? "上" : cy > 2 / 3 ? "下" : "中";
  if (col === "中" && row === "中") return "中央";
  if (col === "中") return `${row}中`;
  if (row === "中") return `${col}中`;
  return `${col}${row}`;
}

/** Numbered note lines matching the circles burned into the
 *  reference picture: `1. [左上] 耳朵再小一点`. Circles without a
 *  note still count — the mark itself says "pay attention here". */
export function annotationNoteLines(
  annotations: ReferenceAnnotation[],
): string[] {
  return annotations.map((a, i) => {
    const note = a.note.replace(/\s+/g, " ").trim().slice(0, 120);
    return `${i + 1}. [${annotationRegionLabel(a)}] ${note || "圈住处保持与参考图一致"}`;
  });
}

/** The instruction text sent with the reference payload; "" when
 *  the card has no annotations, so unmarked references are
 *  byte-identical to before. Capped to the server schema bound. */
export function referenceAnnotationInstruction(
  title: string,
  annotations: ReferenceAnnotation[],
): string {
  if (annotations.length === 0) return "";
  const who = title.trim() ? `「${title.trim().slice(0, 40)}」` : "";
  const lines = annotationNoteLines(annotations.slice(0, 12));
  return `参考图${who}带 ${lines.length} 处编号圈注（橙色圆圈+编号，意见拼进提示词）：${lines.join("；")}`.slice(
    0,
    2000,
  );
}

/** Minimal 2D context shape the painter needs (fakeable in tests). */
export interface AnnotationMarkCtx {
  // unknown: the real ctx accepts gradients/patterns too; we only
  // ever assign plain colour strings.
  strokeStyle: unknown;
  fillStyle: unknown;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  beginPath(): void;
  ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rotation: number,
    start: number,
    end: number,
  ): void;
  stroke(): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  fill(): void;
  fillText(text: string, x: number, y: number): void;
}

/** Burn numbered orange circles into the reference picture copy
 *  sent for vision description, so the model can tie each note to
 *  the spot it marks. The card's own image is never touched. */
export function drawAnnotationMarks(
  ctx: AnnotationMarkCtx,
  width: number,
  height: number,
  annotations: ReferenceAnnotation[],
): void {
  const base = Math.max(width, height);
  annotations.slice(0, 12).forEach((a, i) => {
    const cx = clamp01(a.x + a.w / 2) * width;
    const cy = clamp01(a.y + a.h / 2) * height;
    const rx = Math.max(base * 0.03, (clamp01(a.w) * width) / 2);
    const ry = Math.max(base * 0.03, (clamp01(a.h) * height) / 2);
    ctx.strokeStyle = CONTENT_BRAND;
    ctx.lineWidth = Math.max(2, base * 0.006);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Number badge at the circle's top-left, clamped on-canvas.
    const r = Math.max(9, base * 0.022);
    const bx = Math.min(width - r, Math.max(r, cx - rx));
    const by = Math.min(height - r, Math.max(r, cy - ry));
    ctx.fillStyle = CONTENT_BRAND;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CONTENT_PAPER;
    ctx.font = `bold ${Math.round(r * 1.25)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), bx, by + 1);
  });
}

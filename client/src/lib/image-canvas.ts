// Small canvas helpers shared by PNG export and overlay painting.

export function imageExt(mime: string, url: string): string {
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  const m = /\.(png|jpe?g|webp|gif)(?:\?|$)/i.exec(url);
  return (m?.[1] ?? "png").toLowerCase().replace("jpeg", "jpg");
}

// ---- Canvas PNG export ----
// Redraws the board (dot grid, edges, cards with their images) onto
// an offscreen canvas at up to 2x, capped at 4096px per side, so
// the whole canvas shares as one high-resolution image.
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export function wrapToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const lines: string[] = [];
  let rest = flat;
  while (rest && lines.length < maxLines) {
    if (ctx.measureText(rest).width <= maxWidth) {
      lines.push(rest);
      rest = "";
      break;
    }
    let cut = rest.length;
    while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxWidth) {
      cut--;
    }
    // Prefer breaking at a space for Latin text; CJK breaks anywhere.
    const spaceAt = rest.lastIndexOf(" ", cut);
    if (spaceAt > cut * 0.6) cut = spaceAt;
    lines.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest && lines.length > 0) {
    const last = lines.length - 1;
    lines[last] = truncateToWidth(ctx, `${lines[last]}${rest}`, maxWidth);
  }
  return lines;
}

// Text-card styling: presets, colours, style <-> node.data mapping and
// content-derived height measurement.
import { clamp } from "./primitives";
import { taskStats } from "./task-list";
import { CONTENT_BLACK, CONTENT_BRAND, CONTENT_PAPER, CONTENT_SWATCHES } from "./tokens";

// ---- Text cards （文字编辑） ----------------------------------------
// A text card is pure styled text on the canvas — no card chrome.
// Style lives in node.data as strings: text / preset / fontSize /
// bold / color ("" = follow theme) / align / bg ("" = none) /
// stroke. Height is derived from content + width, never hand-set.

export interface TextStyle {
  fontSize: number;
  bold: boolean;
  color: string;
  align: "left" | "center" | "right";
  bg: string;
  stroke: boolean;
  preset: string;
}

export const TEXT_PRESETS: {
  key: string;
  label: string;
  style: Omit<TextStyle, "preset">;
}[] = [
  {
    key: "title",
    label: "标题",
    style: { fontSize: 40, bold: true, color: "", align: "left", bg: "", stroke: false },
  },
  {
    key: "body",
    label: "正文",
    style: { fontSize: 20, bold: false, color: "", align: "left", bg: "", stroke: false },
  },
  {
    key: "subtitle",
    label: "字幕",
    style: { fontSize: 32, bold: true, color: CONTENT_PAPER, align: "center", bg: CONTENT_BLACK, stroke: true },
  },
  {
    key: "annotation",
    label: "标注",
    style: { fontSize: 16, bold: true, color: CONTENT_PAPER, align: "left", bg: CONTENT_BRAND, stroke: false },
  },
];

export const TEXT_COLORS = CONTENT_SWATCHES;

export const TEXT_PAD_X = 10;
export const TEXT_PAD_Y = 6;
export const TEXT_LINE_HEIGHT = 1.3;

export function textStyleOf(data: Record<string, string>): TextStyle {
  const size = Number(data.fontSize);
  return {
    fontSize: Number.isFinite(size) && size > 0 ? clamp(size, 12, 96) : 28,
    bold: data.bold === "1",
    color: data.color ?? "",
    align:
      data.align === "center" || data.align === "right" ? data.align : "left",
    bg: data.bg ?? "",
    stroke: data.stroke === "1",
    preset: data.preset ?? "",
  };
}

export function textStyleData(style: TextStyle): Record<string, string> {
  return {
    preset: style.preset,
    fontSize: String(Math.round(style.fontSize)),
    bold: style.bold ? "1" : "",
    color: style.color,
    align: style.align,
    bg: style.bg,
    stroke: style.stroke ? "1" : "",
  };
}

/** Backgrounds render translucent so text sits on the canvas / image
 *  instead of a solid slab; the annotation chip stays near-solid. */
export function textBgAlpha(style: TextStyle): number {
  return style.preset === "annotation" ? 0.92 : 0.55;
}

export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m || !m[1]) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Stroke colour contrasts with the fill: dark outline on light
 *  text, light outline on dark text. */
export function strokeColorFor(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m || !m[1]) return CONTENT_BLACK;
  const n = parseInt(m[1], 16);
  const lum =
    0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? CONTENT_BLACK : CONTENT_PAPER;
}

/** DOM text outline via layered shadows (keeps the fill intact,
 *  unlike -webkit-text-stroke which eats into glyphs). */
export function textStrokeShadow(color: string, fontSize: number): string {
  const sc = strokeColorFor(color);
  const d = Math.max(1, fontSize / 18);
  const parts: string[] = [];
  for (const [dx, dy] of [
    [d, 0],
    [-d, 0],
    [0, d],
    [0, -d],
    [d * 0.75, d * 0.75],
    [-d * 0.75, d * 0.75],
    [d * 0.75, -d * 0.75],
    [-d * 0.75, -d * 0.75],
  ] as const) {
    parts.push(`${dx}px ${dy}px 0 ${sc}`);
  }
  parts.push(`0 0 ${Math.max(2, fontSize / 10)}px ${sc}`);
  return parts.join(", ");
}

let measureCtx: CanvasRenderingContext2D | null = null;
/** Wrapped line count for text at a card width (CJK breaks anywhere,
 *  Latin prefers spaces) — mirrors the DOM rendering closely enough
 *  to size the box; the card clips nothing because height follows. */
export function measureTextHeight(
  text: string,
  width: number,
  style: TextStyle,
): number {
  if (!measureCtx) {
    measureCtx = document.createElement("canvas").getContext("2d");
  }
  const lineH = style.fontSize * TEXT_LINE_HEIGHT;
  const minH = 60;
  if (!measureCtx || !text.trim()) return Math.max(minH, lineH + TEXT_PAD_Y * 2);
  measureCtx.font = `${style.bold ? 700 : 400} ${style.fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
  const maxW = Math.max(40, width - TEXT_PAD_X * 2);
  let lines = 0;
  for (const paragraph of text.split("\n")) {
    if (!paragraph) {
      lines += 1;
      continue;
    }
    let rest = paragraph;
    while (rest) {
      if (measureCtx.measureText(rest).width <= maxW) {
        lines += 1;
        break;
      }
      let cut = rest.length;
      while (cut > 1 && measureCtx.measureText(rest.slice(0, cut)).width > maxW) {
        cut--;
      }
      const spaceAt = rest.lastIndexOf(" ", cut);
      if (spaceAt > cut * 0.6) cut = spaceAt;
      lines += 1;
      rest = rest.slice(cut).replace(/^ /, "");
      if (!rest) break;
    }
  }
  // Task lists of 2+ render a done/total progress line under the
  // items (v1.5.0) — reserve its height so it never clips.
  if (taskStats(text).total >= 2) lines += 1;
  return Math.max(minH, Math.ceil(lines * lineH + TEXT_PAD_Y * 2));
}

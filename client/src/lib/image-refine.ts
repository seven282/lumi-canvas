// Image refinement batch 1 (v1.4.2): pure geometry / pixel logic
// for the 图片精修 dialog — grid splitting （宫格切分）, three-view
// presets （三视图预设， keys feed the existing multi-angle
// generation), and foreground/background layer splitting （拆图层，
// alpha comes from the existing cutout engine). Prompt reverse
// inference （提示词反推） is the reversePrompt server action; its
// result shaping helpers live here too. No DOM in this module.

export interface GridPreset {
  key: string;
  label: string;
  cols: number;
  rows: number;
}

export const GRID_PRESETS: GridPreset[] = [
  { key: "2x2", label: "2×2 四宫格", cols: 2, rows: 2 },
  { key: "3x3", label: "3×3 九宫格", cols: 3, rows: 3 },
  { key: "3x2", label: "3列×2行", cols: 3, rows: 2 },
  { key: "2x3", label: "2列×3行", cols: 2, rows: 3 },
  { key: "3x1", label: "横排三格", cols: 3, rows: 1 },
  { key: "1x3", label: "竖排三格", cols: 1, rows: 3 },
];

export interface GridTile {
  row: number;
  col: number;
  /** Source-pixel rectangle to cut. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Cut rectangles for a cols×rows grid. `insetPct` trims that share
 *  of each cell from every side, which removes the divider lines /
 *  gutters expression sheets and storyboards usually carry. Tiles
 *  are row-major and never empty (at least 1px). */
export function gridTiles(
  width: number,
  height: number,
  cols: number,
  rows: number,
  insetPct = 0,
): GridTile[] {
  const c = Math.max(1, Math.min(6, Math.floor(cols) || 1));
  const r = Math.max(1, Math.min(6, Math.floor(rows) || 1));
  const inset = Math.max(0, Math.min(20, insetPct)) / 100;
  const tiles: GridTile[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) {
      const cellX = (col * width) / c;
      const cellY = (row * height) / r;
      const cellW = width / c;
      const cellH = height / r;
      const x = Math.round(cellX + cellW * inset);
      const y = Math.round(cellY + cellH * inset);
      const w = Math.max(1, Math.round(cellW * (1 - inset * 2)));
      const h = Math.max(1, Math.round(cellH * (1 - inset * 2)));
      tiles.push({
        row,
        col,
        x: Math.min(x, Math.max(0, width - 1)),
        y: Math.min(y, Math.max(0, height - 1)),
        w: Math.min(w, Math.max(1, width - x)),
        h: Math.min(h, Math.max(1, height - y)),
      });
    }
  }
  return tiles;
}

/** Canvas placement for split tiles: a grid of cards to the right
 *  of the source card, same reading order as the tiles. */
export function tileCardPositions(
  source: { x: number; y: number; w: number },
  cols: number,
  count: number,
  cardW = 264,
  cardH = 330,
  gap = 28,
): { x: number; y: number }[] {
  const c = Math.max(1, cols);
  return Array.from({ length: count }, (_, i) => ({
    x: Math.round(source.x + source.w + 64 + (i % c) * (cardW + gap)),
    y: Math.round(source.y + Math.floor(i / c) * (cardH + gap)),
  }));
}

export interface ViewPreset {
  key: string;
  label: string;
  desc: string;
  /** ANGLE_DEFS keys for the existing multi-angle generation. */
  angleKeys: string[];
}

export const VIEW_PRESETS: ViewPreset[] = [
  {
    key: "turnaround",
    label: "标准三视图",
    desc: "正面 / 侧面 / 背面，填进多角度资产槽",
    angleKeys: ["front", "side", "back"],
  },
  {
    key: "turnaround-expr",
    label: "三视图 + 表情集",
    desc: "正 / 侧 / 背 + 九宫格表情，IP 定稿常用",
    angleKeys: ["front", "side", "back", "expressions"],
  },
  {
    key: "four-view",
    label: "四视图",
    desc: "正 / 侧 / 背 / 俯视，建模与视频参考更全",
    angleKeys: ["front", "side", "back", "top"],
  },
];

/** Split RGBA pixels into a subject layer (cutout alpha applied)
 *  and a background layer (subject area filled with the estimated
 *  backdrop colour, feathered by the same alpha so the two layers
 *  recompose without a seam). Pure: inputs are not mutated. */
export function splitLayerPixels(
  rgba: Uint8ClampedArray,
  alpha: Float32Array,
  bg: [number, number, number],
): { subject: Uint8ClampedArray; background: Uint8ClampedArray } {
  const subject = new Uint8ClampedArray(rgba.length);
  const background = new Uint8ClampedArray(rgba.length);
  const pixels = Math.min(alpha.length, Math.floor(rgba.length / 4));
  for (let i = 0; i < pixels; i++) {
    const a = Math.max(0, Math.min(1, alpha[i] ?? 0));
    const o = i * 4;
    subject[o] = rgba[o] ?? 0;
    subject[o + 1] = rgba[o + 1] ?? 0;
    subject[o + 2] = rgba[o + 2] ?? 0;
    subject[o + 3] = Math.round(a * (rgba[o + 3] ?? 255));
    // Background keeps the original where the subject is absent
    // and fades to the backdrop colour under the subject.
    background[o] = Math.round((rgba[o] ?? 0) * (1 - a) + bg[0] * a);
    background[o + 1] = Math.round((rgba[o + 1] ?? 0) * (1 - a) + bg[1] * a);
    background[o + 2] = Math.round((rgba[o + 2] ?? 0) * (1 - a) + bg[2] * a);
    background[o + 3] = 255;
  }
  return { subject, background };
}

export interface ReversePromptResult {
  promptEn: string;
  promptZh: string;
  negative: string;
  styleTags: string[];
}

/** Normalise a reverse-prompt result for display / saving: trim,
 *  cap lengths, drop empty or duplicate style tags. */
export function cleanReversePrompt(
  raw: ReversePromptResult,
): ReversePromptResult {
  const tags: string[] = [];
  for (const tag of raw.styleTags) {
    const t = tag.trim().slice(0, 24);
    if (t && !tags.includes(t)) tags.push(t);
    if (tags.length >= 8) break;
  }
  return {
    promptEn: raw.promptEn.replace(/\s+/g, " ").trim().slice(0, 1200),
    promptZh: raw.promptZh.trim().slice(0, 600),
    negative: raw.negative.replace(/\s+/g, " ").trim().slice(0, 400),
    styleTags: tags,
  };
}

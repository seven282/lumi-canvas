// Design tokens (JS side) — single source for values code needs:
// card palette, icon sizes, motion durations. The CSS side lives in
// styles/tokens.css; keep the two in step (docs/COMPONENTS.md).
// Exported code (UI design mode) reads its own design tokens from
// lib/ui-design.ts, which follows the same naming.

/** Card type palette: deeper, less saturated so type badges read as
 *  labels, not stickers, in both themes. Colour only sorts; the
 *  card title/image carries the emphasis. */
export const CARD_COLORS: Record<string, string> = {
  orange: "#e85d04",
  lime: "#6d9c2e",
  blue: "#2f8fc4",
  rose: "#d94f70",
  violet: "#8a6fd6",
  sand: "#c98a2d",
  teal: "#1a9e8f",
  indigo: "#5b63c9",
};

/** Same palette as rgb triplets for rgba() tints. color-mix() would
 *  be tidier, but older Android WebViews drop it, leaving cards
 *  see-through. */
export const CARD_COLOR_RGB: Record<string, string> = {
  orange: "232,93,4",
  lime: "109,156,46",
  blue: "47,143,196",
  rose: "217,79,112",
  violet: "138,111,214",
  sand: "201,138,45",
  teal: "26,158,143",
  indigo: "91,99,201",
};

/** Translucent tint of a card colour key. */
export function tintOf(colorKey: string, alpha: number): string {
  return `rgba(${CARD_COLOR_RGB[colorKey] ?? CARD_COLOR_RGB.orange}, ${alpha})`;
}

/** Colour-picker swatch chrome (v1.6.29): the custom-colour
 *  rainbow and the "no colour" slash, defined once instead of
 *  copy-pasted gradient strings in every style menu. These are
 *  picker data, not theme colours — they stay literal. */
export const SWATCH_RAINBOW =
  "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)";
export const SWATCH_NONE =
  "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)";

/** Stored-content default colours: written into card data, so
 *  they must stay literal hex (exports read them back). */
export const CONTENT_BRAND = "#f96302";
export const CONTENT_INK = "#17171a";
export const CONTENT_PAPER = "#ffffff";
export const CONTENT_BLACK = "#000000";
export const CONTENT_MIST = "#f4f4f6";
export const CONTENT_SHAPE_FILL = "#2f8fc4";

/** Icon size scale (Lucide is the only icon set). */
export const ICON_SIZE = {
  xs: 13,
  sm: 15,
  md: 18,
  lg: 22,
} as const;

/** Canvas-world stacking (v1.6.30): cards stack by their own z
 *  (small integers), so world overlays sit in named bands far
 *  above any card count — edges under cards' menus, multi-select
 *  bar above edges, snap/selection guides on top. Shell chrome
 *  uses the CSS --z-* scale instead; the two never interleave
 *  because the world is its own stacking context. */
export const CANVAS_Z = {
  guide: 5,
  edge: 150000,
  multiBar: 250000,
  overlay: 290000,
  overlayTop: 290001,
  selection: 300000,
} as const;

/** Motion durations (ms), JS mirror of the CSS --dur-* tokens
 *  for code that schedules around an animation. */
export const DUR_MS = {
  micro: 120,
  standard: 220,
  panel: 320,
  exit: 180,
} as const;

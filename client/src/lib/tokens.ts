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

/** Same palette as rgb triplets for rgba() tints. color mix would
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
/** Text-card colour swatches (stored into card data on pick). */
export const CONTENT_SWATCHES = [
  CONTENT_PAPER, CONTENT_INK, CONTENT_BRAND, "#f59e0b", "#ef4444",
  "#ec4899", "#8a6fd6", CONTENT_SHAPE_FILL, "#1a9e8f", "#6d9c2e",
];
/** iOS system blue pair for UI-design critique fixes. */
export const CONTENT_IOS_BLUE = "#007aff";
export const CONTENT_IOS_BLUE_DARK = "#0a84ff";
/** Transparent-preview checker + dark preview backdrop
 *  (usePngExport): preview chrome, not theme surfaces. */
export const CONTENT_CHECKER = "#d6d6dc";
export const CONTENT_PREVIEW_DARK = "#17171c";
/** Boot crash screen palette (fix 287): main.tsx renders it
 *  with inline styles so it survives a broken stylesheet, but
 *  the values live here once and a test asserts they still
 *  match styles/tokens.css (--bg/--text/--dim/--accent/
 *  --on-accent/--surface-2 dark, --surface light). */
export const CRASH_THEME = {
  dark: {
    bg: "#101012", text: "#f4f4f6", dim: "#a6a6b0",
    accent: "#ff7a1a", onAccent: "#1d0e00", surface: "#2a2a31",
  },
  light: {
    bg: "#ececee", text: "#17171a", dim: "#5f5f69",
    accent: "#b54502", onAccent: "#ffffff", surface: "#ffffff",
  },
} as const;
/** Canvas appearance preset backgrounds (lib/canvas-appearance). */
export const CONTENT_CANVAS_BG: Record<string, string> = {
  ink: "#17181c", slate: "#2b3038", paper: "#f4f1ea",
  mist: "#dfe8f2", sage: "#e2ead9",
};

/** Icon size scale (Lucide is the only icon set). Revised to
 *  the measured mainstream (review item 31): size={15} x196,
 *  17 x90, 16 x85, 14 x66, 13 x63, 18 x25, 12 x25 across
 *  client/src — the old 13/15/18/22 ladder had zero call-site
 *  references and its md step (18) was not what the UI
 *  actually uses. 13/15/17/22 are the ladder; 12/14/16/18
 *  remain as legacy off-ladder sizes ratcheted in
 *  scripts/check-tokens.mjs (only ever fewer), and larger
 *  size={} values are avatar/button/spinner geometry, not
 *  icons. New icon call sites use a ladder value. */
export const ICON_SIZE = {
  xs: 13,
  sm: 15,
  md: 17,
  lg: 22,
} as const;

/** Light-theme token fallbacks for canvas rendering code that
 *  reads CSS variables via getComputedStyle (canvas-png
 *  export): when a variable is missing the export must still
 *  match styles/tokens.css :root values exactly — the --dim
 *  fallback had drifted to #6f6f78 vs the token #5f5f69
 *  (review item 32). Keep in step with tokens.css. */
export const LIGHT_TOKEN_FALLBACK: Record<string, string> = {
  "--canvas": "#ececee",
  "--dot": "#c6c6cd",
  "--surface": CONTENT_PAPER,
  "--surface-2": CONTENT_MIST,
  "--text": CONTENT_INK,
  "--dim": "#5f5f69",
  "--border": "rgba(20,20,25,0.09)",
  "--edge": "#82828e",
};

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


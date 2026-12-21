import type { StringMap } from "./types";
// Design tokens (JS side): card palette, icon sizes, motion
// durations. CSS side in styles/tokens.css — keep in step.

/** Card type palette: deeper, less saturated so type badges read as labels, not stickers, in both themes. Colour
 *  only sorts; the card title/image carries the emphasis. */
export const CARD_COLORS: StringMap = {
  orange: "#e85d04",
  lime: "#6d9c2e",
  blue: "#2f8fc4",
  rose: "#d94f70",
  violet: "#8a6fd6",
  sand: "#c98a2d",
  teal: "#1a9e8f",
  indigo: "#5b63c9",
};

/** Same palette as rgb triplets for rgba() tints. color mix would be tidier, but older Android WebViews drop it,
 *  leaving cards see-through. */
export const CARD_COLOR_RGB: StringMap = {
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

/** Colour-picker swatch chrome, defined once. Picker data, not theme colours — stays literal. */
export const SWATCH_RAINBOW =
  "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)";
export const SWATCH_NONE =
  "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)";

/** Stored-content default colours: written into card data, so they must stay literal hex (exports read them back).
 */
export const CONTENT_BRAND = "#f96302";
export const CONTENT_INK = "#17171a";
export const CONTENT_PAPER = "#ffffff";
export const CONTENT_BLACK = "#000000";
export const CONTENT_MIST = "#f4f4f6";
export const CONTENT_CREAM = "#fff4e2";
export const CONTENT_SHAPE_FILL = "#2f8fc4";
/** Text-card colour swatches (stored into card data on pick). */
export const CONTENT_SWATCHES = [
  CONTENT_PAPER, CONTENT_INK, CONTENT_BRAND, "#f59e0b", "#ef4444",
  "#ec4899", "#8a6fd6", CONTENT_SHAPE_FILL, "#1a9e8f", "#6d9c2e",
];
/** iOS system blue pair for UI-design critique fixes. */
export const CONTENT_IOS_BLUE = "#007aff";
export const CONTENT_IOS_BLUE_DARK = "#0a84ff";
/** Transparent-preview checker + dark preview backdrop (usePngExport): preview chrome, not theme surfaces. */
export const CONTENT_CHECKER = "#d6d6dc";
export const CONTENT_PREVIEW_DARK = "#17171c";
/** Boot crash palette: inline-styled in main.tsx so it survives a broken stylesheet; a test asserts these match
 *  styles/tokens.css. */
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
export const CONTENT_CANVAS_BG: StringMap = {
  ink: "#17181c", slate: "#2b3038", paper: "#f4f1ea",
  mist: "#dfe8f2", sage: "#e2ead9",
};

/** Icon size ladder (#545): badge 11 (inline badge/lock glyphs), xs 13, sm 15, md 17, lg 22, xl 24 (empty-state
 *  medallions; also the dense 24px icon-button box). Off-ladder literals ratcheted to zero in check-tokens.mjs;
 *  larger size={} (28+) is avatar/button geometry. New call sites use a ladder token, never a bare number. */
export const ICON_SIZE = { badge: 11, xs: 13, sm: 15, md: 17, lg: 22, xl: 24, } as const;

/** Light-theme fallbacks for canvas code reading CSS vars: must match styles/tokens.css:root exactly. */
export const LIGHT_TOKEN_FALLBACK: StringMap = {
  "--canvas": "#ececee",
  "--dot": "#c6c6cd",
  "--surface": CONTENT_PAPER,
  "--surface-2": CONTENT_MIST,
  "--text": CONTENT_INK,
  "--dim": "#5f5f69",
  "--border": "rgba(20,20,25,0.09)",
  "--edge": "#82828e",
};

/** Canvas-world stacking: overlays in named bands far above card z. Shell chrome uses CSS --z-*; the two never
 *  interleave (world is its own stacking context). */
export const CANVAS_Z = {
  guide: 5,
  edge: 150000,
  multiBar: 250000,
  overlay: 290000,
  overlayTop: 290001,
  selection: 300000,
} as const;

/** Motion durations (ms), JS mirror of the CSS --dur-* tokens for code that schedules around an animation. */
export const DUR_MS = { micro: 120, standard: 220, panel: 320, exit: 180, } as const;


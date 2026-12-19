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

/** Icon size scale (Lucide is the only icon set). */
export const ICON_SIZE = {
  xs: 13,
  sm: 15,
  md: 18,
  lg: 22,
} as const;

/** Motion durations, mirroring --dur-* in styles/tokens.css. */
export const MOTION_MS = {
  micro: 120,
  standard: 220,
  panel: 320,
  exit: 180,
} as const;

/** Radius scale, mirroring --radius-* in styles/tokens.css. */
export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
} as const;

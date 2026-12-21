// Shared primitives: tiny pure helpers (clamp, colour sanitising,
// escaping, tag/duration parsing). Import directly, no barrel.

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Finite clamp (review 166: one implementation for the former
 *  ui-design / cutout copies). Two shapes: clampNum(v, lo, hi)
 *  for pixel math (non-finite -> lo) and clampNum(v, fallback,
 *  lo, hi) for untrusted JSON (non-finite / non-number ->
 *  fallback). Self-contained: cutout-worker serialises it into
 *  a Blob worker via toString(). */
export function clampNum(v: number, lo: number, hi: number): number;
export function clampNum(v: unknown, fallback: number, lo: number, hi: number): number;
export function clampNum(v: unknown, a: number, b: number, c?: number): number {
  const fallback = c === undefined ? a : a;
  const lo = c === undefined ? a : b;
  const hi = c === undefined ? b : c;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/** Colours enter from card data (incl. imported project JSON) and
 *  land in SVG attributes, canvas fillStyle and the exported
 *  read-only HTML style attribute. Only plain hex / transparent /
 *  empty (meaning "none") survive; anything else — e.g. a crafted
 *  `red;position:fixed;inset:0` — falls back. */
export function safeColor(raw: string, fallback: string): string {
  const v = raw.trim();
  if (v === "" || v === "transparent") return v;
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
}

/** Filename base for downloads / ZIP entries: no path separators,
 *  control chars, leading/trailing dots (hidden files, Windows
 *  trailing-dot stripping) or reserved Windows device names. */
export function sanitizeFileBase(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 60)
    .replace(/[.-]+$/g, "");
  if (!cleaned) return fallback;
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)
    ? `${cleaned}-`
    : cleaned;
}

/** Trimmed optional text (review11: one copy for the five
 *  video-export modules that each defined it). */
export const cleanText = (v: string | undefined) => (v ?? "").trim();

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** CSV cell: RFC-4180 quoting plus spreadsheet formula-injection
 *  guard (a title starting with = + - @ must not execute when the
 *  exported清单 is opened in Excel/Sheets). */
export function csvCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function parseTags(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,，、]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export { parseDurationSeconds } from "./duration";

/** A card's title lives only above the card （顶部标题）; the card body
 *  and every export show content alone. Older / AI-written cards
 *  often repeat the title as the body's first line (plain, a
 *  Markdown heading, bold, or with a trailing colon / role note) —
 *  strip that one line so the title never appears twice. Anything
 *  else is returned untouched, and stored data is never rewritten:
 *  this is display/export normalisation only. */
export function stripLeadingTitle(
  text: string | undefined,
  title: string | undefined,
): string {
  const body = text ?? "";
  const t = (title ?? "").trim();
  if (!t || !body.trim()) return body;
  const lines = body.split("\n");
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx < 0) return body;
  const first = (lines[firstIdx] ?? "")
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:\*\*|__)(.+)(?:\*\*|__)$/, "$1")
    .trim()
    .replace(/[:：]$/, "")
    .trim();
  const isTitleLine =
    first === t ||
    (first.startsWith(t) && /^[（(].*[）)]$/.test(first.slice(t.length).trim()));
  if (!isTitleLine) return body;
  return lines
    .slice(firstIdx + 1)
    .join("\n")
    .replace(/^\n+/, "");
}

// ---- Contrast (WCAG relative luminance) -----------------------------
export function contrastRatio(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const m = hex.replace("#", "");
    const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
    const chan = (i: number) => {
      const v = parseInt(full.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * chan(0) + 0.7152 * chan(2) + 0.0722 * chan(4);
  };
  const a = lum(fg); const b = lum(bg);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

// Shared primitives (v1.2.2 split from lib/core.ts): the tiny
// pure helpers every other lib module builds on — clamp, colour
// sanitising, filename/HTML/CSV escaping, tag + duration parsing.
// core.ts re-exports everything here so existing imports hold;
// new modules import from here directly (no cycles).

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

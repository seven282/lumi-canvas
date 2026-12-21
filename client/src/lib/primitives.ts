// Shared primitives: tiny pure helpers. Import directly.

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Finite clamp, two shapes: (v, lo, hi) pixel math,
 *  (v, fallback, lo, hi) untrusted JSON. Self-contained:
 *  serialised into the cutout worker via toString(). */
export function clampNum(v: number, lo: number, hi: number): number;
export function clampNum(v: unknown, fallback: number, lo: number, hi: number): number;
export function clampNum(v: unknown, a: number, b: number, c?: number): number {
  const fallback = c === undefined ? a : a;
  const lo = c === undefined ? a : b;
  const hi = c === undefined ? b : c;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/** Colour sanitising: only hex / transparent / empty
 *  survive; crafted values fall back. */
export function safeColor(raw: string, fallback: string): string {
  const v = raw.trim();
  if (v === "" || v === "transparent") return v;
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
}

/** Filename base: no separators/controls/edge dots or
 *  reserved Windows names. */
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

/** CSV cell: RFC-4180 + formula-injection guard. */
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

/** Strip a repeated title first line (plain/heading/bold/
 *  colon variants). Display/export only; stored data kept. */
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

// ---- Contrast (WCAG relative luminance) ---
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

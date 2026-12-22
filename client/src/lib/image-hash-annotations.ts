// Image hash + annotation/text-layer model split from image-tools: perceptual hash for duplicate detection,
// annotation parsing, image text presets.
import { CONTENT_BLACK, CONTENT_BRAND, CONTENT_PAPER } from "./tokens";
import { fetchRequired } from "./export-fetch";
import { createSharedDecode } from "./canvas-png-scale";

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** One export's shared full-size decodes (v1.6.91): pass every
 *  target URL (duplicates included); cards sharing an image
 *  reuse one fetch+decode, released after its last use —
 *  call release(url) after each card and disposeAll() when
 *  the export ends or aborts. Pixels are the untouched
 *  original decode, so batch output is unchanged. */
export function sharedExportImages(urls: readonly string[]) {
  return createSharedDecode(
    urls,
    async (url) => {
      const res = await fetchRequired(url);
      if (!res.ok) throw new Error("fetch failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      try {
        return {
          img: await loadImageElement(objectUrl),
          objectUrl,
          size: blob.size,
        };
      } catch (e) {
        URL.revokeObjectURL(objectUrl);
        throw e;
      }
    },
    (v) => URL.revokeObjectURL(v.objectUrl),
  );
}

// Perceptual average-hash for duplicate-image detection: same picture
// uploaded twice (or lightly recompressed) hashes nearly identically.
export async function imageAverageHash(url: string): Promise<string | null> {
  try {
    const res = await fetchRequired(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objectUrl);
      const canvas = document.createElement("canvas");
      canvas.width = 8;
      canvas.height = 8;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, 8, 8);
      const pixels = ctx.getImageData(0, 0, 8, 8).data;
      const grays: number[] = [];
      for (let i = 0; i < pixels.length; i += 4) {
        grays.push(0.299 * (pixels[i] ?? 0) + 0.587 * (pixels[i + 1] ?? 0) + 0.114 * (pixels[i + 2] ?? 0),);
      }
      const avg = grays.reduce((a, b) => a + b, 0) / grays.length;
      return grays.map((g) => (g >= avg ? "1" : "0")).join("");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

export function hashDistance(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) d++;
  }
  return d;
}

// ---- Image editing helpers (crop / annotate / upscale) ----

export interface Annotation {
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
}

/** A text layer edited on the image （表情包字幕 / 封面标题）, saved
 *  back as an independent card layer — never burned into the image;
 *  export merges it. x/y are centre fractions; size is font px as a
 *  fraction of width so it scales with the picture. */
export interface ImageTextLayer {
  id: number;
  overlayId?: string;
  name?: string;
  opacity?: number;
  hidden?: boolean;
  locked?: boolean;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  bold: boolean;
  align: "left" | "center" | "right";
  bg: string;
  stroke: boolean;
  font?: string;
  curve?: number;
  blend?: string;
  shadow?: number;
  strokeTextColor?: string;
  strokeTextWidth?: number;
}

export const IMAGE_TEXT_PRESETS: {
  key: string;
  label: string;
  style: Omit<ImageTextLayer, "id" | "text" | "x" | "y">;
}[] = [
  {
    key: "title",
    label: "标题",
    style: { size: 0.1, color: CONTENT_PAPER, bold: true, align: "center", bg: "", stroke: true },
  },
  {
    key: "subtitle",
    label: "字幕",
    style: { size: 0.07, color: CONTENT_PAPER, bold: true, align: "center", bg: CONTENT_BLACK, stroke: true },
  },
  {
    key: "annotation",
    label: "标注",
    style: { size: 0.045, color: CONTENT_PAPER, bold: true, align: "left", bg: CONTENT_BRAND, stroke: false },
  },
];

export function parseAnnotations(data: Record<string, string>): Annotation[] {
  try {
    const parsed: unknown = JSON.parse(data.annotations ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((a) => {
      if (!a || typeof a !== "object") return [];
      const r = a as Record<string, unknown>;
      const num = (v: unknown) =>
        typeof v === "number" && Number.isFinite(v) ? v : 0;
      return [
        { x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h), note: typeof r.note === "string" ? r.note : "", },
      ];
    });
  } catch {
    return [];
  }
}

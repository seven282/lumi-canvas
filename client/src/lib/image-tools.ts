// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type CutoutOptions, type CutoutResult, cutoutFromPixels } from "./cutout";
import { clamp } from "./primitives";
import { hasCardImage } from "./card-layers";
import { cutoutFromPixelsAsync } from "./cutout-worker";
import { type CanvasEdge, type CanvasNode } from "./types";
import {
drawAnnotationMarks,
referenceAnnotationInstruction,
} from "./reference-annotations";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { CONTENT_BLACK, CONTENT_BRAND, CONTENT_PAPER } from "./tokens";

// ---- Image upload processing (performance) ----
// Large photos are downscaled/compressed in the browser before upload
// and a small thumbnail is generated alongside, so cards render the
// thumbnail and only previews load the full image. Transparent PNGs
// stay PNG; GIFs keep their animation (thumbnail from first frame).
export interface ProcessedImage {
  dataBase64: string;
  mimeType: string;
  thumbBase64?: string;
  thumbMimeType?: string;
  note: string;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.includes(",") ? result.slice(result.indexOf(",") + 1) : result);
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** Reference picture for generation: the card's own finalized image,
 *  else a linked character/subject/image, else its angle slot front.
 *  Generation carries this picture (vision-described server-side)
 *  so the subject design stays identical instead of text-only. */
export function referenceNodeFor(
  source: CanvasNode,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): CanvasNode | null {
  if (hasCardImage(source)) return source;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const slotId = Number(source.data.slotFront);
  if (Number.isFinite(slotId) && slotId > 0) {
    const slot = byId.get(slotId);
    if (slot && hasCardImage(slot)) return slot;
  }
  const linkedIds: number[] = [];
  for (const e of edges) {
    if (e.fromId === source.id) linkedIds.push(e.toId);
    if (e.toId === source.id) linkedIds.push(e.fromId);
  }
  const linked = linkedIds.map((id) => byId.get(id)).filter((n): n is CanvasNode => !!n && hasCardImage(n));
  return (
    linked.find((n) => n.kind === "subject" || n.kind === "character") ??
    linked.find((n) => n.kind === "image") ??
    linked[0] ??
    null
  );
}

export interface ReferencePayload {
  dataBase64: string;
  mimeType: "image/jpeg";
  title: string;
  /** 参考图标注 instruction (v1.3.9): "" when the card is unmarked. */
  annotations: string;
}
export const referencePayloadCache = new Map<string, ReferencePayload>();
export async function referencePayloadFor(
  ref: CanvasNode | null,
): Promise<ReferencePayload | undefined> {
  if (!ref?.imageUrl) return undefined;
  const marks = parseAnnotations(ref.data);
  const key = `${ref.id}:${ref.updatedAt}:${ref.data.annotations ?? ""}`;
  const cached = referencePayloadCache.get(key);
  if (cached) return cached;
  try {
    const res = await fetch(ref.imageUrl);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(url);
      const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      ctx.fillStyle = CONTENT_PAPER;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // 参考图标注： burn the numbered circles into this copy so the
      // vision description can tie each note to its spot.
      if (marks.length) drawAnnotationMarks(ctx, canvas.width, canvas.height, marks);
      const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!out) return undefined;
      const payload: ReferencePayload = {
        dataBase64: await blobToBase64(out),
        mimeType: "image/jpeg",
        title: ref.title || "",
        annotations: referenceAnnotationInstruction(ref.title || "", marks),
      };
      if (referencePayloadCache.size > 24) referencePayloadCache.clear();
      referencePayloadCache.set(key, payload);
      return payload;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
}

export async function processImageFile(file: File): Promise<ProcessedImage> {
  const original = await fileToBase64(file);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return { ...original, note: "" };
    const render = async (
      maxDim: number,
      mime: string,
      quality: number,
    ): Promise<Blob | null> => {
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(iw * scale));
      canvas.height = Math.max(1, Math.round(ih * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise((resolve) =>
        canvas.toBlob(resolve, mime, quality),
      );
    };
    // Detect transparency on a tiny sample so cut-out PNGs stay PNG.
    let hasAlpha = false;
    if (file.type === "image/png" || file.type === "image/webp") {
      const sample = document.createElement("canvas");
      sample.width = 48;
      sample.height = 48;
      const sctx = sample.getContext("2d", { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(img, 0, 0, 48, 48);
        try {
          const pixels = sctx.getImageData(0, 0, 48, 48).data;
          for (let i = 3; i < pixels.length; i += 16) {
            if ((pixels[i] ?? 255) < 250) {
              hasAlpha = true;
              break;
            }
          }
        } catch {
          hasAlpha = file.type === "image/png";
        }
      }
    }
    const thumbMime = hasAlpha ? "image/png" : "image/webp";
    const thumbBlob = await render(480, thumbMime, 0.82);
    const thumb =
      thumbBlob && thumbBlob.size < file.size
        ? {
            thumbBase64: await blobToBase64(thumbBlob),
            thumbMimeType: thumbBlob.type || thumbMime,
          }
        : {};
    if (file.type === "image/gif") {
      return { ...original, ...thumb, note: "" };
    }
    const needsResize = Math.max(iw, ih) > 1920 || file.size > 2_500_000;
    if (!needsResize) return { ...original, ...thumb, note: "" };
    const mainMime = hasAlpha ? "image/png" : "image/webp";
    const mainBlob = await render(1920, mainMime, 0.88);
    if (!mainBlob || mainBlob.size >= file.size) {
      return { ...original, ...thumb, note: "" };
    }
    const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)}MB`;
    return {
      dataBase64: await blobToBase64(mainBlob),
      mimeType: mainBlob.type || mainMime,
      ...thumb,
      note: `图片已压缩 ${mb(file.size)} → ${mb(mainBlob.size)}，`,
    };
  } catch {
    return { ...original, note: "" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Perceptual average-hash for duplicate-image detection: same picture
// uploaded twice (or lightly recompressed) hashes nearly identically.
export async function imageAverageHash(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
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
        grays.push(
          0.299 * (pixels[i] ?? 0) +
            0.587 * (pixels[i + 1] ?? 0) +
            0.114 * (pixels[i + 2] ?? 0),
        );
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
        {
          x: num(r.x),
          y: num(r.y),
          w: num(r.w),
          h: num(r.h),
          note: typeof r.note === "string" ? r.note : "",
        },
      ];
    });
  } catch {
    return [];
  }
}

export async function canvasToUpload(canvas: HTMLCanvasElement): Promise<{
  dataBase64: string;
  mimeType: string;
  thumbBase64?: string;
  thumbMimeType?: string;
}> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("图片处理失败");
  const out: {
    dataBase64: string;
    mimeType: string;
    thumbBase64?: string;
    thumbMimeType?: string;
  } = { dataBase64: await blobToBase64(blob), mimeType: "image/png" };
  const scale = Math.min(1, 480 / Math.max(canvas.width, canvas.height));
  if (scale < 1) {
    const thumb = document.createElement("canvas");
    thumb.width = Math.max(1, Math.round(canvas.width * scale));
    thumb.height = Math.max(1, Math.round(canvas.height * scale));
    const tctx = thumb.getContext("2d");
    if (tctx) {
      tctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      const thumbBlob = await new Promise<Blob | null>((resolve) =>
        thumb.toBlob(resolve, "image/png"),
      );
      if (thumbBlob) {
        out.thumbBase64 = await blobToBase64(thumbBlob);
        out.thumbMimeType = "image/png";
      }
    }
  }
  return out;
}

/**
 * Fine cutout （精细抠图） for 定稿图-style images: a subject on a
 * plain / white backdrop, exported as a transparent PNG whose edge
 * stays clean on any background. Three problems with a plain flood
 * fill are handled explicitly:
 *
 * 1. 毛边 (ragged fur edge): pixels in the uncertain band between
 *    backdrop and subject get a real alpha from colour matting —
 *    nearest solid-subject colour F and nearest backdrop colour B
 *    are propagated into the band, then C = a·F + (1-a)·B is solved
 *    for a per pixel, so semi-transparent fur strands survive.
 * 2. 白边 (white halo): sticker-style art carries a thick white
 *    outline plus a grey shadow ring that a plain flood fill
 *    cannot cross (the shadow stops it, the outline survives
 *    inside). Peel （去贴纸描边） floods in from the transparent /
 *    backdrop side through bright low-saturation pixels only, so
 *    outline + shadow ring go with the background while saturated
 *    fur stops the flood. Edge shrink （收边， default 2px) then
 *    erodes the alpha, feather （羽化） softens it back, and colour
 *    decontamination un-blends the backdrop colour out of
 *    semi-transparent pixels (F = (C - (1-a)·B) / a), so no pale
 *    ring shows on dark backgrounds. Already-transparent inputs
 *    get the same peel — that is where the leftover white ring
 *    used to survive untouched.
 * 3. 内部透底 (see-through interior): only pixels connected to the
 *    image border can become background, so enclosed whites — eye
 *    whites, highlights, cream bellies — stay fully opaque.
 *
 * Works best on plain / light backgrounds; complex scenes keep
 * whatever differs from the border colour. The export dialog adds
 * brush repair （擦除 / 补回） on top of this alpha.
 */
/** DOM wrapper: rasterise the image, then run the pure pixel
 *  engine (lib/core.ts, unit-tested) over the result. */
export function computeCutout(
  img: HTMLImageElement,
  opts: CutoutOptions,
  maxDim = 1800,
): CutoutResult {
  const scale = Math.min(
    1,
    maxDim / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      width: w,
      height: h,
      rgba: new Uint8ClampedArray(w * h * 4),
      alpha: new Float32Array(w * h).fill(1),
      bg: [255, 255, 255],
      alreadyTransparent: false,
      coverage: 1,
      suggestedTolerance: 36,
      toleranceUsed: 36,
    };
  }
  ctx.drawImage(img, 0, 0, w, h);
  return cutoutFromPixels(ctx.getImageData(0, 0, w, h).data, w, h, opts);
}

/** Async variant (code-review item 26): same rasterise step, then
 *  the pixel engine runs in a Blob worker (main-thread fallback
 *  inside cutoutFromPixelsAsync). Preview callers pass a smaller
 *  maxDim; export callers keep the full 1800. */
export async function computeCutoutAsync(
  img: HTMLImageElement,
  opts: CutoutOptions,
  maxDim = 1800,
): Promise<CutoutResult> {
  const scale = Math.min(
    1,
    maxDim / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return computeCutout(img, opts, maxDim);
  ctx.drawImage(img, 0, 0, w, h);
  return cutoutFromPixelsAsync(ctx.getImageData(0, 0, w, h).data, w, h, opts);
}

/** Write cutout pixels (with optional brush overrides, -1 = untouched)
 *  into an ImageData buffer region. */
export function writeCutoutPixels(
  out: Uint8ClampedArray,
  result: CutoutResult,
  override: Float32Array | null,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const { width: w, rgba, alpha } = result;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const o = override ? (override[idx] ?? -1) : -1;
      const a = o >= 0 ? o : (alpha[idx] ?? 0);
      out[p] = rgba[p] ?? 0;
      out[p + 1] = rgba[p + 1] ?? 0;
      out[p + 2] = rgba[p + 2] ?? 0;
      out[p + 3] = Math.round(clamp(a, 0, 1) * 255);
    }
  }
}

export function cutoutToCanvas(
  result: CutoutResult,
  override: Float32Array | null = null,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = result.width;
  canvas.height = result.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const imageData = ctx.createImageData(result.width, result.height);
  writeCutoutPixels(
    imageData.data,
    result,
    override,
    0,
    0,
    result.width,
    result.height,
  );
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Bounding box of the visible subject (for trimming transparent
 *  margins), or null when nothing is visible. */
export function cutoutBBox(
  result: CutoutResult,
  override: Float32Array | null = null,
): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, alpha } = result;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = override ? (override[idx] ?? -1) : -1;
      const a = o >= 0 ? o : (alpha[idx] ?? 0);
      if (a > 0.02) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function cropCanvas(
  canvas: HTMLCanvasElement,
  rect: { x: number; y: number; w: number; h: number },
  pad: number,
): HTMLCanvasElement {
  const x = Math.max(0, rect.x - pad);
  const y = Math.max(0, rect.y - pad);
  const w = Math.min(canvas.width - x, rect.w + pad * 2);
  const h = Math.min(canvas.height - y, rect.h + pad * 2);
  const out = document.createElement("canvas");
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  const ctx = out.getContext("2d");
  if (ctx) ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return out;
}

/** Downscale to a long-edge cap with step-halving so alpha edges
 *  stay clean (canvas premultiplies, so no colour fringe). */
export function resizeCanvasToLongEdge(
  canvas: HTMLCanvasElement,
  longEdge: number | null,
): HTMLCanvasElement {
  if (!longEdge) return canvas;
  let current = canvas;
  while (Math.max(current.width, current.height) > longEdge * 2) {
    const next = document.createElement("canvas");
    next.width = Math.max(1, Math.round(current.width / 2));
    next.height = Math.max(1, Math.round(current.height / 2));
    const ctx = next.getContext("2d");
    if (!ctx) break;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  const longest = Math.max(current.width, current.height);
  if (longest <= longEdge) return current;
  const scale = longEdge / longest;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(current.width * scale));
  out.height = Math.max(1, Math.round(current.height * scale));
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, out.width, out.height);
  }
  return out;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

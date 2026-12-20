// Image format conversion （格式转换， v1.2.7): the export
// dialog can download PNG / JPEG / WebP from the same composed
// canvas. Pure format table + one canvas encoder; JPEG has no
// alpha so it flattens onto white (the dialog says so), WebP
// keeps alpha where the browser supports encoding it and falls
// back to PNG bytes with a PNG filename when it does not.

import { CONTENT_PAPER } from "./tokens";
export const IMAGE_FORMATS = [
  { key: "png", label: "PNG", mime: "image/png", ext: "png", alpha: true, lossy: false },
  { key: "jpeg", label: "JPEG", mime: "image/jpeg", ext: "jpg", alpha: false, lossy: true },
  { key: "webp", label: "WebP", mime: "image/webp", ext: "webp", alpha: true, lossy: true },
] as const;

export type ImageFormat = (typeof IMAGE_FORMATS)[number]["key"];

export function imageFormatOf(raw: string | null | undefined): ImageFormat {
  return IMAGE_FORMATS.some((f) => f.key === raw)
    ? (raw as ImageFormat)
    : "png";
}

export function formatMeta(format: ImageFormat) {
  return IMAGE_FORMATS.find((f) => f.key === format) ?? IMAGE_FORMATS[0];
}

/** Quality slider value (10-100) -> encoder quality (0.1-1). */
export function encoderQuality(percent: number): number {
  if (!Number.isFinite(percent)) return 0.9;
  return Math.min(100, Math.max(10, Math.round(percent))) / 100;
}

/** Swap a filename's extension for the chosen format. */
export function filenameForFormat(filename: string, format: ImageFormat): string {
  const ext = formatMeta(format).ext;
  return filename.replace(/\.[a-z0-9]+$/i, "") + `.${ext}`;
}

/** Encode a canvas in the chosen format. Returns the blob plus
 *  the format actually produced (WebP encode unsupported on some
 *  older WebViews silently yields PNG — detect via blob.type and
 *  report honestly so the filename matches the bytes). */
export async function canvasToFormatBlob(
  canvas: HTMLCanvasElement,
  format: ImageFormat,
  qualityPercent: number,
): Promise<{ blob: Blob; format: ImageFormat } | null> {
  const meta = formatMeta(format);
  let source = canvas;
  if (!meta.alpha) {
    const flat = document.createElement("canvas");
    flat.width = canvas.width;
    flat.height = canvas.height;
    const ctx = flat.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = CONTENT_PAPER;
    ctx.fillRect(0, 0, flat.width, flat.height);
    ctx.drawImage(canvas, 0, 0);
    source = flat;
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    source.toBlob(
      resolve,
      meta.mime,
      meta.lossy ? encoderQuality(qualityPercent) : undefined,
    );
  });
  if (!blob) return null;
  const actual: ImageFormat =
    blob.type === "image/webp"
      ? "webp"
      : blob.type === "image/jpeg"
        ? "jpeg"
        : "png";
  return { blob, format: actual };
}

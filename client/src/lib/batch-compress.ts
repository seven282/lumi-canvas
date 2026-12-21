// Batch compress export （批量压缩， v1.3.9): every selected picture
import { hasCardImage } from "./card-layers";
import { fetchRequired } from "./export-fetch";
import { makeZipBlobAsync } from "./zip-async";
import type { ZipPartEntry } from "./zip-async";
import { loadImageElement } from "./image-hash-annotations";
import {
canvasToFormatBlob,
formatMeta,
type ImageFormat,
} from "./image-format";
import { sanitizeFileBase } from "./primitives";
import {
exportFileName,
requestSaveTarget,
saveBlob,
saveNoticeText,
} from "./save-file";

export interface CompressTarget {
  kind: string;
  title: string;
  data: Record<string, string>;
  imageUrl: string | null;
}

export interface CompressSettings {
  /** Long-edge cap in px; null keeps the original size. */
  maxEdge: number | null;
  format: ImageFormat;
  /** Encoder quality 10-100 (lossy formats only). */
  quality: number;
}

/** One-tap recipes; the dialog's manual controls start from these. */
export const COMPRESS_PRESETS: {
  key: string;
  label: string;
  hint: string;
  settings: CompressSettings;
}[] = [
  {
    key: "share",
    label: "发微信/小红书",
    hint: "长边 1600 · JPEG",
    settings: { maxEdge: 1600, format: "jpeg", quality: 82 },
  },
  {
    key: "archive",
    label: "高清存档",
    hint: "长边 2560 · WebP",
    settings: { maxEdge: 2560, format: "webp", quality: 90 },
  },
  {
    key: "tiny",
    label: "极小体积",
    hint: "长边 1024 · JPEG",
    settings: { maxEdge: 1024, format: "jpeg", quality: 70 },
  },
];

export const COMPRESS_MAX_EDGES: { label: string; value: number | null }[] = [
  { label: "原尺寸", value: null },
  { label: "2560", value: 2560 },
  { label: "1920", value: 1920 },
  { label: "1600", value: 1600 },
  { label: "1024", value: 1024 },
];

export function compressTargets<T extends CompressTarget>(nodes: T[]): T[] {
  return nodes.filter((n) => hasCardImage(n));
}

/** Size after applying the long-edge cap (never upscales). */
export function scaledSize(
  width: number,
  height: number,
  maxEdge: number | null,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width) || 1);
  const h = Math.max(1, Math.round(height) || 1);
  if (!maxEdge || Math.max(w, h) <= maxEdge) return { width: w, height: h };
  const scale = maxEdge / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** Entry names inside the ZIP: numbered, deduped, format extension. */
export function compressEntryNames(
  titles: string[],
  format: ImageFormat,
): string[] {
  const ext = formatMeta(format).ext;
  const used = new Set<string>();
  return titles.map((title, i) => {
    const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(title || "图片", "图片")}`;
    let name = `${base}.${ext}`;
    let suffix = 2;
    while (used.has(name)) {
      name = `${base}-${suffix}.${ext}`;
      suffix++;
    }
    used.add(name);
    return name;
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Whole-percent saved; negative when the export grew (honest). */
export function savedPercent(before: number, after: number): number {
  if (!Number.isFinite(before) || before <= 0) return 0;
  return Math.round((1 - after / before) * 100);
}

export const COMPRESS_MAX_IMAGES = 200;
export const COMPRESS_MAX_TOTAL_BYTES = 256 * 1024 * 1024;

export async function exportBatchCompress(
  targets: CompressTarget[],
  settings: CompressSettings,
  boardName: string,
  onProgress: (text: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const images = compressTargets(targets);
  if (images.length === 0) return "选中的卡里没有图片，先选有图卡";
  if (images.length > COMPRESS_MAX_IMAGES)
    return `一次最多压缩 ${COMPRESS_MAX_IMAGES} 张图，先减少选择再导出`;
  if (signal?.aborted) return "已取消批量压缩";
  const filename = exportFileName(boardName || "画布", "批量压缩", "zip");
  const target = await requestSaveTarget(filename);
  if (target.kind === "cancelled") {
    return saveNoticeText({ status: "cancelled", filename });
  }
  const names = compressEntryNames(
    images.map((n) => n.title),
    settings.format,
  );
  const entries: ZipPartEntry[] = [];
  let failed = 0;
  let beforeBytes = 0;
  let afterBytes = 0;
  for (let i = 0; i < images.length; i++) {
    if (signal?.aborted) return "已取消批量压缩";
    const node = images[i];
    if (!node?.imageUrl) continue;
    onProgress(`正在压缩 ${i + 1}/${images.length}：${node.title || "图片"}…`);
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    let objectUrl = "";
    try {
      const res = await fetchRequired(node.imageUrl);
      if (!res.ok) throw new Error("fetch failed");
      const original = await res.blob();
      if (beforeBytes + original.size > COMPRESS_MAX_TOTAL_BYTES)
        return `批量压缩总量超过 ${formatBytes(COMPRESS_MAX_TOTAL_BYTES)} 上限，先分批导出`;
      objectUrl = URL.createObjectURL(original);
      const img = await loadImageElement(objectUrl);
      const size = scaledSize(
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
        settings.maxEdge,
      );
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas failed");
      ctx.drawImage(img, 0, 0, size.width, size.height);
      const encoded = await canvasToFormatBlob(
        canvas,
        settings.format,
        settings.quality,
      );
      if (!encoded) throw new Error("encode failed");
      // WebP encode can silently fall back to PNG on older WebViews:
      // the entry name must match the bytes actually produced.
      const name =
        encoded.format === settings.format
          ? (names[i] ?? `压缩-${i + 1}.${formatMeta(settings.format).ext}`)
          : (names[i] ?? `压缩-${i + 1}.png`).replace(
              /\.[a-z0-9]+$/i,
              `.${formatMeta(encoded.format).ext}`,
            );
      // Blob part, not bytes: makeZipBlobAsync CRCs it in yielding
      // slices, so big batches never sit in the JS heap at once.
      if (afterBytes + encoded.blob.size > COMPRESS_MAX_TOTAL_BYTES)
        return `批量压缩总量超过 ${formatBytes(COMPRESS_MAX_TOTAL_BYTES)} 上限，先分批导出`;
      entries.push({ name, data: encoded.blob });
      beforeBytes += original.size;
      afterBytes += encoded.blob.size;
    } catch {
      failed++;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }
  if (signal?.aborted) return "已取消批量压缩";
  if (entries.length === 0) return "压缩导出失败，图片没读出来，请再试一次";
  onProgress("正在打包 ZIP…");
  const result = await saveBlob(await makeZipBlobAsync(entries), filename, target);
  const saved = savedPercent(beforeBytes, afterBytes);
  return saveNoticeText(
    result,
    `共 ${entries.length} 张，${formatBytes(beforeBytes)} → ${formatBytes(afterBytes)}（${saved >= 0 ? `省 ${saved}%` : `大 ${-saved}%`}）${failed ? `，${failed} 张失败跳过` : ""}，原图没动`,
  );
}

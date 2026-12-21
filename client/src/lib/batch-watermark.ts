// Batch watermark export （批量打水印， v1.3.1): the single-card
// watermark (lib/watermark) applied to every selected picture and
// packed as one ZIP. Originals on the canvas are never touched —
// the mark exists only in the exported files.
import { hasCardImage } from "./card-layers";
import { makeZipBlobAsync } from "./zip-async";
import type { ZipPartEntry } from "./zip-async";
import { canvasToPngBlob } from "./image-tools";
import { loadImageElement } from "./image-hash-annotations";
import { sanitizeFileBase } from "./primitives";
import {
exportFileName,
requestSaveTarget,
saveBlob,
saveNoticeText,
} from "./save-file";
import {
drawWatermark,
normalizeWatermark,
type WatermarkSettings,
} from "./watermark";

export interface WatermarkTarget {
  kind: string;
  title: string;
  data: Record<string, string>;
  imageUrl: string | null;
}

export function watermarkTargets<T extends WatermarkTarget>(
  nodes: T[],
): T[] {
  return nodes.filter((n) => hasCardImage(n));
}

/** Entry names inside the ZIP: numbered, deduped, mark named. */
export function watermarkEntryNames(titles: string[]): string[] {
  const used = new Set<string>();
  return titles.map((title, i) => {
    const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(title || "图片", "图片")}-水印`;
    let name = `${base}.png`;
    let suffix = 2;
    while (used.has(name)) {
      name = `${base}-${suffix}.png`;
      suffix++;
    }
    used.add(name);
    return name;
  });
}

export async function exportBatchWatermark(
  targets: WatermarkTarget[],
  settings: WatermarkSettings,
  boardName: string,
  onProgress: (text: string) => void,
): Promise<string> {
  const mark = normalizeWatermark(settings);
  const images = watermarkTargets(targets);
  if (!mark.text) return "先写水印文字，再批量导出";
  if (images.length === 0) return "选中的卡里没有图片，先选有图卡";
  const filename = exportFileName(boardName || "画布", "批量水印", "zip");
  const target = await requestSaveTarget(filename);
  if (target.kind === "cancelled") {
    return saveNoticeText({ status: "cancelled", filename });
  }
  const names = watermarkEntryNames(images.map((n) => n.title));
  const entries: ZipPartEntry[] = [];
  let failed = 0;
  for (let i = 0; i < images.length; i++) {
    const node = images[i];
    if (!node?.imageUrl) continue;
    onProgress(`正在打水印 ${i + 1}/${images.length}：${node.title || "图片"}…`);
    await new Promise((resolve) => window.setTimeout(resolve, 30));
    let objectUrl = "";
    try {
      const res = await fetch(node.imageUrl);
      if (!res.ok) throw new Error("fetch failed");
      objectUrl = URL.createObjectURL(await res.blob());
      const img = await loadImageElement(objectUrl);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx || canvas.width === 0) throw new Error("canvas failed");
      ctx.drawImage(img, 0, 0);
      drawWatermark(ctx, canvas.width, canvas.height, mark);
      const blob = await canvasToPngBlob(canvas);
      if (!blob) throw new Error("encode failed");
      // Blob part: async ZIP CRCs in yielding slices (see zip-async).
      entries.push({ name: names[i] ?? `水印-${i + 1}.png`, data: blob });
    } catch {
      failed++;
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }
  if (entries.length === 0) return "水印导出失败，图片没读出来，请再试一次";
  onProgress("正在打包 ZIP…");
  const result = await saveBlob(await makeZipBlobAsync(entries), filename, target);
  return saveNoticeText(
    result,
    `共 ${entries.length} 张带「${mark.text}」水印${failed ? `，${failed} 张失败跳过` : ""}，原图没动`,
  );
}

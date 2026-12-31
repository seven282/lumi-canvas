// Saving an export where the user chooses (system save dialog with download fallback) plus export filename helpers.
import type { AsyncVoidFn } from "./app-shared";
import { sanitizeFileBase } from "./primitives";
import { buildExportFileName, exportNamingOf, type ExportNamingKey } from "./export-naming";

// Save-where-you-choose: Chromium showSaveFilePicker (call during the click; slow exports request the target
// FIRST). No picker = plain download, toast says which happened. Cancelling cancels the export, never silently
// downloads.
interface SaveFileHandleLike {
  name: string;
  createWritable(): Promise<{
    write(data: Blob | Uint8Array): Promise<void>;
    close(): Promise<void>;
    abort?: AsyncVoidFn;
  }>;
}
interface SavePickerOptions {
  id?: string;
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}
type SavePickerWindow = Window & {
  showSaveFilePicker?: (
    options: SavePickerOptions,
  ) => Promise<SaveFileHandleLike>;
};

/** Export text MIME types (UTF-8), one spelling everywhere. */
export const JSON_MIME = "application/json;charset=utf-8";
export const TEXT_MIME = "text/plain;charset=utf-8";
export const MARKDOWN_MIME = "text/markdown;charset=utf-8";
export const HTML_MIME = "text/html;charset=utf-8";
export const CSV_MIME = "text/csv;charset=utf-8";
export const XML_MIME = "application/xml;charset=utf-8";

export type SaveResult = {
  status: "saved" | "downloaded" | "cancelled";
  filename: string;
};
export type SaveTarget =
  | { kind: "picker"; handle: SaveFileHandleLike }
  | { kind: "download" }
  | { kind: "cancelled" };

const SAVE_FILE_TYPES: Record<string, { description: string; mime: string }> =
  {
    zip: { description: "ZIP 压缩包", mime: "application/zip" },
    png: { description: "PNG 图片", mime: "image/png" },
    jpg: { description: "JPEG 图片", mime: "image/jpeg" },
    jpeg: { description: "JPEG 图片", mime: "image/jpeg" },
    webp: { description: "WebP 图片", mime: "image/webp" },
    gif: { description: "GIF 图片", mime: "image/gif" },
    mp4: { description: "MP4 视频", mime: "video/mp4" },
    webm: { description: "WebM 视频", mime: "video/webm" },
    md: { description: "Markdown 文档", mime: "text/markdown" },
    txt: { description: "文本文档", mime: "text/plain" },
    csv: { description: "CSV 表格", mime: "text/csv" },
    json: { description: "JSON 数据", mime: "application/json" },
    canvas: { description: "JSON Canvas", mime: "application/json" },
    html: { description: "网页文件", mime: "text/html" },
    css: { description: "CSS 样式", mime: "text/css" },
    tsx: { description: "React 组件", mime: "text/plain" },
  };

/** Ask where to save now (synchronously from the click). Resolves picker handle / download fallback / cancelled. */
export async function requestSaveTarget(filename: string): Promise<SaveTarget> {
  const picker = (window as SavePickerWindow).showSaveFilePicker;
  if (!picker) return { kind: "download" };
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const type = SAVE_FILE_TYPES[ext];
  try {
    const handle = await picker.call(window, {
      id: "canvas-export",
      suggestedName: filename,
      ...(type
        ? {
            types: [
              {
                description: type.description,
                accept: { [type.mime]: [`.${ext}`] },
              },
            ],
          }
        : {}),
    });
    return { kind: "picker", handle };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError")
      return { kind: "cancelled" };
    // No gesture/sandbox/unsupported: plain download.
    return { kind: "download" };
  }
}

export function anchorDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Write the blob to the chosen folder, or download it plainly. */
export async function saveBlob(
  blob: Blob,
  filename: string,
  target?: SaveTarget,
): Promise<SaveResult> {
  const t = target ?? (await requestSaveTarget(filename));
  if (t.kind === "cancelled") return { status: "cancelled", filename };
  if (t.kind === "picker") {
    try {
      const writable = await t.handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { status: "saved", filename: t.handle.name || filename };
    } catch {
      // Writing to the chosen file failed; still deliver the file
      // as a plain download rather than losing the export.
    }
  }
  anchorDownload(blob, filename);
  return { status: "downloaded", filename };
}

/** Review18 #588: streaming writer over a picker target — large
 *  packs write entry by entry and release each part instead of
 *  holding the whole ZIP Blob in memory. Null = download fallback
 *  (caller collects parts, then saveBlob). */
export async function openSaveWriter(target: SaveTarget): Promise<{
  write(data: Blob | Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
} | null> {
  if (target.kind !== "picker") return null;
  const writable = await target.handle.createWritable();
  return {
    write: (data) => writable.write(data),
    close: () => writable.close(),
    abort: async () => { await writable.abort?.().catch(() => {}); },
  };
}

export async function saveTextFile(
  content: string,
  filename: string,
  mime: string,
  target?: SaveTarget,
): Promise<SaveResult> {
  return saveBlob(new Blob([content], { type: mime }), filename, target);
}

/** Toast wording that always names the file and where it went. */
export function saveNoticeText(result: SaveResult, extra?: string): string {
  if (result.status === "cancelled") return "已取消保存，没有导出文件";
  const head =
    result.status === "saved"
      ? `已保存到所选文件夹：${result.filename}`
      : `已下载 ${result.filename}（浏览器默认下载文件夹）`;
  return extra ? `${head}，${extra}` : head;
}

/** The cancelled-save notice, one spelling. */
export function cancelledNotice(filename: string): string {
  return saveNoticeText({ status: "cancelled", filename });
}

/** requestSaveTarget + cancelled notice; null = user cancelled. */
export async function saveTargetOrNotice(
  filename: string,
  showNotice: (msg: string) => void,
): Promise<SaveTarget | null> {
  const target = await requestSaveTarget(filename);
  if (target.kind !== "cancelled") return target;
  showNotice(cancelledNotice(filename));
  return null;
}

export function exportStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** The user's naming rule, read at export time so a change in the timeline applies to the very next export. */
export function currentExportNaming(): ExportNamingKey {
  try {
    return exportNamingOf(window.localStorage.getItem("canvas-export-naming"));
  } catch {
    return exportNamingOf(null);
  }
}

export function exportFileName(
  boardName: string,
  label: string,
  ext: string,
  rule: ExportNamingKey = currentExportNaming(),
  stamp: string = exportStamp(),
): string {
  return buildExportFileName({
    project: sanitizeFileBase(boardName, "未命名项目"),
    label: sanitizeFileBase(label, "导出"),
    ext,
    stamp,
    rule,
  });
}

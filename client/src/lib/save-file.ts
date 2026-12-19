// Saving an export where the user chooses (system save dialog with
// download fallback) plus export filename helpers.
import { sanitizeFileBase } from "./core";
import {
  buildExportFileName,
  exportNamingOf,
  type ExportNamingKey,
} from "./export-naming";

// ---- Saving an export where the user chooses ----
// Chromium (Chrome / Edge / the Windows desktop app) offers the
// system save dialog via showSaveFilePicker: the user picks the
// folder and can rename the file, and the dialog reopens in the
// last folder used (the picker `id`). The picker must be called
// during the click (transient activation), so exports that take a
// while to prepare request the save target FIRST and write the
// finished blob into it afterwards. Where the picker doesn't exist
// (Firefox / Safari / some WebViews) or the shell refuses it, fall
// back to a plain browser download into the default download
// folder — and the toast says which happened, with the filename,
// so the file is never "downloaded to nowhere". Cancelling the
// dialog cancels the export; it never silently downloads instead.
interface SaveFileHandleLike {
  name: string;
  createWritable(): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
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
    html: { description: "网页文件", mime: "text/html" },
    css: { description: "CSS 样式", mime: "text/css" },
    tsx: { description: "React 组件", mime: "text/plain" },
  };

/**
 * Ask where to save, right now (call synchronously from the click
 * handler chain, before any slow preparation). Resolves to a picker
 * handle, a plain-download fallback, or cancelled.
 */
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
    // No user gesture (auto backup), sandboxed frame, unsupported
    // shell…: a plain download still gets the file to the device.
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

// ---- Export formats ----
// One builder per format, shared by the export menu, the asset list
// and the ZIP bundle so every surface exports identical content.
// Filenames carry the project name and date, e.g.
// 小鹿lumi-资产包-20261218.zip.
export function exportStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** The user's naming rule (v1.2.8), read at export time so a
 *  change in the timeline applies to the very next export. */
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

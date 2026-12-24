import { bytesToBase64 } from "@hatch/space-sdk/client";
import {
  IMPORT_AUDIO_MAX_BYTES, IMPORT_IMAGE_MAX_BYTES,
  IMPORT_LOTTIE_MAX_BYTES, IMPORT_VIDEO_MAX_BYTES,
} from "./import-files";
// Stored-zip reader for our own asset packs (#493): entries are
// uncompressed (zip-async), so local headers walk directly.
/** Review18 #596 guards: entry count cap, duplicate names
 *  rejected (a second 项目数据.json must not shadow the first),
 *  declared sizes checked against remaining bytes, non-stored
 *  entries refused explicitly. Entries are subarray views on
 *  the one buffer — no per-entry copy doubling residency. */
export const ZIP_IMPORT_MAX_ENTRIES = 12000;
export function parseStoredZip(buf: ArrayBuffer): Map<string, Uint8Array> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const out = new Map<string, Uint8Array>();
  let off = 0;
  while (off + 30 <= buf.byteLength && view.getUint32(off, true) === 0x04034b50) {
    if (out.size >= ZIP_IMPORT_MAX_ENTRIES)
      throw new Error(`资产包条目超过 ${ZIP_IMPORT_MAX_ENTRIES} 个上限，已拒绝导入`);
    const method = view.getUint16(off + 8, true);
    const size = view.getUint32(off + 18, true);
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    if (nameLen === 0 || nameLen > 1024)
      throw new Error("资产包条目名不合法，已拒绝导入");
    const dataStart = off + 30 + nameLen + extraLen;
    if (dataStart > buf.byteLength || size > buf.byteLength - dataStart)
      throw new Error("资产包已损坏（条目大小超出文件），已拒绝导入");
    const name = new TextDecoder().decode(bytes.subarray(off + 30, off + 30 + nameLen));
    if (method !== 0)
      throw new Error(`资产包条目「${name}」是压缩存储，本导入只支持 lumi 导出的未压缩资产包`);
    if (out.has(name))
      throw new Error(`资产包有重名条目「${name}」，已拒绝导入，避免项目数据被顶替`);
    out.set(name, bytes.subarray(dataStart, dataStart + size));
    off = dataStart + size;
  }
  if (out.size === 0)
    throw new Error("这不是 lumi 导出的资产包（没有可读条目），已拒绝导入");
  return out;
}
/** The 项目数据.json entry, capped like a plain project JSON
 *  import (20MB): a 200MB ZIP must not smuggle an unbounded
 *  JSON parse past the plain-file guard (v1.7.5 audit). */
export const ZIP_PROJECT_JSON_MAX_BYTES = 20 * 1024 * 1024;
export function zipProjectJsonText(entries: Map<string, Uint8Array>): string {
  const entry = [...entries].find(([n]) => n.endsWith("项目数据.json"));
  if (!entry) throw new Error("这个 ZIP 里没有项目数据.json，不是资产包");
  if (entry[1].byteLength > ZIP_PROJECT_JSON_MAX_BYTES)
    throw new Error("资产包里的项目数据.json 太大（上限 20MB），已拒绝导入，未新建画布");
  return new TextDecoder().decode(entry[1]);
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", gif: "image/gif",
};
const AUDIO_MIME_BY_EXT: Record<string, string> = {
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
  ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac",
  webm: "audio/webm",
};


export async function backfillZipAssets(
  entries: Map<string, Uint8Array>,
  nodes: { id: number; kind?: string; imageFile: string; videoFile: string }[],
  idMap: { from: number; to: number }[],
  uploadImage: (nodeId: number, dataBase64: string, mimeType: string) => Promise<unknown>,
  importVideo: (nodeId: number, dataBase64: string, mimeType: "video/mp4" | "video/webm") => Promise<unknown>,
  // Review17 #566: audio/Lottie entries ride in imageFile too;
  // dispatch by kind/path instead of silently skipping them.
  uploadAudio?: (nodeId: number, dataBase64: string, mimeType: string, fileName: string) => Promise<unknown>,
  uploadLottie?: (nodeId: number, dataBase64: string, fileName: string) => Promise<unknown>,
): Promise<{ done: number; failed: number }> {
  const newId = new Map(idMap.map((m) => [m.from, m.to]));
  let done = 0, failed = 0;
  for (const n of nodes) {
    const targetId = newId.get(n.id);
    if (targetId == null) continue;
    const img = n.imageFile ? entries.get(n.imageFile) : undefined;
    const ext = (n.imageFile.split(".").pop() ?? "").toLowerCase();
    if (n.imageFile && !img) failed++;
    else if (img) {
      // Per-entry cap before base64: one huge entry must not
      // blow memory only for the server to reject it after.
      const cap = n.kind === "audio" || n.imageFile.startsWith("audio/")
        ? IMPORT_AUDIO_MAX_BYTES
        : n.kind === "lottie" || n.imageFile.startsWith("lottie/")
          ? IMPORT_LOTTIE_MAX_BYTES
          : IMPORT_IMAGE_MAX_BYTES;
      if (img.byteLength > cap) { failed++; }
      else try {
        if (n.kind === "audio" || n.imageFile.startsWith("audio/")) {
          const mime = AUDIO_MIME_BY_EXT[ext];
          if (!mime || !uploadAudio) throw new Error("unsupported audio");
          await uploadAudio(targetId, bytesToBase64(img), mime, n.imageFile.split("/").pop() ?? "audio");
        } else if (n.kind === "lottie" || n.imageFile.startsWith("lottie/")) {
          if (ext !== "json" || !uploadLottie) throw new Error("unsupported lottie");
          await uploadLottie(targetId, bytesToBase64(img), n.imageFile.split("/").pop() ?? "anim.json");
        } else if (IMAGE_MIME_BY_EXT[ext]) {
          await uploadImage(targetId, bytesToBase64(img), IMAGE_MIME_BY_EXT[ext]);
        } else {
          throw new Error("unsupported asset");
        }
        done++;
      } catch { failed++; }
    }
    const vid = n.videoFile ? entries.get(n.videoFile) : undefined;
    if (n.videoFile && !vid) failed++;
    if (vid && vid.byteLength > IMPORT_VIDEO_MAX_BYTES) failed++;
    else if (vid) {
      try {
        await importVideo(targetId, bytesToBase64(vid),
          n.videoFile.endsWith(".webm") ? "video/webm" : "video/mp4");
        done++;
      } catch { failed++; }
    }
  }
  return { done, failed };
}

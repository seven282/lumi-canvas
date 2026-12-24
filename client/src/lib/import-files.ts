// Batch-import file classification and placement .
import { IMPORT_BATCH_CAP } from "./constants";

export type ImportFileKind = "image" | "audio" | "lottie";

/** dotLottie (.lottie) is a zipped package, not Lottie JSON: recognized
 *  read-only so import paths can explain instead of mis-parsing it. */
export function isDotLottieFile(name: string): boolean {
  return /\.lottie$/i.test(name.trim());
}

/** Per-kind upload caps, mirroring the server actions
 *  (uploadImage/uploadAudio/uploadLottie/importNodeVideo) so
 *  every import path rejects oversize BEFORE a card lands
 *  instead of leaving an empty card behind (v1.7.5 audit). */
export const IMPORT_IMAGE_MAX_BYTES = 12 * 1024 * 1024;
export const IMPORT_AUDIO_MAX_BYTES = 20 * 1024 * 1024;
export const IMPORT_LOTTIE_MAX_BYTES = 8 * 1024 * 1024;
export const IMPORT_VIDEO_MAX_BYTES = 24 * 1024 * 1024;

/** Formats the server magic-byte check accepts. A declared
 *  MIME outside these (SVG/HEIC/AVIF image, AMR/MIDI audio)
 *  is unsupported here too — classifying it as importable
 *  only deferred the rejection to after card creation. */
const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const AUDIO_FAMILY: Record<string, string> = {
  "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mpeg",
  "audio/wav": "audio/wav", "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wave", "audio/vnd.wave": "audio/wav",
  "audio/ogg": "audio/ogg", "audio/flac": "audio/flac",
  "audio/x-flac": "audio/flac", "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4",
  "audio/aac": "audio/aac", "audio/x-aac": "audio/aac",
  "audio/webm": "audio/webm", "audio/3gpp": "audio/mp4",
};

/** Declared audio MIME -> canonical family it must sniff as. */
export function audioFamilyOfMime(mime: string): string | null {
  return AUDIO_FAMILY[mime.trim().toLowerCase()] ?? null;
}

/** Classify a dropped / picked file for batch import. MIME first,
 *  extension fallback (Android pickers often report no MIME).
 *  An unsupported image/audio MIME is a hard no, not a cue to
 *  guess from the extension: the server would reject it anyway. */
export function classifyImportFile(name: string, mime: string): ImportFileKind | null {
  if (isDotLottieFile(name)) return null;
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/")) return IMAGE_MIMES.includes(m) ? "image" : null;
  if (m.startsWith("audio/")) return audioFamilyOfMime(m) ? "audio" : null;
  if (m === "application/json") return "lottie";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (["mp3", "wav", "m4a", "ogg", "aac", "flac", "webm"].includes(ext)) return "audio";
  if (ext === "json") return "lottie";
  return null;
}

/** Decoded byte length of a base64 payload without decoding it. */
export function base64ByteLength(dataBase64: string): number {
  const pad = dataBase64.endsWith("==") ? 2 : dataBase64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor(dataBase64.length / 4) * 3 - pad);
}

function headBytes(dataBase64: string): Uint8Array {
  try {
    const bin = atob(dataBase64.slice(0, 32));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return new Uint8Array(0);
  }
}

const asciiAt = (b: Uint8Array, off: number, s: string) =>
  b.length >= off + s.length &&
  [...s].every((c, i) => b[off + i] === c.charCodeAt(0));

/** Magic-byte image sniff (mirrors server media-sniff): the
 *  declared MIME is never trusted on its own. */
export function sniffImageHead(b: Uint8Array): string | null {
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    .every((v, i) => b[i] === v)) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (asciiAt(b, 0, "GIF87a") || asciiAt(b, 0, "GIF89a")) return "image/gif";
  if (asciiAt(b, 0, "RIFF") && asciiAt(b, 8, "WEBP")) return "image/webp";
  return null;
}

/** Magic-byte audio sniff (mirrors server media-sniff). */
export function sniffAudioHead(b: Uint8Array): string | null {
  if (asciiAt(b, 0, "ID3")) return "audio/mpeg";
  if (b.length >= 2 && b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0)
    return ((b[1] ?? 0) >> 1) & 0x03 ? "audio/mpeg" : "audio/aac";
  if (asciiAt(b, 0, "RIFF") && asciiAt(b, 8, "WAVE")) return "audio/wav";
  if (asciiAt(b, 0, "OggS")) return "audio/ogg";
  if (asciiAt(b, 0, "fLaC")) return "audio/flac";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)
    return "audio/webm";
  if (asciiAt(b, 4, "ftyp")) {
    const brand = String.fromCharCode(b[8] ?? 0, b[9] ?? 0, b[10] ?? 0, b[11] ?? 0);
    if (/^(M4A |M4B |M4P |isom|iso2|mp41|mp42|avc1|dash|3gp)/.test(brand))
      return "audio/mp4";
  }
  return null;
}

/** Pre-card image guard shared by picker / batch / AI-assistant
 *  upload: returns the user notice, or null when the payload
 *  will pass the server's type/size/magic checks. Copy reuses
 *  the server strings so zh/en stays consistent. */
export function imageUploadProblem(dataBase64: string, mimeType: string): string | null {
  if (!IMAGE_MIMES.includes(mimeType)) return "只支持 PNG、JPEG、WebP 或 GIF 图片。";
  if (base64ByteLength(dataBase64) > IMPORT_IMAGE_MAX_BYTES)
    return "图片太大了，请选 12MB 以内的图片。";
  if (sniffImageHead(headBytes(dataBase64)) !== mimeType)
    return "图片数据损坏，或格式和扩展名对不上。";
  return null;
}

/** Pre-card audio guard: head bytes must sniff as the declared
 *  family, else the server rejects after the card lands. */
export function audioUploadProblem(head: Uint8Array, mimeType: string): string | null {
  const family = audioFamilyOfMime(mimeType);
  if (!family) return "只支持音频文件（MP3、WAV、M4A、OGG 等）。";
  if (sniffAudioHead(head) !== family)
    return "这个文件不是有效的音频，或格式和扩展名对不上。";
  return null;
}

/** One batch import is capped so a whole photo library dropped by accident cannot flood the board / upload queue.
 */

export interface ImportPlan<T> {
  accepted: { file: T; kind: ImportFileKind }[];
  dotLottie: number;
  skipped: number;
  overflow: number;
}

export function planImportBatch<T extends { name: string; type: string }>(
  files: T[],
  cap: number = IMPORT_BATCH_CAP,
): ImportPlan<T> {
  const accepted: { file: T; kind: ImportFileKind }[] = [];
  let dotLottie = 0;
  let skipped = 0;
  let overflow = 0;
  for (const file of files) {
    if (isDotLottieFile(file.name)) { dotLottie += 1; continue; }
    const kind = classifyImportFile(file.name, file.type);
    if (!kind) { skipped += 1; continue; }
    if (accepted.length >= cap) { overflow += 1; continue; }
    accepted.push({ file, kind });
  }
  return { accepted, dotLottie, skipped, overflow };
}

/** Grid spot for the i-th card of a batch import, centred on the
 *  drop point / viewport centre so the whole batch lands in view. */
export function importGridSpot(
  index: number,
  total: number,
  origin: { x: number; y: number },
  cellW: number,
  cellH: number,
  gap = 28,
): { x: number; y: number } {
  const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, total))));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: origin.x + (col - (cols - 1) / 2) * (cellW + gap),
    y: origin.y + (row - (rows - 1) / 2) * (cellH + gap),
  };
}

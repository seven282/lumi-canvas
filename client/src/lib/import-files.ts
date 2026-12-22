// Batch-import file classification and placement .
import { IMPORT_BATCH_CAP } from "./constants";

export type ImportFileKind = "image" | "audio" | "lottie";

/** dotLottie (.lottie) is a zipped package, not Lottie JSON: recognized
 *  read-only so import paths can explain instead of mis-parsing it. */
export function isDotLottieFile(name: string): boolean {
  return /\.lottie$/i.test(name.trim());
}

/** Classify a dropped / picked file for batch import. MIME first,
 *  extension fallback (Android pickers often report no MIME). */
export function classifyImportFile(name: string, mime: string): ImportFileKind | null {
  if (isDotLottieFile(name)) return null;
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("audio/")) return "audio";
  if (m === "application/json") return "lottie";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (["mp3", "wav", "m4a", "ogg", "aac", "flac", "webm"].includes(ext)) return "audio";
  if (ext === "json") return "lottie";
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

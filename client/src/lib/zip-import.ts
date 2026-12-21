// Stored-zip reader for our own asset packs (#493): entries are
// uncompressed (zip-async), so local headers walk directly.
export function parseStoredZip(buf: ArrayBuffer): Map<string, Uint8Array> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const out = new Map<string, Uint8Array>();
  let off = 0;
  while (off + 30 <= buf.byteLength && view.getUint32(off, true) === 0x04034b50) {
    const method = view.getUint16(off + 8, true);
    const size = view.getUint32(off + 18, true);
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    const name = new TextDecoder().decode(bytes.slice(off + 30, off + 30 + nameLen));
    const dataStart = off + 30 + nameLen + extraLen;
    if (method === 0) out.set(name, bytes.slice(dataStart, dataStart + size));
    off = dataStart + size;
  }
  return out;
}
const bytesToBase64 = (bytes: Uint8Array): string => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
};
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", gif: "image/gif",
};


export async function backfillZipAssets(
  entries: Map<string, Uint8Array>,
  nodes: { id: number; imageFile: string; videoFile: string }[],
  idMap: { from: number; to: number }[],
  uploadImage: (nodeId: number, dataBase64: string, mimeType: string) => Promise<unknown>,
  importVideo: (nodeId: number, dataBase64: string, mimeType: "video/mp4" | "video/webm") => Promise<unknown>,
): Promise<{ done: number; failed: number }> {
  const newId = new Map(idMap.map((m) => [m.from, m.to]));
  let done = 0, failed = 0;
  for (const n of nodes) {
    const targetId = newId.get(n.id);
    if (targetId == null) continue;
    const img = n.imageFile ? entries.get(n.imageFile) : undefined;
    const ext = (n.imageFile.split(".").pop() ?? "").toLowerCase();
    if (img && IMAGE_MIME_BY_EXT[ext]) {
      try { await uploadImage(targetId, bytesToBase64(img), IMAGE_MIME_BY_EXT[ext]); done++; }
      catch { failed++; }
    }
    const vid = n.videoFile ? entries.get(n.videoFile) : undefined;
    if (vid) {
      try {
        await importVideo(targetId, bytesToBase64(vid),
          n.videoFile.endsWith(".webm") ? "video/webm" : "video/mp4");
        done++;
      } catch { failed++; }
    }
  }
  return { done, failed };
}

import { crc32Update, zipCentralHeader, zipEndRecord, zipLocalHeader } from "./zip";
import { blobArrayBuffer } from "./compat";
import { openSaveWriter, saveBlob, type SaveResult, type SaveTarget } from "./save-file";
export interface ZipPartEntry {
  name: string;
  data: Uint8Array | Blob;
}
const yieldUi = () =>
  new Promise<void>((resolve) => { setTimeout(resolve, 0); });
/** Table CRC over a Blob/bytes in 1MB slices, yielding between. */
export async function crc32Chunked(
  data: Uint8Array | Blob,
): Promise<number> {
  const SLICE = 1024 * 1024;
  let crc = 0xffffffff;
  const total = data instanceof Blob ? data.size : data.length;
  for (let off = 0; off < total; off += SLICE) {
    const slice =
      data instanceof Blob
        ? new Uint8Array(await blobArrayBuffer(data.slice(off, Math.min(total, off + SLICE))),)
        : data.subarray(off, Math.min(total, off + SLICE));
    crc = crc32Update(crc, slice);
    if (off + SLICE < total) await yieldUi();
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/** Review18 #588: write entries one by one to `write`, dropping
 *  each entry's data reference after it lands so a 150MB pack
 *  never holds source parts + finished ZIP at the same time. */
export async function writeZipStream(
  entries: ZipPartEntry[],
  write: (data: Blob | Uint8Array) => Promise<void>,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const enc = new TextEncoder();
  const central: Uint8Array[] = [];
  let offset = 0;
  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx]!;
    const nameBytes = enc.encode(entry.name);
    const size =
      entry.data instanceof Blob ? entry.data.size : entry.data.length;
    const crc = await crc32Chunked(entry.data);
    const [header, dosTime, dosDate] = zipLocalHeader(nameBytes.length, crc, size);
    await write(header);
    await write(nameBytes);
    await write(entry.data);
    central.push(zipCentralHeader(nameBytes.length, crc, size, offset, dosTime, dosDate), nameBytes);
    offset += 30 + nameBytes.length + size;
    // Release the part: caller arrays must not pin every Blob.
    entries[idx] = { name: entry.name, data: new Uint8Array(0) };
    onProgress?.(idx + 1, entries.length);
    await yieldUi();
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  for (const part of central) await write(part);
  await write(zipEndRecord(entries.length, centralSize, offset));
}
export async function makeZipBlobAsync(
  entries: ZipPartEntry[],
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const chunks: BlobPart[] = [];
  await writeZipStream(entries, async (data) => {
    chunks.push(data as BlobPart);
  }, onProgress);
  return new Blob(chunks, { type: "application/zip" });
}
/** Save a ZIP streaming to the picker when available (#588);
 *  download fallback collects parts (notice can warn on size). */
export async function saveZipEntries(
  entries: ZipPartEntry[],
  filename: string,
  target: SaveTarget,
  onProgress?: (done: number, total: number) => void,
): Promise<SaveResult & { streamed: boolean; bytes: number }> {
  const bytes = entries.reduce(
    (sum, e) => sum + (e.data instanceof Blob ? e.data.size : e.data.length), 0);
  const writer = await openSaveWriter(target).catch(() => null);
  if (writer) {
    try {
      await writeZipStream(entries, writer.write, onProgress);
      await writer.close();
      return {
        status: "saved",
        filename: target.kind === "picker" ? target.handle.name || filename : filename,
        streamed: true, bytes,
      };
    } catch (e) {
      await writer.abort();
      throw e;
    }
  }
  const result = await saveBlob(
    await makeZipBlobAsync(entries, onProgress), filename, target);
  return { ...result, streamed: false, bytes };
}

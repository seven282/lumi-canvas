// Async ZIP parts (perf item 19): Blob entries stay Blob parts in
// the final ZIP Blob (image bytes never accumulate as JS-heap
// Uint8Arrays) and each CRC is computed in 1MB yielding slices so
// packing a big asset bundle never freezes the WebView. Same
// store-only format as lib/zip.ts makeZipBlob.
import { crc32Update } from "./zip";

export interface ZipPartEntry {
  name: string;
  data: Uint8Array | Blob;
}

const yieldUi = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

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
        ? new Uint8Array(
            await data.slice(off, Math.min(total, off + SLICE)).arrayBuffer(),
          )
        : data.subarray(off, Math.min(total, off + SLICE));
    crc = crc32Update(crc, slice);
    if (off + SLICE < total) await yieldUi();
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function makeZipBlobAsync(
  entries: ZipPartEntry[],
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime =
    (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate =
    ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
    ((now.getMonth() + 1) << 5) |
    now.getDate();
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx]!;
    const nameBytes = enc.encode(entry.name);
    const size =
      entry.data instanceof Blob ? entry.data.size : entry.data.length;
    const crc = await crc32Chunked(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(
      new Uint8Array(local.buffer),
      nameBytes,
      entry.data instanceof Blob ? entry.data : (entry.data as BlobPart),
    );
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, dosTime, true);
    dir.setUint16(14, dosDate, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, size, true);
    dir.setUint32(24, size, true);
    dir.setUint16(28, nameBytes.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), nameBytes);
    offset += 30 + nameBytes.length + size;
    onProgress?.(idx + 1, entries.length);
    await yieldUi();
  }
  const centralSize = central.reduce(
    (sum, part) => sum + (part as Uint8Array).length,
    0,
  );
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: "application/zip",
  });
}

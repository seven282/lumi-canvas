// unchanged; core.ts re-exports it.
// Keeps the export dependency-free and works in older WebViews.
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
/** Incremental table CRC step (zip-async feeds it slices). */
export function crc32Update(crc: number, data: Uint8Array): number {
  let c = crc;
  for (let i = 0; i < data.length; i++) {
    c = (CRC_TABLE[(c ^ (data[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return c;
}
export function crc32(data: Uint8Array): number {
  return (crc32Update(0xffffffff, data) ^ 0xffffffff) >>> 0;
}
/** DOS date/time pair + local file header (shared with zip-async). */
export function zipLocalHeader(nameLen: number, crc: number, size: number): [Uint8Array, number, number] {
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true);
  local.setUint16(6, 0x0800, true); local.setUint16(8, 0, true);
  local.setUint16(10, dosTime, true); local.setUint16(12, dosDate, true);
  local.setUint32(14, crc, true); local.setUint32(18, size, true);
  local.setUint32(22, size, true); local.setUint16(26, nameLen, true);
  return [new Uint8Array(local.buffer), dosTime, dosDate];
}
/** Central directory header + end record (shared with zip-async). */
export function zipCentralHeader(nameLen: number, crc: number, size: number, offset: number, dosTime: number, dosDate: number): Uint8Array {
  const dir = new DataView(new ArrayBuffer(46));
  dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true);
  dir.setUint16(6, 20, true); dir.setUint16(8, 0x0800, true);
  dir.setUint16(12, dosTime, true); dir.setUint16(14, dosDate, true);
  dir.setUint32(16, crc, true); dir.setUint32(20, size, true);
  dir.setUint32(24, size, true); dir.setUint16(28, nameLen, true);
  dir.setUint32(42, offset, true);
  return new Uint8Array(dir.buffer);
}
export function zipEndRecord(count: number, centralSize: number, offset: number): Uint8Array {
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true);
  end.setUint16(10, count, true); end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Uint8Array(end.buffer);
}
export function makeZipBlob(entries: ZipEntry[]): Blob {
  const enc = new TextEncoder();
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const [header, dosTime, dosDate] = zipLocalHeader(nameBytes.length, crc, entry.data.length);
    chunks.push(header, nameBytes, entry.data);
    central.push(zipCentralHeader(nameBytes.length, crc, entry.data.length, offset, dosTime, dosDate), nameBytes);
    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + (part as Uint8Array).length, 0,);
  return new Blob([...chunks, ...central, zipEndRecord(entries.length, centralSize, offset)], { type: "application/zip", });
}

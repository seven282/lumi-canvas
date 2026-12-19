// GIF89a / animated WebP encoders (v1.4.0 split from animation.ts):
// pure byte encoders, re-exported by animation.ts so importers
// keep one entry. No DOM, no React.

// ---- GIF89a encoder -------------------------------------------------
// Median-cut palette (255 colours + 1 transparent index), full-frame
// disposal-to-background so transparent stickers composite cleanly,
// NETSCAPE2.0 loop extension. Written from the GIF89a spec; no
// dependency, runs on the phone.

export interface GifFrameInput {
  rgba: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
  delayMs: number;
}

type Rgb = [number, number, number];

function medianCutPalette(samples: Rgb[], maxColours: number): Rgb[] {
  if (samples.length === 0) return [[0, 0, 0]];
  interface Box { px: Rgb[] }
  const boxes: Box[] = [{ px: samples }];
  while (boxes.length < maxColours) {
    // Split the box with the widest channel range.
    let best = -1;
    let bestRange = 0;
    let bestChannel = 0;
    for (let i = 0; i < boxes.length; i++) {
      const px = boxes[i]!.px;
      if (px.length < 2) continue;
      const lo: Rgb = [255, 255, 255];
      const hi: Rgb = [0, 0, 0];
      for (const p of px) {
        for (let c = 0; c < 3; c++) {
          if (p[c]! < lo[c]!) lo[c] = p[c]!;
          if (p[c]! > hi[c]!) hi[c] = p[c]!;
        }
      }
      for (let c = 0; c < 3; c++) {
        const range = hi[c]! - lo[c]!;
        if (range > bestRange) {
          bestRange = range;
          best = i;
          bestChannel = c;
        }
      }
    }
    if (best < 0 || bestRange === 0) break;
    const box = boxes.splice(best, 1)[0]!;
    box.px.sort((x, y) => x[bestChannel]! - y[bestChannel]!);
    const mid = Math.floor(box.px.length / 2);
    boxes.push({ px: box.px.slice(0, mid) }, { px: box.px.slice(mid) });
  }
  return boxes.map((box) => {
    const sum: Rgb = [0, 0, 0];
    for (const p of box.px) {
      sum[0] += p[0];
      sum[1] += p[1];
      sum[2] += p[2];
    }
    const n = Math.max(1, box.px.length);
    return [Math.round(sum[0] / n), Math.round(sum[1] / n), Math.round(sum[2] / n)] as Rgb;
  });
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  const out: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = eoi + 1;
  let dict = new Map<number, number>();
  const emit = (code: number) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };
  emit(clear);
  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]!;
    const key = prefix * 256 + k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
      continue;
    }
    emit(prefix);
    if (nextCode < 4096) {
      dict.set(key, nextCode);
      nextCode++;
      if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      emit(clear);
      dict = new Map();
      nextCode = eoi + 1;
      codeSize = minCodeSize + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bitCount > 0) out.push(bitBuffer & 0xff);
  return new Uint8Array(out);
}

export function encodeGif(frames: GifFrameInput[], opts: { loop: boolean }): Uint8Array {
  if (frames.length === 0) throw new Error("没有可编码的帧");
  const width = frames[0]!.width;
  const height = frames[0]!.height;

  // Sample opaque pixels across all frames for one shared palette,
  // so colours do not flicker between frames.
  const totalPx = frames.reduce((n, f) => n + f.width * f.height, 0);
  const step = Math.max(1, Math.floor(totalPx / 65536));
  const samples: Rgb[] = [];
  let seen = 0;
  for (const f of frames) {
    const d = f.rgba;
    for (let i = 0; i + 3 < d.length; i += 4) {
      if (d[i + 3]! < 128) continue;
      if (seen++ % step !== 0) continue;
      samples.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    }
  }
  const palette = medianCutPalette(samples, 255);
  // 15-bit lookup table: nearest palette entry for every 5/5/5 cell.
  const lut = new Uint8Array(32768);
  for (let cell = 0; cell < 32768; cell++) {
    const r = ((cell >> 10) & 31) * 8 + 4;
    const g = ((cell >> 5) & 31) * 8 + 4;
    const b = (cell & 31) * 8 + 4;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i]!;
      const dr = r - p[0];
      const dg = g - p[1];
      const db = b - p[2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    lut[cell] = bestIdx + 1; // index 0 is transparent
  }

  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const push16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };
  pushStr("GIF89a");
  push16(width);
  push16(height);
  bytes.push(0xf7, 0, 0); // 256-entry global table, bg = transparent idx
  bytes.push(0, 0, 0); // index 0: transparent placeholder
  for (let i = 0; i < 255; i++) {
    const p = palette[Math.min(i, palette.length - 1)]!;
    bytes.push(p[0], p[1], p[2]);
  }
  if (opts.loop) {
    bytes.push(0x21, 0xff, 11);
    pushStr("NETSCAPE2.0");
    bytes.push(3, 1, 0, 0, 0); // loop forever
  }
  for (const f of frames) {
    const delayCs = Math.max(2, Math.round(f.delayMs / 10));
    // Graphic control: disposal=2 (restore to background), transparent.
    bytes.push(0x21, 0xf9, 4, 0b00001001);
    push16(delayCs);
    bytes.push(0, 0);
    bytes.push(0x2c);
    push16(0);
    push16(0);
    push16(f.width);
    push16(f.height);
    bytes.push(0); // no local table, not interlaced
    const indices = new Uint8Array(f.width * f.height);
    const d = f.rgba;
    for (let px = 0, i = 0; px < indices.length; px++, i += 4) {
      indices[px] =
        d[i + 3]! < 128
          ? 0
          : lut[(((d[i]! >> 3) << 10) | ((d[i + 1]! >> 3) << 5) | (d[i + 2]! >> 3))]!;
    }
    bytes.push(8); // LZW minimum code size
    const compressed = lzwEncode(indices, 8);
    for (let off = 0; off < compressed.length; off += 255) {
      const chunk = compressed.subarray(off, off + 255);
      bytes.push(chunk.length);
      for (const b of chunk) bytes.push(b);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

// ---- Animated WebP muxer --------------------------------------------
// Browsers encode still WebP but not animated WebP. The container is
// simple enough to mux by hand: take each still frame's bitstream
// chunk (VP8L, or ALPH+VP8) and wrap it in ANMF chunks under a
// VP8X+ANIM header (WebP Container Specification).

function readU32le(b: Uint8Array, off: number): number {
  return (b[off]! | (b[off + 1]! << 8) | (b[off + 2]! << 16) | (b[off + 3]! << 24)) >>> 0;
}

function fourCc(b: Uint8Array, off: number): string {
  return String.fromCharCode(b[off]!, b[off + 1]!, b[off + 2]!, b[off + 3]!);
}

/** Extract the frame payload (chunk headers included) from a still
 *  WebP file: ALPH (if present) followed by VP8 / VP8L. Returns
 *  null when the bytes are not a WebP with a usable bitstream. */
export function extractWebpFramePayload(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 20 || fourCc(bytes, 0) !== "RIFF" || fourCc(bytes, 8) !== "WEBP") {
    return null;
  }
  const parts: Uint8Array[] = [];
  let off = 12;
  while (off + 8 <= bytes.length) {
    const tag = fourCc(bytes, off);
    const size = readU32le(bytes, off + 4);
    const chunkLen = 8 + size + (size % 2);
    if (off + chunkLen > bytes.length + 1) return null;
    if (tag === "ALPH" || tag === "VP8 " || tag === "VP8L") {
      parts.push(bytes.subarray(off, Math.min(bytes.length, off + chunkLen)));
    }
    off += chunkLen;
  }
  const hasBitstream = parts.some((p) => fourCc(p, 0) !== "ALPH");
  if (!hasBitstream) return null;
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export interface WebpFrameInput {
  payload: Uint8Array;
  durationMs: number;
}

export function muxAnimatedWebp(
  frames: WebpFrameInput[],
  opts: { width: number; height: number; loop: boolean; hasAlpha: boolean },
): Uint8Array {
  if (frames.length === 0) throw new Error("没有可编码的帧");
  const chunks: Uint8Array[] = [];
  const chunk = (tag: string, data: Uint8Array) => {
    const out = new Uint8Array(8 + data.length + (data.length % 2));
    for (let i = 0; i < 4; i++) out[i] = tag.charCodeAt(i);
    out[4] = data.length & 0xff;
    out[5] = (data.length >> 8) & 0xff;
    out[6] = (data.length >> 16) & 0xff;
    out[7] = (data.length >> 24) & 0xff;
    out.set(data, 8);
    return out;
  };
  const u24 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff];

  // VP8X: animation flag (+alpha), canvas size minus one.
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x02 | (opts.hasAlpha ? 0x10 : 0);
  vp8x.set(u24(opts.width - 1), 4);
  vp8x.set(u24(opts.height - 1), 7);
  chunks.push(chunk("VP8X", vp8x));

  // ANIM: transparent background (BGRA), loop count 0 = forever.
  const anim = new Uint8Array(6);
  const loopCount = opts.loop ? 0 : 1;
  anim[4] = loopCount & 0xff;
  anim[5] = (loopCount >> 8) & 0xff;
  chunks.push(chunk("ANIM", anim));

  for (const f of frames) {
    const header = new Uint8Array(16);
    header.set(u24(0), 0); // x / 2
    header.set(u24(0), 3); // y / 2
    header.set(u24(opts.width - 1), 6);
    header.set(u24(opts.height - 1), 9);
    header.set(u24(Math.max(1, Math.round(f.durationMs))), 12);
    header[15] = 0b10; // disposal = background, blending = alpha
    const data = new Uint8Array(header.length + f.payload.length);
    data.set(header, 0);
    data.set(f.payload, header.length);
    chunks.push(chunk("ANMF", data));
  }

  const bodyLen = 4 + chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(8 + bodyLen);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  out[4] = bodyLen & 0xff;
  out[5] = (bodyLen >> 8) & 0xff;
  out[6] = (bodyLen >> 16) & 0xff;
  out[7] = (bodyLen >> 24) & 0xff;
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  let pos = 12;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

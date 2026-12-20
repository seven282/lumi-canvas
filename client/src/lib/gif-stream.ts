// Streaming GIF encoder (perf item 20), split from anim-encode:
// palette from sample frames only, then frame-by-frame indexing +
// LZW so exports never retain every RGBA frame. Re-exported by
// animation.ts alongside anim-encode.
import {
  lzwEncode,
  medianCutPalette,
  type GifFrameInput,
  type Rgb,
} from "./anim-encode";

export interface GifStreamEncoder {
  addFrame: (rgba: Uint8ClampedArray | Uint8Array, delayMs: number) => void;
  finish: () => Uint8Array;
}

/** Streaming GIF encoder: the shared palette is built from the
 *  supplied sample frames only (callers pass 1-2 frames), then each
 *  frame is indexed + LZW-encoded and released — a 160-frame export
 *  no longer retains every full-size RGBA frame before encoding.
 *  Self-contained apart from medianCutPalette/lzwEncode above so it
 *  can also run inside an inline Blob worker (lib/gif-worker.ts). */
export function createGifEncoder(opts: {
  width: number;
  height: number;
  loop: boolean;
  sampleFrames: (Uint8ClampedArray | Uint8Array)[];
}): GifStreamEncoder {
  const { width, height } = opts;
  const totalPx = opts.sampleFrames.reduce(
    (n, f) => n + Math.floor(f.length / 4),
    0,
  );
  const step = Math.max(1, Math.floor(totalPx / 65536));
  const samples: Rgb[] = [];
  let seen = 0;
  for (const d of opts.sampleFrames) {
    for (let i = 0; i + 3 < d.length; i += 4) {
      if (d[i + 3]! < 128) continue;
      if (seen++ % step !== 0) continue;
      samples.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    }
  }
  const palette = medianCutPalette(samples, 255);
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
  const chunks: Uint8Array[] = [];
  const head: number[] = [];
  const pushStr = (arr: number[], str: string) => {
    for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i));
  };
  const push16 = (arr: number[], v: number) => {
    arr.push(v & 0xff, (v >> 8) & 0xff);
  };
  pushStr(head, "GIF89a");
  push16(head, width);
  push16(head, height);
  head.push(0xf7, 0, 0); // 256-entry global table, bg = transparent idx
  head.push(0, 0, 0); // index 0: transparent placeholder
  for (let i = 0; i < 255; i++) {
    const p = palette[Math.min(i, palette.length - 1)]!;
    head.push(p[0], p[1], p[2]);
  }
  if (opts.loop) {
    head.push(0x21, 0xff, 11);
    pushStr(head, "NETSCAPE2.0");
    head.push(3, 1, 0, 0, 0); // loop forever
  }
  chunks.push(new Uint8Array(head));
  return {
    addFrame(rgba, delayMs) {
      const bytes: number[] = [];
      const delayCs = Math.max(2, Math.round(delayMs / 10));
      bytes.push(0x21, 0xf9, 4, 0b00001001);
      push16(bytes, delayCs);
      bytes.push(0, 0);
      bytes.push(0x2c);
      push16(bytes, 0);
      push16(bytes, 0);
      push16(bytes, width);
      push16(bytes, height);
      bytes.push(0); // no local table, not interlaced
      const indices = new Uint8Array(width * height);
      for (let px = 0, i = 0; px < indices.length; px++, i += 4) {
        indices[px] =
          rgba[i + 3]! < 128
            ? 0
            : lut[(((rgba[i]! >> 3) << 10) | ((rgba[i + 1]! >> 3) << 5) | (rgba[i + 2]! >> 3))]!;
      }
      bytes.push(8); // LZW minimum code size
      const compressed = lzwEncode(indices, 8);
      for (let off = 0; off < compressed.length; off += 255) {
        const chunk = compressed.subarray(off, off + 255);
        bytes.push(chunk.length);
        for (const b of chunk) bytes.push(b);
      }
      bytes.push(0);
      chunks.push(new Uint8Array(bytes));
    },
    finish() {
      chunks.push(new Uint8Array([0x3b]));
      const total = chunks.reduce((n, c) => n + c.length, 0);
      const out = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        out.set(c, pos);
        pos += c.length;
      }
      return out;
    },
  };
}

export function encodeGif(frames: GifFrameInput[], opts: { loop: boolean }): Uint8Array {
  if (frames.length === 0) throw new Error("没有可编码的帧");
  const enc = createGifEncoder({
    width: frames[0]!.width,
    height: frames[0]!.height,
    loop: opts.loop,
    sampleFrames: frames.map((f) => f.rgba),
  });
  for (const f of frames) enc.addFrame(f.rgba, f.delayMs);
  return enc.finish();
}


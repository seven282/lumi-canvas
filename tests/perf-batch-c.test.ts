// Perf batch C (review items 11/12/13/16/17/19/20): behaviour
// tests for the pure pieces — async ZIP parts, chunked CRC,
// streaming GIF encoder, worker fallback, shared slot counting.
import { describe, expect, test } from "bun:test";
import { crc32, makeZipBlob } from "../client/src/lib/zip";
import { crc32Chunked, makeZipBlobAsync } from "../client/src/lib/zip-async";
import { createGifEncoder } from "../client/src/lib/gif-stream";
import { createGifWorkerEncoder } from "../client/src/lib/gif-worker";
import { slotFilledCount } from "../client/src/lib/node-utils";
import { patchBoardData } from "../client/src/lib/board-patch";
import type { BoardData } from "../client/src/lib/types";
import type { CanvasNode } from "../client/src/lib/types";

function solidFrame(
  w: number,
  h: number,
  rgba: [number, number, number, number],
  delayMs = 100,
) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { rgba: data, width: w, height: h, delayMs };
}

describe("zip async parts (item 19)", () => {
  test("chunked CRC matches table CRC for bytes and Blob", async () => {
    const data = new Uint8Array(2_500_000);
    for (let i = 0; i < data.length; i++) data[i] = (i * 31) % 251;
    expect(await crc32Chunked(data)).toBe(crc32(data));
    expect(await crc32Chunked(new Blob([data]))).toBe(crc32(data));
    expect(await crc32Chunked(new Uint8Array(0))).toBe(crc32(new Uint8Array(0)));
  });

  test("async ZIP with Blob parts has same structure as sync ZIP", async () => {
    const text = new TextEncoder().encode("hello");
    const img = new Uint8Array([1, 2, 3, 4, 5]);
    const sync = new Uint8Array(
      await makeZipBlob([
        { name: "a.txt", data: text },
        { name: "images/b.png", data: img },
      ]).arrayBuffer(),
    );
    const asyncZip = new Uint8Array(
      await (
        await makeZipBlobAsync([
          { name: "a.txt", data: text },
          { name: "images/b.png", data: new Blob([img]) },
        ])
      ).arrayBuffer(),
    );
    // Same length and signatures; timestamps may differ by a tick.
    expect(asyncZip.length).toBe(sync.length);
    expect([...asyncZip.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const tail = asyncZip.subarray(asyncZip.length - 22);
    expect([...tail.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x05, 0x06]);
    expect(tail[8]! | (tail[9]! << 8)).toBe(2); // entry count
  });
});

describe("streaming GIF encoder (item 20)", () => {
  test("frame-by-frame encode is deterministic with full samples", () => {
    const frames = [
      solidFrame(8, 8, [200, 40, 40, 255]),
      solidFrame(8, 8, [40, 200, 40, 255]),
      solidFrame(8, 8, [40, 40, 200, 255]),
    ];
    const whole = createGifEncoder({
      width: 8, height: 8, loop: true,
      sampleFrames: frames.map((f) => f.rgba),
    });
    for (const f of frames) whole.addFrame(f.rgba, f.delayMs);
    const expected = whole.finish();
    const enc = createGifEncoder({
      width: 8,
      height: 8,
      loop: true,
      sampleFrames: frames.map((f) => f.rgba),
    });
    for (const f of frames) enc.addFrame(f.rgba, f.delayMs);
    expect([...enc.finish()]).toEqual([...expected]);
  });

  test("two-sample palette still produces a valid GIF", () => {
    const frames = [
      solidFrame(8, 8, [200, 40, 40, 255]),
      solidFrame(8, 8, [40, 40, 200, 255]),
    ];
    const enc = createGifEncoder({
      width: 8,
      height: 8,
      loop: false,
      sampleFrames: [frames[0]!.rgba],
    });
    for (const f of frames) enc.addFrame(f.rgba, f.delayMs);
    const gif = enc.finish();
    expect(new TextDecoder().decode(gif.subarray(0, 6))).toBe("GIF89a");
    expect(gif[gif.length - 1]).toBe(0x3b);
  });

  test("worker encoder either works or cleanly falls back to null", async () => {
    const frame = solidFrame(8, 8, [120, 90, 200, 255]);
    const enc = await createGifWorkerEncoder({
      width: 8,
      height: 8,
      loop: true,
      sampleFrames: [frame.rgba],
    });
    if (enc === null) {
      // Blocked/unavailable worker: caller uses main-thread path.
      expect(enc).toBeNull();
      return;
    }
    await enc.addFrame(frame.rgba, 100);
    const gif = await enc.finish();
    expect(new TextDecoder().decode(gif.subarray(0, 6))).toBe("GIF89a");
  });
});

describe("slotFilledCount shared set (item 11)", () => {
  test("shared id set gives the same count", () => {
    const mk = (id: number, data: Record<string, string>): CanvasNode =>
      ({ id, data }) as CanvasNode;
    const nodes = [mk(1, { slotFront: "2", slotSide: "99" }), mk(2, {})];
    const shared = new Set(nodes.map((n) => n.id));
    expect(slotFilledCount(nodes[0]!, nodes, shared)).toBe(
      slotFilledCount(nodes[0]!, nodes),
    );
  });
});

describe("patchBoardData (item 13)", () => {
  test("patched node is new, untouched nodes keep identity", () => {
    const a = { id: 1, title: "a" } as CanvasNode;
    const b = { id: 2, title: "b" } as CanvasNode;
    const old = { nodes: [a, b], edges: [] } as unknown as BoardData;
    const next = patchBoardData(old, new Map([[1, { title: "a2" }]]));
    expect(next?.nodes[0]?.title).toBe("a2");
    expect(next?.nodes[0]).not.toBe(a);
    expect(next?.nodes[1]).toBe(b);
    expect(patchBoardData(undefined, new Map([[1, {}]]))).toBeNull();
    expect(patchBoardData(old, new Map())).toBeNull();
  });
});

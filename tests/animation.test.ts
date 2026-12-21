// Unit tests for picture animation (client/src/lib/animation.ts).
// Run: bun test tests
import { describe, expect, test } from "bun:test";
import {
  ANIM_PRESETS,
  STICKER_SETTINGS,
  animFramePlan,
  animLabel,
  animProgressAt,
  animSettingsOf,
  animSettingsToData,
  animTransform,
  createGifEncoder,
  exportDurationSec,
  extractWebpFramePayload,
  muxAnimatedWebp,
  type GifFrameInput,
} from "../client/src/lib/animation";

describe("settings parse / round-trip", () => {
  test("empty data is no animation with sane defaults", () => {
    const s = animSettingsOf({});
    expect(s.preset).toBe("none");
    expect(s.size).toBe(360);
    expect(animLabel(s)).toBeNull();
  });
  test("malformed values fall back, never NaN", () => {
    const s = animSettingsOf({
      animPreset: "bogus",
      animDuration: "abc",
      animSpeed: "-3",
      animIntensity: "9",
      animSize: "12345",
      animLoop: "sideways",
      animBg: "purple",
    });
    expect(s.preset).toBe("none");
    expect(Number.isFinite(s.durationSec)).toBe(true);
    expect(s.intensity).toBeLessThanOrEqual(1);
    expect(s.size).toBe(360);
    expect(s.bg).toBe("transparent");
  });
  test("round-trips through card data", () => {
    const s = animSettingsOf(animSettingsToData(STICKER_SETTINGS));
    expect(s).toEqual(STICKER_SETTINGS);
    expect(animLabel(s)).toContain("弹跳");
  });
  test("preset default loop: camera moves pingpong, stickers loop", () => {
    expect(animSettingsOf({ animPreset: "zoom-in" }).loop).toBe("pingpong");
    expect(animSettingsOf({ animPreset: "bounce" }).loop).toBe("loop");
    expect(animSettingsOf({ animPreset: "zoom-in", animLoop: "once" }).loop).toBe("once");
  });
});

describe("progress mapping", () => {
  const base = { ...STICKER_SETTINGS, durationSec: 2, speed: 1 };
  test("loop wraps", () => {
    expect(animProgressAt(0.5, { ...base, loop: "loop" })).toBeCloseTo(0.25);
    expect(animProgressAt(2.5, { ...base, loop: "loop" })).toBeCloseTo(0.25);
  });
  test("pingpong goes there and back over two cycles", () => {
    expect(animProgressAt(1, { ...base, loop: "pingpong" })).toBeCloseTo(0.5);
    expect(animProgressAt(3, { ...base, loop: "pingpong" })).toBeCloseTo(0.5);
    expect(animProgressAt(2, { ...base, loop: "pingpong" })).toBeCloseTo(1);
    expect(animProgressAt(4, { ...base, loop: "pingpong" })).toBeCloseTo(0);
  });
  test("once holds the final frame; speed shortens the cycle", () => {
    expect(animProgressAt(99, { ...base, loop: "once" })).toBe(1);
    expect(animProgressAt(0.5, { ...base, loop: "loop", speed: 2 })).toBeCloseTo(0.5);
  });
  test("export duration: gif loops in-file, video records two cycles", () => {
    expect(exportDurationSec({ ...base, loop: "loop" }, "gif")).toBe(2);
    expect(exportDurationSec({ ...base, loop: "loop" }, "video")).toBe(4);
    expect(exportDurationSec({ ...base, loop: "pingpong" }, "gif")).toBe(4);
    expect(exportDurationSec({ ...base, loop: "once" }, "video")).toBe(2);
  });
  test("frame plan is 20fps and capped", () => {
    const plan = animFramePlan({ ...base, loop: "loop" }, "gif");
    expect(plan.count).toBe(40);
    expect(plan.delayMs).toBe(50);
    const long = animFramePlan({ ...base, durationSec: 12, loop: "pingpong" }, "gif");
    expect(long.count).toBeLessThanOrEqual(160);
  });
});

describe("preset transforms", () => {
  test("intensity 0 and none are always still", () => {
    for (const p of ANIM_PRESETS) {
      const tr = animTransform(p.key, 0.37, 0);
      expect(tr.scaleX).toBe(1);
      expect(tr.tx).toBe(0);
      expect(tr.opacity).toBe(1);
    }
  });
  test("zoom-in grows, zoom-out shrinks, pan travels", () => {
    expect(animTransform("zoom-in", 0, 1).scaleX).toBeCloseTo(1);
    expect(animTransform("zoom-in", 1, 1).scaleX).toBeGreaterThan(1.4);
    expect(animTransform("zoom-out", 0, 1).scaleX).toBeGreaterThan(1.4);
    expect(animTransform("zoom-out", 1, 1).scaleX).toBeCloseTo(1);
    expect(animTransform("pan", 0, 1).tx).toBeLessThan(0);
    expect(animTransform("pan", 1, 1).tx).toBeGreaterThan(0);
  });
  test("cyclic presets are seamless at the wrap", () => {
    for (const key of ["breathe", "float", "bounce", "wiggle", "heartbeat", "flash"] as const) {
      const a = animTransform(key, 0, 0.8);
      const b = animTransform(key, 1, 0.8);
      expect(Math.abs(a.scaleX - b.scaleX)).toBeLessThan(0.02);
      expect(Math.abs(a.ty - b.ty)).toBeLessThan(0.02);
      expect(Math.abs(a.opacity - b.opacity)).toBeLessThan(0.02);
    }
  });
  test("bounce hops up and squashes on landing", () => {
    expect(animTransform("bounce", 0.5, 1).ty).toBeLessThan(-0.1);
    expect(animTransform("bounce", 0, 1).scaleY).toBeLessThan(1);
    expect(animTransform("bounce", 0.5, 1).scaleY).toBeGreaterThan(1);
  });
  test("spin completes a full turn; flash dips opacity", () => {
    expect(animTransform("spin", 1, 0.5, "linear").rotateDeg).toBe(360);
    expect(animTransform("flash", 0.25, 1).opacity).toBeLessThan(0.4);
    expect(animTransform("flash", 0, 1).opacity).toBe(1);
  });
});

function solidFrame(w: number, h: number, rgba: [number, number, number, number], delayMs = 50): GifFrameInput {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0];
    data[i + 1] = rgba[1];
    data[i + 2] = rgba[2];
    data[i + 3] = rgba[3];
  }
  return { rgba: data, width: w, height: h, delayMs };
}


// encodeGif wrapper retired v1.6.55 (dead export); tests drive
// the production streaming encoder directly.
function encodeGif(frames: GifFrameInput[], opts: { loop: boolean }): Uint8Array {
  const enc = createGifEncoder({
    width: frames[0]!.width, height: frames[0]!.height, loop: opts.loop,
    sampleFrames: frames.map((f) => f.rgba),
  });
  for (const f of frames) enc.addFrame(f.rgba, f.delayMs);
  return enc.finish();
}

describe("GIF encoder", () => {
  test("header, loop extension, frame count, trailer", () => {
    const gif = encodeGif(
      [solidFrame(8, 8, [255, 0, 0, 255]), solidFrame(8, 8, [0, 0, 255, 255]), solidFrame(8, 8, [0, 0, 0, 0])],
      { loop: true },
    );
    expect(String.fromCharCode(...gif.subarray(0, 6))).toBe("GIF89a");
    expect(gif[gif.length - 1]).toBe(0x3b);
    const text = String.fromCharCode(...gif);
    expect(text).toContain("NETSCAPE2.0");
    // One graphic-control extension per frame.
    let gce = 0;
    for (let i = 0; i + 1 < gif.length; i++) if (gif[i] === 0x21 && gif[i + 1] === 0xf9) gce++;
    expect(gce).toBe(3);
  });
  test("no loop extension when play-once", () => {
    const gif = encodeGif([solidFrame(4, 4, [10, 200, 10, 255])], { loop: false });
    expect(String.fromCharCode(...gif)).not.toContain("NETSCAPE");
  });
  test("delay is written in centiseconds with a floor", () => {
    const gif = encodeGif([solidFrame(4, 4, [0, 0, 0, 255], 120)], { loop: true });
    let found = -1;
    for (let i = 0; i + 5 < gif.length; i++) {
      if (gif[i] === 0x21 && gif[i + 1] === 0xf9) found = gif[i + 4]! | (gif[i + 5]! << 8);
    }
    expect(found).toBe(12);
  });
  test("large noisy frame compresses and stays valid-sized", () => {
    const w = 120;
    const h = 90;
    const data = new Uint8ClampedArray(w * h * 4);
    let seed = 42;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      data[i] = seed % 256;
      data[i + 1] = (seed >> 8) % 256;
      data[i + 2] = (seed >> 16) % 256;
      data[i + 3] = 255;
    }
    const gif = encodeGif([{ rgba: data, width: w, height: h, delayMs: 50 }], { loop: true });
    expect(gif.length).toBeGreaterThan(800); // header + palette alone
    expect(gif[gif.length - 1]).toBe(0x3b);
  });
});

function fakeStillWebp(): Uint8Array {
  // RIFF/WEBP + VP8X + ALPH + VP8L chunks with dummy payloads.
  const chunk = (tag: string, data: number[]) => {
    const out = new Uint8Array(8 + data.length + (data.length % 2));
    for (let i = 0; i < 4; i++) out[i] = tag.charCodeAt(i);
    out[4] = data.length & 0xff;
    out.set(data, 8);
    return out;
  };
  const parts = [
    chunk("VP8X", [0x10, 0, 0, 0, 99, 0, 0, 99, 0, 0]),
    chunk("ALPH", [1, 2, 3]),
    chunk("VP8L", [0x2f, 10, 20, 30, 40]),
  ];
  const body = 4 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(8 + body);
  out.set([0x52, 0x49, 0x46, 0x46, body & 0xff, 0, 0, 0], 0);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  let pos = 12;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

describe("animated WebP muxer", () => {
  test("extracts ALPH+VP8L payload, drops VP8X", () => {
    const payload = extractWebpFramePayload(fakeStillWebp());
    expect(payload).not.toBeNull();
    const text = String.fromCharCode(...payload!);
    expect(text).toContain("ALPH");
    expect(text).toContain("VP8L");
    expect(text).not.toContain("VP8X");
  });
  test("rejects non-WebP bytes", () => {
    expect(extractWebpFramePayload(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(extractWebpFramePayload(new Uint8Array(64))).toBeNull();
  });
  test("muxes VP8X/ANIM/ANMF with loop count and durations", () => {
    const payload = extractWebpFramePayload(fakeStillWebp())!;
    const webp = muxAnimatedWebp(
      [
        { payload, durationMs: 50 },
        { payload, durationMs: 80 },
      ],
      { width: 100, height: 80, loop: true, hasAlpha: true },
    );
    expect(String.fromCharCode(...webp.subarray(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...webp.subarray(8, 12))).toBe("WEBP");
    const riffSize = webp[4]! | (webp[5]! << 8) | (webp[6]! << 16) | (webp[7]! << 24);
    expect(riffSize).toBe(webp.length - 8);
    const text = String.fromCharCode(...webp);
    expect(text).toContain("VP8X");
    expect(text).toContain("ANIM");
    expect(text.split("ANMF").length - 1).toBe(2);
  });
});

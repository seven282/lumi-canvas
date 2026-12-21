// Security tests for the server action boundary
// (server/src/core.ts): upload magic bytes, strict base64,
// coordinate/data/blob-key bounds. Run: bun test tests
import { describe, expect, test } from "bun:test";
import { audioFamilyOf, decodeBase64Strict, sniffAudioMime, sniffImageMime } from "../server/src/media-sniff";
import { blobKeySchema, coordSchema, dataInSchema, deltaSchema, zOrderSchema } from "../server/src/core";

const bytes = (...vals: number[]) => new Uint8Array(vals);
const ascii = (s: string) => new TextEncoder().encode(s);
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

describe("image magic bytes (declared MIME is never trusted)", () => {
  test("real formats recognised", () => {
    expect(sniffImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2))).toBe("image/png");
    expect(sniffImageMime(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16))).toBe("image/jpeg");
    expect(sniffImageMime(ascii("GIF89a...."))).toBe("image/gif");
    expect(sniffImageMime(concat(ascii("RIFF"), bytes(0, 0, 0, 0), ascii("WEBP")))).toBe("image/webp");
  });
  test("renamed HTML / SVG / script rejected", () => {
    expect(sniffImageMime(ascii("<!DOCTYPE html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageMime(ascii('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'))).toBeNull();
    expect(sniffImageMime(ascii("<?php system($_GET['c']); ?>"))).toBeNull();
    expect(sniffImageMime(bytes(0x89, 0x50))).toBeNull(); // truncated
    expect(sniffImageMime(new Uint8Array(0))).toBeNull();
  });
  test("RIFF container that is not WebP rejected as image", () => {
    expect(sniffImageMime(concat(ascii("RIFF"), bytes(0, 0, 0, 0), ascii("WAVE")))).toBeNull();
  });
});

describe("audio magic bytes + declared-type allowlist", () => {
  test("real formats recognised with canonical MIME", () => {
    expect(sniffAudioMime(ascii("ID3\x03\x00"))).toBe("audio/mpeg");
    expect(sniffAudioMime(bytes(0xff, 0xfb, 0x90, 0x00))).toBe("audio/mpeg");
    expect(sniffAudioMime(bytes(0xff, 0xf1, 0x50, 0x80))).toBe("audio/aac");
    expect(sniffAudioMime(concat(ascii("RIFF"), bytes(0, 0, 0, 0), ascii("WAVE")))).toBe("audio/wav");
    expect(sniffAudioMime(ascii("OggS...."))).toBe("audio/ogg");
    expect(sniffAudioMime(ascii("fLaC...."))).toBe("audio/flac");
    expect(sniffAudioMime(bytes(0x1a, 0x45, 0xdf, 0xa3, 0, 0))).toBe("audio/webm");
    expect(sniffAudioMime(concat(bytes(0, 0, 0, 24), ascii("ftypM4A ")))).toBe("audio/mp4");
  });
  test("non-audio and unknown brands rejected", () => {
    expect(sniffAudioMime(ascii("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffAudioMime(concat(bytes(0, 0, 0, 24), ascii("ftypXXXX")))).toBeNull();
    expect(sniffAudioMime(new Uint8Array(0))).toBeNull();
  });
  test("declared MIME allowlist maps aliases, rejects the rest", () => {
    expect(audioFamilyOf("audio/x-m4a")).toBe("audio/mp4");
    expect(audioFamilyOf("audio/x-wav")).toBe("audio/wav");
    expect(audioFamilyOf("Audio/MPEG")).toBe("audio/mpeg");
    expect(audioFamilyOf("audio/html")).toBeNull();
    expect(audioFamilyOf("text/html")).toBeNull();
    expect(audioFamilyOf("audio/mpeg; boundary=x")).toBeNull();
    expect(audioFamilyOf("")).toBeNull();
  });
});

describe("strict base64", () => {
  test("valid payloads decode (incl. wrapped whitespace)", () => {
    expect(decodeBase64Strict("aGVsbG8=")).toEqual(ascii("hello"));
    expect(decodeBase64Strict("aGVs\nbG8=")).toEqual(ascii("hello"));
  });
  test("invalid payloads return null instead of throwing", () => {
    expect(decodeBase64Strict("!!!not-base64!!!")).toBeNull();
    expect(decodeBase64Strict("abc")).toBeNull(); // bad length
    expect(decodeBase64Strict("")).toBeNull();
    expect(decodeBase64Strict("aGVsbG8=extra")).toBeNull();
    expect(decodeBase64Strict("<script>")).toBeNull();
  });
});

describe("input bounds", () => {
  test("coordinates finite and bounded (1e308 cannot poison layout)", () => {
    expect(coordSchema.safeParse(0).success).toBe(true);
    expect(coordSchema.safeParse(-100_000).success).toBe(true);
    expect(coordSchema.safeParse(1e308).success).toBe(false);
    expect(coordSchema.safeParse(Infinity).success).toBe(false);
    expect(coordSchema.safeParse(NaN).success).toBe(false);
    expect(deltaSchema.safeParse(10_001).success).toBe(false);
    expect(zOrderSchema.safeParse(1.5).success).toBe(false);
    expect(zOrderSchema.safeParse(2_000_000).success).toBe(false);
  });
  test("card data: key length, value length, key count capped", () => {
    expect(dataInSchema.safeParse({ prompt: "小鹿" }).success).toBe(true);
    expect(dataInSchema.safeParse({ ["k".repeat(65)]: "v" }).success).toBe(false);
    expect(dataInSchema.safeParse({ prompt: "x".repeat(4001) }).success).toBe(false);
    const many = Object.fromEntries(Array.from({ length: 129 }, (_, i) => [`k${i}`, "v"]));
    expect(dataInSchema.safeParse(many).success).toBe(false);
    const ok = Object.fromEntries(Array.from({ length: 128 }, (_, i) => [`k${i}`, "v"]));
    expect(dataInSchema.safeParse(ok).success).toBe(true);
  });
  test("blob keys: no traversal, no absolute, no control chars", () => {
    expect(blobKeySchema.safeParse("nodes/12/1700-abc.png").success).toBe(true);
    expect(blobKeySchema.safeParse("../../etc/passwd").success).toBe(false);
    expect(blobKeySchema.safeParse("nodes/../secret").success).toBe(false);
    expect(blobKeySchema.safeParse("/abs/path.png").success).toBe(false);
    expect(blobKeySchema.safeParse("nodes/\u0000.png").success).toBe(false);
    expect(blobKeySchema.safeParse("").success).toBe(false);
  });
});

// v1.7.5 import guard consistency audit: every import/landing
// path (picker, drop, paste, batch, folder, AI-assistant upload,
// project JSON, ZIP asset pack) must reject unsupported type,
// oversize and magic-mismatch BEFORE a card/board lands, with
// the same caps the server enforces after creation.
import { describe, expect, test } from "bun:test";
import {
  audioUploadProblem,
  base64ByteLength,
  classifyImportFile,
  imageUploadProblem,
  IMPORT_AUDIO_MAX_BYTES,
  IMPORT_IMAGE_MAX_BYTES,
  IMPORT_LOTTIE_MAX_BYTES,
  IMPORT_VIDEO_MAX_BYTES,
  planImportBatch,
  sniffAudioHead,
  sniffImageHead,
} from "../client/src/lib/import-files";
import { collectDroppedFiles } from "../client/src/lib/drop-files";
import {
  backfillZipAssets,
  zipProjectJsonText,
  ZIP_PROJECT_JSON_MAX_BYTES,
} from "../client/src/lib/zip-import";

const b64 = (bytes: number[]) =>
  Buffer.from(bytes).toString("base64");
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const JPG_HEAD = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];

describe("import guards v1.7.5", () => {
  test("unsupported image/audio MIME is not classified importable", () => {
    // Server magic check only stores png/jpeg/webp/gif; SVG is
    // script-bearing, HEIC/AVIF undecodable on old WebViews.
    expect(classifyImportFile("logo.svg", "image/svg+xml")).toBeNull();
    expect(classifyImportFile("photo.heic", "image/heic")).toBeNull();
    expect(classifyImportFile("photo.avif", "image/avif")).toBeNull();
    expect(classifyImportFile("photo.bmp", "image/bmp")).toBeNull();
    expect(classifyImportFile("voice.amr", "audio/amr")).toBeNull();
    expect(classifyImportFile("song.mid", "audio/midi")).toBeNull();
    // Supported MIME and no-MIME extension fallback still work.
    expect(classifyImportFile("a.bin", "image/png")).toBe("image");
    expect(classifyImportFile("a.JPG", "")).toBe("image");
    expect(classifyImportFile("a.m4a", "audio/x-m4a")).toBe("audio");
    expect(classifyImportFile("a.mp3", "")).toBe("audio");
    expect(classifyImportFile("a.webm", "video/webm")).toBe("audio");
    const plan = planImportBatch([
      { name: "logo.svg", type: "image/svg+xml" },
      { name: "ok.png", type: "image/png" },
    ]);
    expect(plan.accepted.length).toBe(1);
    expect(plan.skipped).toBe(1);
  });

  test("caps mirror the server actions", () => {
    expect(IMPORT_IMAGE_MAX_BYTES).toBe(12 * 1024 * 1024);
    expect(IMPORT_AUDIO_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(IMPORT_LOTTIE_MAX_BYTES).toBe(8 * 1024 * 1024);
    expect(IMPORT_VIDEO_MAX_BYTES).toBe(24 * 1024 * 1024);
    expect(ZIP_PROJECT_JSON_MAX_BYTES).toBe(20 * 1024 * 1024);
  });

  test("image guard: type, size and magic before landing", () => {
    expect(imageUploadProblem(b64(PNG_HEAD), "image/png")).toBeNull();
    expect(imageUploadProblem(b64(JPG_HEAD), "image/jpeg")).toBeNull();
    expect(imageUploadProblem(b64(PNG_HEAD), "image/svg+xml"))
      .toContain("只支持 PNG");
    // Renamed HTML/script declared as PNG.
    expect(imageUploadProblem(b64([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]), "image/png"))
      .toContain("格式和扩展名对不上");
    // Magic of a different supported type than declared.
    expect(imageUploadProblem(b64(JPG_HEAD), "image/png"))
      .toContain("格式和扩展名对不上");
    // Oversize payload (valid PNG head, >12MB decoded).
    const big = b64(PNG_HEAD) + "A".repeat(
      Math.ceil(((IMPORT_IMAGE_MAX_BYTES + 3) * 4) / 3),
    );
    expect(base64ByteLength(big)).toBeGreaterThan(IMPORT_IMAGE_MAX_BYTES);
    expect(imageUploadProblem(big, "image/png")).toContain("12MB");
    expect(base64ByteLength("")).toBe(0);
    expect(base64ByteLength(b64([1, 2, 3]))).toBe(3);
    expect(base64ByteLength(b64([1]))).toBe(1);
    expect(sniffImageHead(new Uint8Array(PNG_HEAD))).toBe("image/png");
    expect(sniffImageHead(new Uint8Array([1, 2]))).toBeNull();
  });

  test("audio guard: declared family must match magic bytes", () => {
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const wav = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45,
    ]);
    const m4a = new Uint8Array([
      0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20,
    ]);
    expect(audioUploadProblem(mp3, "audio/mpeg")).toBeNull();
    expect(audioUploadProblem(wav, "audio/x-wav")).toBeNull();
    expect(audioUploadProblem(m4a, "audio/mp4")).toBeNull();
    expect(audioUploadProblem(mp3, "audio/wav")).toContain("不是有效的音频");
    expect(audioUploadProblem(new Uint8Array([1, 2, 3]), "audio/mpeg"))
      .toContain("不是有效的音频");
    expect(audioUploadProblem(mp3, "audio/amr")).toContain("只支持音频");
    expect(sniffAudioHead(new Uint8Array([0xff, 0xfb]))).toBe("audio/mpeg");
    expect(sniffAudioHead(new Uint8Array([0xff, 0xf1]))).toBe("audio/aac");
    expect(sniffAudioHead(new Uint8Array([0x4f, 0x67, 0x67, 0x53]))).toBe("audio/ogg");
    expect(sniffAudioHead(new Uint8Array([0x66, 0x4c, 0x61, 0x43]))).toBe("audio/flac");
    expect(sniffAudioHead(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe("audio/webm");
  });

  test("ZIP project JSON entry is capped like plain JSON import", () => {
    const ok = new Map([["项目数据.json", new TextEncoder().encode("{}")]]);
    expect(zipProjectJsonText(ok)).toBe("{}");
    expect(() => zipProjectJsonText(new Map())).toThrow("没有项目数据");
    const big = new Map([
      ["images/项目数据.json", new Uint8Array(ZIP_PROJECT_JSON_MAX_BYTES + 1)],
    ]);
    expect(() => zipProjectJsonText(big)).toThrow("上限 20MB");
  });

  test("ZIP backfill rejects oversize entries without uploading", async () => {
    const calls: string[] = [];
    const entries = new Map<string, Uint8Array>([
      ["images/big.png", new Uint8Array(IMPORT_IMAGE_MAX_BYTES + 1)],
      ["images/ok.png", new Uint8Array(PNG_HEAD)],
      ["audio/big.mp3", new Uint8Array(IMPORT_AUDIO_MAX_BYTES + 1)],
      ["lottie/big.json", new Uint8Array(IMPORT_LOTTIE_MAX_BYTES + 1)],
      ["video/big.mp4", new Uint8Array(IMPORT_VIDEO_MAX_BYTES + 1)],
    ]);
    const nodes = [
      { id: 1, kind: "image", imageFile: "images/big.png", videoFile: "" },
      { id: 2, kind: "image", imageFile: "images/ok.png", videoFile: "video/big.mp4" },
      { id: 3, kind: "audio", imageFile: "audio/big.mp3", videoFile: "" },
      { id: 4, kind: "lottie", imageFile: "lottie/big.json", videoFile: "" },
    ];
    const r = await backfillZipAssets(
      entries, nodes,
      nodes.map((n) => ({ from: n.id, to: n.id + 100 })),
      async () => { calls.push("image"); },
      async () => { calls.push("video"); },
      async () => { calls.push("audio"); },
      async () => { calls.push("lottie"); },
    );
    expect(calls).toEqual(["image"]); // only the in-cap entry uploads
    expect(r.done).toBe(1);
    expect(r.failed).toBe(4);
  });

  test("folder drop stops enumerating at the file cap", async () => {
    let reads = 0;
    const fileEntry = (name: string) => ({
      isFile: true, isDirectory: false,
      file: (ok: (f: File) => void) => ok(new File(["x"], name)),
    });
    const dirEntry = {
      isFile: false, isDirectory: true,
      createReader: () => ({
        readEntries: (ok: (e: unknown[]) => void) => {
          reads += 1;
          // Endless folder: 500 files per batch, never empty.
          ok(Array.from({ length: 500 }, (_, i) => fileEntry(`f${reads}-${i}.png`)));
        },
      }),
    };
    const dt = {
      items: [{ kind: "file", webkitGetAsEntry: () => dirEntry }],
      files: [],
    } as unknown as DataTransfer;
    const got = await collectDroppedFiles(dt);
    expect(got.length).toBe(400);
    expect(reads).toBe(1); // no further enumeration past the cap
  });

});

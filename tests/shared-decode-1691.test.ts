// v1.6.91 shared export decode: one export decodes the same
// image (at the same decode size) once however many cards use
// it, releases it after its last planned use, and never caches
// a failure. Wiring guards keep every batch path on the shared
// decode instead of per-card fetch+decode.
import { describe, expect, test } from "bun:test";
import { createSharedDecode } from "../client/src/lib/canvas-png-scale";
import { read as readSource } from "./source-read";

describe("shared export decode (v1.6.91)", () => {
  test("same key decodes once, concurrent and sequential, same value", async () => {
    let decodes = 0;
    const shared = createSharedDecode(
      ["a", "a", "a"],
      async (key) => {
        decodes++;
        return { key, pixels: [1, 2, 3] };
      },
      () => undefined,
    );
    const [first, second] = await Promise.all([
      shared.load("a"),
      shared.load("a"),
    ]);
    const third = await shared.load("a");
    expect(decodes).toBe(1);
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(third.pixels).toEqual([1, 2, 3]);
  });

  test("different keys decode separately (same image, other size)", async () => {
    const seen: string[] = [];
    const shared = createSharedDecode(
      ["img|200", "img|400", "other|200"],
      async (key) => {
        seen.push(key);
        return key;
      },
      () => undefined,
    );
    expect(await shared.load("img|200")).toBe("img|200");
    expect(await shared.load("img|400")).toBe("img|400");
    expect(await shared.load("other|200")).toBe("other|200");
    expect(seen).toEqual(["img|200", "img|400", "other|200"]);
  });

  test("disposed only after the last planned release, exactly once", async () => {
    const disposed: string[] = [];
    const shared = createSharedDecode(
      ["a", "b", "a"],
      async (key) => key,
      (v) => disposed.push(v),
    );
    await shared.load("a");
    await shared.load("b");
    shared.release("b"); // unique image frees right after its use
    expect(disposed).toEqual(["b"]);
    shared.release("a"); // one planned use of a remains
    expect(disposed).toEqual(["b"]);
    await shared.load("a");
    shared.release("a");
    expect(disposed).toEqual(["b", "a"]);
    shared.release("a"); // over-release never double-disposes
    shared.disposeAll();
    expect(disposed).toEqual(["b", "a"]);
  });

  test("disposeAll frees held and in-flight decodes on abort", async () => {
    const disposed: string[] = [];
    let resolveSlow: (v: string) => void = () => undefined;
    const shared = createSharedDecode(
      ["held", "held", "slow"],
      (key) =>
        key === "slow"
          ? new Promise<string>((resolve) => {
              resolveSlow = resolve;
            })
          : Promise.resolve(key),
      (v) => disposed.push(v),
    );
    await shared.load("held");
    shared.release("held"); // still one planned use: held
    const slow = shared.load("slow");
    shared.disposeAll();
    expect(disposed).toEqual(["held"]);
    resolveSlow("slow");
    expect(await slow).toBe("slow");
    await Promise.resolve();
    expect(disposed).toEqual(["held", "slow"]);
    shared.disposeAll();
    expect(disposed).toEqual(["held", "slow"]);
  });

  test("a failed decode is not cached: the next use retries", async () => {
    let attempts = 0;
    const disposed: string[] = [];
    const shared = createSharedDecode(
      ["a", "a"],
      async (key) => {
        attempts++;
        if (attempts === 1) throw new Error("fetch failed");
        return key;
      },
      (v) => disposed.push(v),
    );
    await expect(shared.load("a")).rejects.toThrow("fetch failed");
    shared.release("a");
    expect(disposed).toEqual([]);
    expect(await shared.load("a")).toBe("a");
    expect(attempts).toBe(2);
    shared.release("a");
    expect(disposed).toEqual(["a"]);
  });

  test("export paths share decodes instead of decoding per card", () => {
    const count = (src: string, re: RegExp) => src.match(re)?.length ?? 0;
    const png = readSource("client/src/lib/canvas-png.ts");
    expect(count(png, /createSharedDecode<Decoded>/g)).toBe(1);
    // Key carries the drawn width: identical bitmap, identical pixels.
    expect(count(png, /Math\.round\(n\.w \* scale\)/g)).toBe(2);
    expect(count(png, /shared\.release\(keyOf\(n\)\)/g)).toBe(1);
    expect(count(png, /v\.src\.close\(\)/g)).toBe(1);
    const exportsHook = readSource("client/src/hooks/useExports.ts");
    expect(count(exportsHook, /sharedExportImages\(/g)).toBe(2);
    expect(count(exportsHook, /shared\.disposeAll\(\)/g)).toBe(2);
    for (const file of [
      "client/src/lib/batch-watermark.ts",
      "client/src/lib/batch-compress.ts",
    ]) {
      const src = readSource(file);
      expect(count(src, /sharedExportImages\(/g)).toBe(1);
      expect(count(src, /shared\.disposeAll\(\)/g)).toBeGreaterThan(0);
      expect(count(src, /loadImageElement\(objectUrl\)/g)).toBe(0);
    }
    const anim = readSource("client/src/lib/anim-export.ts");
    expect(count(anim, /preloaded\?: HTMLImageElement/g)).toBe(1);
    // v1.7.0: film export is real-video only — no image
    // decode path remains to share.
    const film = readSource("client/src/lib/film-export.ts");
    expect(count(film, /loadImageElement/g)).toBe(0);
    expect(count(film, /shot\.imageUrl/g)).toBe(0);
  });
});

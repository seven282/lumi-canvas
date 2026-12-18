// Round "工程化 + 体验收尾": batch/folder import planning,
// generation auto-retry + cost hint, app version.
import { describe, expect, test } from "bun:test";
import {
  APP_VERSION,
  classifyImportFile,
  generationCostHint,
  importGridSpot,
  planImportBatch,
  shouldAutoRetryGeneration,
} from "../client/src/lib/core";

describe("batch import classification", () => {
  test("mime first, extension fallback for empty mime", () => {
    expect(classifyImportFile("a.bin", "image/png")).toBe("image");
    expect(classifyImportFile("定妆照.JPG", "")).toBe("image");
    expect(classifyImportFile("配音.mp3", "")).toBe("audio");
    expect(classifyImportFile("anim.json", "")).toBe("lottie");
    expect(classifyImportFile("notes.txt", "text/plain")).toBeNull();
    expect(classifyImportFile("archive.zip", "application/zip")).toBeNull();
  });

  test("plan caps the batch and counts skipped / overflow", () => {
    const files = [
      ...Array.from({ length: 65 }, (_, i) => ({ name: `p${i}.png`, type: "image/png" })),
      { name: "readme.md", type: "text/markdown" },
      { name: "voice.wav", type: "" },
    ];
    const plan = planImportBatch(files);
    expect(plan.accepted.length).toBe(60);
    expect(plan.overflow).toBe(6);
    expect(plan.skipped).toBe(1);
    expect(planImportBatch([]).accepted.length).toBe(0);
  });

  test("grid spots are distinct and centred on the origin", () => {
    const spots = Array.from({ length: 9 }, (_, i) =>
      importGridSpot(i, 9, { x: 1000, y: 500 }, 260, 320),
    );
    expect(new Set(spots.map((s) => `${s.x},${s.y}`)).size).toBe(9);
    expect(spots[4]).toEqual({ x: 1000, y: 500 });
    expect(importGridSpot(0, 1, { x: 10, y: 20 }, 260, 320)).toEqual({ x: 10, y: 20 });
  });
});

describe("generation retry + cost hint", () => {
  test("transient failures retry once, validation never", () => {
    expect(shouldAutoRetryGeneration("network timeout", 0)).toBe(true);
    expect(shouldAutoRetryGeneration("服务繁忙，请稍后再试", 0)).toBe(true);
    expect(shouldAutoRetryGeneration("503", 0)).toBe(true);
    expect(shouldAutoRetryGeneration("network timeout", 1)).toBe(false);
    expect(shouldAutoRetryGeneration("生成太频繁，已达上限", 0)).toBe(false);
    expect(shouldAutoRetryGeneration("图片格式不合法", 0)).toBe(false);
  });

  test("cost hint counts generations, no invented price", () => {
    expect(generationCostHint(1)).toContain("1 次生成");
    expect(generationCostHint(9)).toContain("9 次生成");
    expect(generationCostHint(9)).not.toMatch(/[¥$元]/);
  });

  test("version is semver", () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

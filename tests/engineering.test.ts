// Round "工程化 + 体验收尾": batch/folder import planning,
// generation auto-retry + cost hint, app version.
import { describe, expect, test } from "bun:test";
import { APP_VERSION } from "../client/src/lib/constants";
import { classifyImportFile, importGridSpot, planImportBatch } from "../client/src/lib/import-files";
import { generationCostHint, shouldAutoRetryGeneration } from "../client/src/lib/generation-queue";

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

describe("recent searches", () => {
  test("push dedupes case-insensitively, newest first, capped", async () => {
    const { pushRecentSearch } = await import("../client/src/lib/search-hits");
    const { RECENT_SEARCH_CAP } = await import("../client/src/lib/constants");
    let list: string[] = [];
    list = pushRecentSearch(list, "小鹿 定稿");
    list = pushRecentSearch(list, "  镜头   一 ");
    expect(list).toEqual(["镜头 一", "小鹿 定稿"]);
    list = pushRecentSearch(list, "小鹿 定稿");
    expect(list).toEqual(["小鹿 定稿", "镜头 一"]);
    for (let i = 0; i < 20; i++) list = pushRecentSearch(list, `词${i}`);
    expect(list.length).toBe(RECENT_SEARCH_CAP);
    expect(list[0]).toBe("词19");
  });

  test("blank and command queries are never recorded", async () => {
    const { pushRecentSearch } = await import("../client/src/lib/search-hits");
    expect(pushRecentSearch(["a"], "   ")).toEqual(["a"]);
    expect(pushRecentSearch(["a"], "> 导出")).toEqual(["a"]);
  });

  test("parse drops malformed persisted data", async () => {
    const { parseRecentSearches } = await import("../client/src/lib/search-hits");
    expect(parseRecentSearches(null)).toEqual([]);
    expect(parseRecentSearches("not json")).toEqual([]);
    expect(parseRecentSearches('{"a":1}')).toEqual([]);
    expect(parseRecentSearches('["小鹿", 3, "", "> 命令", "小鹿", " 定稿 "]')).toEqual(["小鹿", "定稿"]);
  });
});

describe("search result navigation", () => {
  test("hits order by canvas reading order (y, then x, then id)", async () => {
    const { orderSearchHits } = await import("../client/src/lib/search-hits");
    const hits = [
      { id: 3, x: 0, y: 300 },
      { id: 1, x: 500, y: 0 },
      { id: 2, x: 100, y: 0 },
      { id: 4, x: 100, y: 0 },
    ];
    expect(orderSearchHits(hits).map((h) => h.id)).toEqual([2, 4, 1, 3]);
    // Input order is left untouched.
    expect(hits.map((h) => h.id)).toEqual([3, 1, 2, 4]);
    expect(orderSearchHits([])).toEqual([]);
  });

  test("stepping wraps at both ends; first step lands on an end", async () => {
    const { stepSearchHitIndex } = await import("../client/src/lib/search-hits");
    expect(stepSearchHitIndex(-1, 12, 1)).toBe(0);
    expect(stepSearchHitIndex(-1, 12, -1)).toBe(11);
    expect(stepSearchHitIndex(0, 12, 1)).toBe(1);
    expect(stepSearchHitIndex(11, 12, 1)).toBe(0);
    expect(stepSearchHitIndex(0, 12, -1)).toBe(11);
    expect(stepSearchHitIndex(5, 12, -1)).toBe(4);
    expect(stepSearchHitIndex(0, 1, 1)).toBe(0);
    expect(stepSearchHitIndex(0, 1, -1)).toBe(0);
    // Stale index past the end (list shrank) restarts, never throws.
    expect(stepSearchHitIndex(20, 3, 1)).toBe(0);
    expect(stepSearchHitIndex(20, 3, -1)).toBe(2);
  });

  test("no hits: step is -1, next id is null, label is 0/0", async () => {
    const { stepSearchHitIndex, nextSearchHitId, searchHitCountLabel } =
      await import("../client/src/lib/search-hits");
    expect(stepSearchHitIndex(-1, 0, 1)).toBe(-1);
    expect(stepSearchHitIndex(0, 0, -1)).toBe(-1);
    expect(nextSearchHitId([], null, 1)).toBeNull();
    expect(nextSearchHitId([], 7, -1)).toBeNull();
    expect(searchHitCountLabel(-1, 0)).toBe("0/0");
  });

  test("next id walks the ordered ids and wraps", async () => {
    const { nextSearchHitId } = await import("../client/src/lib/search-hits");
    const ids = [2, 4, 1, 3];
    expect(nextSearchHitId(ids, null, 1)).toBe(2);
    expect(nextSearchHitId(ids, null, -1)).toBe(3);
    expect(nextSearchHitId(ids, 2, 1)).toBe(4);
    expect(nextSearchHitId(ids, 3, 1)).toBe(2);
    expect(nextSearchHitId(ids, 2, -1)).toBe(3);
    // Current hit left the list (query changed): restart from an end.
    expect(nextSearchHitId(ids, 99, 1)).toBe(2);
    expect(nextSearchHitId(ids, 99, -1)).toBe(3);
  });

  test("count label is 0-based before the first jump", async () => {
    const { searchHitCountLabel } = await import("../client/src/lib/search-hits");
    expect(searchHitCountLabel(-1, 12)).toBe("0/12");
    expect(searchHitCountLabel(0, 12)).toBe("1/12");
    expect(searchHitCountLabel(2, 12)).toBe("3/12");
    expect(searchHitCountLabel(11, 12)).toBe("12/12");
    expect(searchHitCountLabel(20, 12)).toBe("0/12");
  });
});

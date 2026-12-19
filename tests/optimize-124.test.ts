// v1.2.4 optimization round: minimap jump geometry + bookmark
// naming, style preset library + batch variants, duplicate
// classification + card version comparison, UI icon library +
// spacing ruler, shot rhythm + export preflight, and the
// UiDesign / Inspector splits with centralised constants.
import { describe, expect, test } from "bun:test";
import {
  minimapKeyJump,
  minimapLayout,
  minimapToWorld,
} from "../client/src/lib/minimap";
import {
  STYLE_PRESETS,
  activeStylePreset,
  applyStylePreset,
  batchVariantJobs,
} from "../client/src/lib/style-presets";
import {
  classifyDuplicatePair,
  diffCardVersions,
  diffSummary,
  duplicateGroupInfo,
  similarityOf,
} from "../client/src/lib/asset-compare";
import {
  UI_ICON_LIBRARY,
  iconGroups,
  measureGaps,
  snapToStep,
} from "../client/src/lib/ui-glyphs";
import {
  analyzeShotRhythm,
  exportPreflight,
} from "../client/src/lib/video-rhythm";
import {
  BOOKMARK_NAME_CAP,
  DUPLICATE_NEAR_DISTANCE,
  GEN_PRESETS_CAP,
  INSPECTOR_DEFAULT_W,
} from "../client/src/lib/constants";
import { GEN_PRESETS_CAP as GEN_CAP_REEXPORT } from "../client/src/lib/generation-presets";
import { INSPECTOR_DEFAULT_W as INSP_REEXPORT } from "../client/src/lib/prefs";

describe("minimap jump + bookmark naming", () => {
  const layout = minimapLayout({
    width: 116,
    height: 76,
    viewport: { x: 0, y: 0, k: 1 },
    canvasW: 800,
    canvasH: 600,
    nodes: [{ x: 0, y: 0, w: 200, h: 200 }],
  });

  test("layout frames view + nodes, pixel maps back to world", () => {
    expect(layout.viewW).toBe(800);
    const centre = minimapToWorld(layout, 58, 38);
    expect(Number.isFinite(centre.x)).toBe(true);
    // Round trip: world -> minimap pixel -> world.
    const px = layout.ox + 100 * layout.scale;
    const py = layout.oy + 100 * layout.scale;
    const back = minimapToWorld(layout, px, py);
    expect(back.x).toBeCloseTo(100, 5);
    expect(back.y).toBeCloseTo(100, 5);
  });

  test("arrow keys step half a viewport, other keys ignored", () => {
    const right = minimapKeyJump(layout, "ArrowRight");
    expect(right?.x).toBe(800);
    expect(right?.y).toBe(300);
    expect(minimapKeyJump(layout, "Enter")).toBeNull();
  });

  test("bookmark name cap mirrors the server schema", () => {
    expect(BOOKMARK_NAME_CAP).toBe(40);
  });
});

describe("style presets + batch variants", () => {
  test("apply appends, swap replaces, re-apply toggles off", () => {
    const anime = STYLE_PRESETS.find((p) => p.key === "anime")!;
    const photo = STYLE_PRESETS.find((p) => p.key === "photo")!;
    const once = applyStylePreset("小鹿站在草地上", anime);
    expect(once).toContain(anime.suffix);
    expect(activeStylePreset(once)?.key).toBe("anime");
    const swapped = applyStylePreset(once, photo);
    expect(swapped).toContain(photo.suffix);
    expect(swapped).not.toContain(anime.suffix);
    expect(applyStylePreset(swapped, photo)).toBe("小鹿站在草地上");
    expect(applyStylePreset("", anime)).toBe(anime.suffix);
  });

  test("batch variants fan out with rotating axes", () => {
    const jobs = batchVariantJobs([
      { id: 1, title: "小鹿" },
      { id: 2, title: "" },
    ]);
    expect(jobs).toHaveLength(4);
    expect(jobs[0]?.axisLabel).toBe("换构图");
    expect(jobs[1]?.axisLabel).toBe("换光线");
    expect(jobs[2]?.axisLabel).toBe("换光线");
    expect(jobs[2]?.title).toContain("未命名");
    expect(batchVariantJobs([{ id: 1, title: "a" }], 99)).toHaveLength(4);
  });
});

describe("duplicate classification + version comparison", () => {
  test("pair classification by blob and distance", () => {
    expect(classifyDuplicatePair(true, null)).toBe("same-file");
    expect(classifyDuplicatePair(false, 2)).toBe("same-picture");
    expect(classifyDuplicatePair(false, DUPLICATE_NEAR_DISTANCE)).toBe("near");
    expect(classifyDuplicatePair(false, 20)).toBeNull();
    expect(classifyDuplicatePair(false, null)).toBeNull();
    expect(similarityOf(0)).toBe(100);
    expect(similarityOf(64)).toBe(0);
  });

  test("group info labels and similarity", () => {
    expect(duplicateGroupInfo({ hasSharedBlob: true, minHashDistance: 9 }).kind).toBe("same-file");
    const near = duplicateGroupInfo({ hasSharedBlob: false, minHashDistance: 8 });
    expect(near.kind).toBe("near");
    expect(near.similarity).toBe(88);
    expect(near.label).toContain("确认");
  });

  test("version diff lists title + fields, ignores bookkeeping", () => {
    const diffs = diffCardVersions(
      { title: "小鹿", data: { prompt: "a", tags: "x", groupId: "g1" } },
      { title: "小鹿2", data: { prompt: "a", tags: "y", groupId: "g2", note: "n" } },
    );
    expect(diffs.map((d) => d.field)).toEqual(["名称", "note", "tags"]);
    expect(diffSummary(diffs)).toContain("3 处不同");
    expect(diffSummary([])).toBe("内容完全相同");
  });
});

describe("icon library + spacing ruler", () => {
  test("library names are unique and grouped", () => {
    const names = UI_ICON_LIBRARY.map((i) => i.name);
    expect(new Set(names).size).toBe(names.length);
    expect(iconGroups().length).toBeGreaterThan(3);
    expect(names).toContain("map-pin");
  });

  test("gaps measured to neighbours and frame, scale check", () => {
    const selected = { id: "a", x: 16, y: 24, w: 100, h: 40 };
    const gaps = measureGaps(
      selected,
      [selected, { id: "b", x: 132, y: 24, w: 50, h: 40 }, { id: "c", x: 16, y: 80, w: 100, h: 40 }],
      8,
    );
    expect(gaps.frameLeft).toBe(16);
    expect(gaps.right).toBe(16);
    expect(gaps.below).toBe(16);
    expect(gaps.left).toBeNull();
    expect(gaps.nearest).toBe(16);
    expect(gaps.onScale).toBe(true);
    const off = measureGaps({ ...selected, x: 17 }, [selected], 8);
    expect(off.onScale).toBe(false);
    expect(snapToStep(17, 8)).toBe(16);
    expect(snapToStep(21, 8)).toBe(24);
  });
});

describe("shot rhythm + export preflight", () => {
  test("rhythm stats and verdicts", () => {
    const even = analyzeShotRhythm([3, 3, 3, 3]);
    expect(even.avgSec).toBe(3);
    expect(even.variation).toBe(0);
    expect(even.verdict).toContain("均匀");
    const jumpy = analyzeShotRhythm([1, 1, 12, 1]);
    expect(jumpy.longestIndex).toBe(2);
    expect(jumpy.verdict).toContain("跳跃");
    expect(analyzeShotRhythm([]).shotCount).toBe(0);
    expect(analyzeShotRhythm([0, -1]).verdict).toContain("还没有");
  });

  test("preflight flags real gaps, skips hidden", () => {
    const report = exportPreflight([
      { id: 1, kind: "shot", title: "镜1", data: { duration: "3" }, imageBlobKey: null },
      { id: 2, kind: "character", title: "小鹿", data: {}, imageBlobKey: "k" },
      { id: 3, kind: "prompt", title: "词", data: { prompt: " " } },
      { id: 4, kind: "shot", title: "藏", data: { hidden: "1" } },
      { id: 5, kind: "shot", title: "镜2", data: { firstFrameId: "9" } },
    ]);
    expect(report.ok).toBe(false);
    expect(report.issues.map((i) => i.nodeId)).toEqual([1, 3, 5]);
    expect(report.summary).toContain("3 处待补");
    expect(exportPreflight([]).ok).toBe(true);
  });
});

describe("centralised constants", () => {
  test("one definition, re-exports agree", () => {
    expect(GEN_CAP_REEXPORT).toBe(GEN_PRESETS_CAP);
    expect(INSP_REEXPORT).toBe(INSPECTOR_DEFAULT_W);
  });
});

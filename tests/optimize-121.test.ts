// v1.2.1 optimization round: smart distribute + snap-gap memory,
// generation queue priority + failure fallback, smart asset groups
// + batch-tag suggestions, variant apply-to-same-type + breakpoint
// export design, keyframe easing + batch subtitle size, and the
// ui-design export split (model stays, code export moved).
import { describe, expect, test } from "bun:test";
import {
  alignCards,
  rememberedGap,
  smartDistribute,
  snapGapCandidates,
} from "../client/src/lib/layout-smart";
import { alignCards as alignViaCore } from "../client/src/lib/layout-smart";
import {
  generationPriorityLabel,
  prioritizeGenerationTargets,
} from "../client/src/lib/generation-queue";
import { classifyGenerationFailure } from "../client/src/lib/generation-failure";
import {
  smartGroupsOf,
  suggestedBatchTags,
  type SmartAssetNode,
} from "../client/src/lib/smart-assets";
import {
  applyVariantToSameType,
  designAtBreakpoint,
  variantsForType,
} from "../client/src/lib/ui-variants";
import { defaultDesign, makeElement } from "../client/src/lib/ui-design";
import { exportHtml } from "../client/src/lib/ui-design-export";
import {
  easedProgress,
  keyframeEasingLabel,
  keyframeEasingOf,
  subtitleFontSize,
} from "../client/src/lib/timeline-keyframes";
import { buildEditList } from "../client/src/lib/video";

describe("smart distribute + gap memory", () => {
  const grid = [
    { id: 1, x: 0, y: 4, w: 100, h: 80 },
    { id: 2, x: 160, y: 0, w: 100, h: 80 },
    { id: 3, x: 330, y: 8, w: 100, h: 80 },
    { id: 4, x: 10, y: 140, w: 100, h: 80 },
    { id: 5, x: 200, y: 136, w: 100, h: 80 },
  ];

  test("rows are recognised, packed with one gap, tops aligned", () => {
    const out = smartDistribute(grid, 24);
    const byId = new Map(out.map((u) => [u.id, u]));
    expect(byId.get(1)).toEqual({ id: 1, x: 0, y: 0 });
    expect(byId.get(2)?.x).toBe(124);
    expect(byId.get(3)?.x).toBe(248);
    expect(byId.get(4)).toEqual({ id: 4, x: 10, y: 136 });
    expect(byId.get(5)?.x).toBe(134);
    expect(alignCards(grid, "smart", 24)).toEqual(out);
    expect(alignViaCore(grid, "smart", 24)).toEqual(out);
  });

  test("a vertical stack distributes as columns, single card untouched", () => {
    const stack = [
      { id: 1, x: 2, y: 0, w: 100, h: 60 },
      { id: 2, x: 0, y: 100, w: 100, h: 60 },
      { id: 3, x: 6, y: 210, w: 100, h: 60 },
    ];
    const out = smartDistribute(stack, 16);
    expect(out.map((u) => u.y)).toEqual([0, 76, 152]);
    expect(out.every((u) => u.x === 0)).toBe(true);
    expect(smartDistribute([stack[0]!], 16)).toEqual([
      { id: 1, x: 2, y: 0 },
    ]);
  });

  test("remembered gap is the recent median, clamped, with fallback", () => {
    expect(rememberedGap([])).toBe(24);
    expect(rememberedGap([16, 16, 32])).toBe(16);
    expect(rememberedGap([8, 64])).toBe(36);
    expect(rememberedGap([999, -1, Number.NaN])).toBe(24);
    expect(snapGapCandidates(20)[0]).toBe(20);
    expect(snapGapCandidates(24)).toEqual([24, 8, 16, 32, 40, 48, 64]);
  });
});

describe("generation queue priority + fallback", () => {
  const node = (kind: string, data: Record<string, string> = {}) => ({
    kind,
    data,
  });

  test("pinned, then favourite, then character before shot; stable", () => {
    const targets = [
      node("shot"),
      node("character"),
      node("shot", { favorite: "1" }),
      node("prompt", { pinned: "1" }),
      node("shot"),
    ];
    const ordered = prioritizeGenerationTargets(targets);
    expect(ordered[0]).toBe(targets[3]);
    expect(ordered[1]).toBe(targets[2]);
    expect(ordered[2]).toBe(targets[1]);
    expect(ordered[3]).toBe(targets[0]);
    expect(ordered[4]).toBe(targets[4]);
    expect(generationPriorityLabel(targets[3]!)).toBe("置顶优先");
    expect(generationPriorityLabel(targets[2]!)).toBe("收藏优先");
    expect(generationPriorityLabel(targets[0]!)).toBeNull();
  });

  test("every failure category carries a fallback route", () => {
    for (const message of [
      "429 too many requests",
      "request timeout",
      "network fetch failed",
      "safety policy blocked",
      "403 forbidden",
      "500 server error",
      "something odd",
    ]) {
      const failure = classifyGenerationFailure(message);
      expect(failure.fallbackHint).toContain("换路子");
    }
  });
});

describe("smart asset groups + batch tag suggestions", () => {
  const asset = (
    id: number,
    title: string,
    data: Record<string, string> = {},
    kind = "shot",
  ): SmartAssetNode => ({ id, kind, title, data, imageBlobKey: null });

  test("favourites first, shared-tag groups, nothing listed twice", () => {
    const nodes = [
      asset(1, "小鹿夜晚散步"),
      asset(2, "小鹿月亮下"),
      asset(3, "收藏的镜头", { favorite: "1" }),
      asset(4, "普通镜头"),
    ];
    const groups = smartGroupsOf(nodes);
    expect(groups[0]?.label).toBe("收藏");
    const listed = groups.flatMap((g) => g.nodes.map((n) => n.id));
    expect(new Set(listed).size).toBe(nodes.length);
    expect(groups.some((g) => g.label.startsWith("智能 ·"))).toBe(true);
    expect(groups[groups.length - 1]?.label).toBe("其他");
  });

  test("suggestions need half the selection and skip applied tags", () => {
    const nodes = [
      asset(1, "小鹿特写", { tags: "镜头" }),
      asset(2, "小鹿近景", { tags: "镜头" }),
      asset(3, "小鹿全景", { tags: "镜头" }),
    ];
    const suggested = suggestedBatchTags(nodes);
    expect(suggested).toContain("小鹿");
    expect(suggested).not.toContain("镜头");
    expect(suggestedBatchTags([])).toEqual([]);
  });
});

describe("variant apply-all + breakpoint design", () => {
  test("applying a variant restyles same-type, skips locked", () => {
    const design = defaultDesign();
    const buttons = [
      makeElement({ type: "button", name: "主按钮" }),
      makeElement({ type: "button", name: "次按钮", fill: "surface2" }),
      makeElement({ type: "button", name: "锁定按钮", locked: true }),
      makeElement({ type: "text", name: "标题", text: "标题" }),
    ];
    const primary = variantsForType("button").find(
      (v) => v.key === "btn-primary",
    )!;
    const result = applyVariantToSameType(buttons, primary);
    expect(result.changed).toBeGreaterThanOrEqual(1);
    expect(result.elements[1]?.fill).toBe("primary");
    expect(result.elements[2]).toBe(buttons[2]);
    expect(result.elements[3]).toBe(buttons[3]);
    expect(design.elements.length).toBeGreaterThan(0);
  });

  test("breakpoint design scales frame and elements, export carries width", () => {
    const design = defaultDesign();
    const phone = designAtBreakpoint(design, 375);
    expect(phone.frame.w).toBe(375);
    expect(phone.frame.preset).toBe(design.frame.preset);
    expect(design.frame.w).not.toBe(375);
    expect(exportHtml(phone)).toContain("375");
    expect(designAtBreakpoint(design, 0)).toBe(design);
  });
});

describe("keyframe easing + subtitle size", () => {
  test("easing curves hit endpoints and bend the right way", () => {
    for (const easing of ["linear", "ease-in", "ease-out", "ease-in-out"] as const) {
      expect(easedProgress(0, easing)).toBe(0);
      expect(easedProgress(1, easing)).toBe(1);
    }
    expect(easedProgress(0.5, "ease-in")).toBeLessThan(0.5);
    expect(easedProgress(0.5, "ease-out")).toBeGreaterThan(0.5);
    expect(easedProgress(0.5, "ease-in-out")).toBeCloseTo(0.5);
    expect(keyframeEasingOf("bogus")).toBe("ease-in-out");
    expect(keyframeEasingLabel("ease-out")).toBe("缓出");
  });

  test("subtitle size keys map to ASS font sizes with fallback", () => {
    expect(subtitleFontSize("large", 48)).toBe(56);
    expect(subtitleFontSize(undefined, 48)).toBe(48);
    expect(subtitleFontSize("bogus", 44)).toBe(44);
  });

  test("edit list carries keyframes with easing and timecodes", () => {
    const list = buildEditList("小鹿", [
      {
        seqLabel: "1",
        title: "开场",
        data: { keyframes: "0,50,100", keyframeEasing: "ease-out" },
        durationSec: 4,
        subjects: [],
        audios: [],
      },
    ]);
    expect(list).toContain("关键帧（缓出）");
    expect(list).toContain("50% @");
  });
});

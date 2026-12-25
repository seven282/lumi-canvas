// v1.2.2 optimization round: edge obstacle avoidance + marquee
// statistics, prompt history + negative-word library, asset usage
// / recent sorting, UI spacing check + contrast report, timeline
// transition presets + waveform resampling, and the core /
// ui-design splits (primitives + card-layers re-exported by core,
// critique moved to ui-critique).
import { describe, expect, test } from "bun:test";
import { routeEdge } from "../client/src/lib/edge-routing";
import { selectionStats } from "../client/src/lib/selection-stats";
import {
  NEGATIVE_GROUPS,
  negativeTermsOf,
  parsePromptHistory,
  pushPromptHistory,
  toggleNegativeTerm,
} from "../client/src/lib/prompt-history";
import {
  assetUsageCounts,
  sortAssets,
  type SmartAssetNode,
} from "../client/src/lib/smart-assets";
import {
  resamplePeaks,
  TRANSITION_PRESETS,
  transitionPresetOf,
} from "../client/src/lib/timeline-keyframes";
import { defaultDesign, makeElement } from "../client/src/lib/ui-design";
import { contrastReport, critiqueDesign } from "../client/src/lib/ui-critique";
import { applyFindingFix, spacingIssues } from "../client/src/lib/ui-critique-fix";
import { clamp as clampViaCore } from "../client/src/lib/primitives";
import { cardLayersOf } from "../client/src/lib/card-layers";
import { clamp } from "../client/src/lib/primitives";

describe("edge avoidance + marquee stats", () => {
  const a = { x: 0, y: 100, w: 200, h: 200 };
  const b = { x: 800, y: 100, w: 200, h: 200 };

  test("clear corridor keeps the plain curve", () => {
    const routed = routeEdge(a, b, [{ x: 400, y: 600, w: 200, h: 200 }]);
    expect(routed.avoided).toBe(0);
    expect(routed.midY).toBe(200);
    expect(routed.curves).toHaveLength(1);
  });

  test("a card between the ends detours above or below it", () => {
    const blocker = { x: 420, y: 120, w: 160, h: 160 };
    const routed = routeEdge(a, b, [blocker]);
    expect(routed.avoided).toBe(1);
    expect(routed.curves).toHaveLength(2);
    // Label anchor sits clear of the blocker (above it here).
    expect(routed.midY).toBeLessThan(blocker.y);
    expect(routed.d).toContain(String(routed.midY));
  });

  test("backwards edges and short spans stay sane", () => {
    const routed = routeEdge(b, a, [{ x: 420, y: 120, w: 160, h: 160 }]);
    expect(routed.dir).toBe(-1);
    expect(routed.avoided).toBe(1);
    const near = routeEdge(a, { x: 230, y: 100, w: 200, h: 200 }, [
      { x: 205, y: 120, w: 20, h: 160 },
    ]);
    expect(near.avoided).toBe(0);
  });

  test("selection stats count kinds, images, favourites, bounds", () => {
    const stats = selectionStats([
      { kind: "character", x: 0, y: 0, w: 200, h: 300, imageUrl: "u", data: { favorite: "1" } },
      { kind: "shot", x: 300, y: 50, w: 260, h: 200, imageUrl: null, data: {} },
      { kind: "shot", x: 300, y: 300, w: 260, h: 200, imageUrl: "u", data: {} },
      { kind: "audio", x: 0, y: 400, w: 200, h: 120, imageUrl: "u", data: {} },
    ]);
    expect(stats.total).toBe(4);
    expect(stats.byKind[0]).toEqual({ kind: "shot", count: 2 });
    expect(stats.withImage).toBe(2);
    expect(stats.favorites).toBe(1);
    expect(stats.width).toBe(560);
    expect(stats.height).toBe(520);
    expect(selectionStats([]).total).toBe(0);
  });
});

describe("prompt history + negative library", () => {
  test("history is recent-first, deduped, capped, blanks skipped", () => {
    let list: string[] = [];
    list = pushPromptHistory(list, "挥手打招呼");
    list = pushPromptHistory(list, "  夜景，暖色灯光 ");
    list = pushPromptHistory(list, "挥手打招呼");
    expect(list).toEqual(["挥手打招呼", "夜景，暖色灯光"]);
    expect(pushPromptHistory(list, "   ")).toEqual(list);
    for (let i = 0; i < 20; i++) list = pushPromptHistory(list, `提示 ${i}`);
    expect(list).toHaveLength(12);
    expect(list[0]).toBe("提示 19");
    expect(parsePromptHistory(JSON.stringify(list))).toEqual(list);
    expect(parsePromptHistory("not json")).toEqual([]);
    expect(parsePromptHistory(null)).toEqual([]);
  });

  test("negative terms toggle in place without duplicates", () => {
    expect(negativeTermsOf("水印, 文字、字幕")).toEqual(["水印", "文字", "字幕"]);
    expect(toggleNegativeTerm("水印, 文字", "字幕")).toBe("水印, 文字, 字幕");
    expect(toggleNegativeTerm("水印, 文字", "水印")).toBe("文字");
    expect(toggleNegativeTerm(undefined, "变形的手")).toBe("变形的手");
    const all = NEGATIVE_GROUPS.flatMap((g) => g.terms);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain("变形的手");
  });
});

describe("asset usage + recent sorting", () => {
  const node = (
    id: number,
    title: string,
    data: Record<string, string> = {},
    updatedAt = "2026-12-01T00:00:00.000Z",
  ): SmartAssetNode & { updatedAt: string } => ({
    id,
    kind: "image",
    title,
    data,
    updatedAt,
  });
  const nodes = [
    node(1, "定稿图"),
    node(2, "表情集", {}, "2026-12-18T00:00:00.000Z"),
    node(3, "人物卡", { slotFront: "1" }, "2026-12-10T00:00:00.000Z"),
  ];
  const edges = [
    { fromId: 3, toId: 1 },
    { fromId: 1, toId: 2 },
  ];

  test("usage counts connections plus slot references", () => {
    const usage = assetUsageCounts(nodes, edges);
    expect(usage.get(1)).toBe(3);
    expect(usage.get(2)).toBe(1);
    expect(usage.get(3)).toBe(1);
  });

  test("usage sort puts wired-in cards first; recent by edit time", () => {
    const usage = assetUsageCounts(nodes, edges);
    expect(sortAssets(nodes, "usage", usage).map((n) => n.id)).toEqual([1, 2, 3]);
    expect(sortAssets(nodes, "recent", usage).map((n) => n.id)).toEqual([2, 3, 1]);
    expect(sortAssets(nodes, "default", usage)).toBe(nodes);
  });
});

describe("ui spacing + contrast", () => {
  test("tight neighbours are flagged and the fix opens the gap", () => {
    const design = defaultDesign();
    const tight = {
      ...design,
      elements: [
        makeElement({ type: "text", name: "标题", x: 20, y: 100, w: 200, h: 28, text: "标题" }),
        makeElement({ type: "text", name: "正文", x: 20, y: 132, w: 200, h: 22, text: "正文" }),
      ],
    };
    const issues = spacingIssues(tight);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.gap).toBe(4);
    expect(issues[0]?.standard).toBe(8);
    const finding = critiqueDesign(tight).find((f) => f.fix === "spacing");
    expect(finding).toBeDefined();
    const fixed = applyFindingFix(tight, finding as NonNullable<typeof finding>);
    expect(spacingIssues(fixed)).toEqual([]);
  });

  test("default design has no spacing findings (tab bar exempt)", () => {
    expect(spacingIssues(defaultDesign())).toEqual([]);
    expect(
      critiqueDesign(defaultDesign()).filter((f) => f.fix === "spacing"),
    ).toEqual([]);
  });

  test("contrast report covers the token pairs with AA thresholds", () => {
    const report = contrastReport(defaultDesign());
    expect(report).toHaveLength(6);
    expect(report.map((r) => r.label)).toContain("主色 / 背景");
    for (const row of report) {
      expect(row.ratio).toBeGreaterThan(1);
      expect(row.pass).toBe(row.ratio >= row.need);
    }
    const body = report.find((r) => r.label === "正文 / 背景");
    expect(body?.pass).toBe(true);
  });
});

describe("transitions + waveform", () => {
  test("presets resolve stored labels, hand-written stays null", () => {
    expect(TRANSITION_PRESETS[0]?.label).toBe("硬切·动作匹配");
    expect(transitionPresetOf(undefined)?.key).toBe("cut");
    expect(transitionPresetOf("圆形扩散")?.key).toBe("circle");
    expect(TRANSITION_PRESETS.at(-1)?.label).toContain("可选");
    expect(transitionPresetOf("叠化")?.key).toBe("dissolve");
    expect(transitionPresetOf("旋转门转场")).toBeNull();
  });

  test("peaks resample by max-pooling and never vanish", () => {
    const peaks = [10, 90, 20, 30, 100, 40, 50, 60];
    expect(resamplePeaks(peaks, 4)).toEqual([90, 30, 100, 60]);
    expect(resamplePeaks([], 3)).toEqual([8, 8, 8]);
    expect(resamplePeaks([0, 0], 2)).toEqual([8, 8]);
    expect(resamplePeaks(peaks, 0)).toEqual([]);
  });
});

describe("module splits", () => {
  test("core re-exports primitives and card layers", () => {
    expect(clampViaCore).toBe(clamp);
    const layers = cardLayersOf({
      kind: "image",
      data: {},
      imageUrl: "u",
    });
    expect(layers.length).toBeGreaterThan(0);
  });
});

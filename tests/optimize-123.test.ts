// v1.2.3 optimization round: card grouping + locked reference
// guides, seed reuse + generation presets, favourite collections
// + batch export, UI dark preview + font hierarchy, voice-over
// alignment + shot duration suggestion, and the AiPanels /
// UiDesign splits with centralised types.
import { describe, expect, test } from "bun:test";
import {
  expandSelectionToGroups,
  groupMembers,
  groupPatches,
  guidesFromRect,
  mergeGuides,
  nextGroupId,
  parseLockedGuides,
  ungroupPatches,
} from "../client/src/lib/canvas-groups";
import {
  normalizeSeed,
  parseGenPresets,
  presetNameOf,
  randomSeed,
  removeGenPreset,
  seedPromptSuffix,
  upsertGenPreset,
} from "../client/src/lib/generation-presets";
import {
  assetListMarkdown,
  collectionCounts,
  collectionPatches,
} from "../client/src/lib/collections";
import {
  suggestedShotDuration,
  voiceAlignment,
} from "../client/src/lib/voice-align";
import { defaultDesign, makeElement } from "../client/src/lib/ui-design";
import {
  darkPreviewDesign,
  fontHierarchyIssues,
  isDarkDesign,
} from "../client/src/lib/ui-font";
import { critiqueDesign } from "../client/src/lib/ui-critique";

const node = (id: number, data: Record<string, string> = {}) => ({
  id,
  kind: "image",
  title: `卡${id}`,
  data,
});

describe("grouping + locked guides", () => {
  const nodes = [
    node(1, { groupId: "g1" }),
    node(2, { groupId: "g1" }),
    node(3),
    node(4, { groupId: "g2" }),
  ];

  test("members, selection expansion, next id", () => {
    expect(groupMembers(nodes, nodes[0]!).map((n) => n.id)).toEqual([1, 2]);
    expect(groupMembers(nodes, nodes[2]!).map((n) => n.id)).toEqual([3]);
    expect(expandSelectionToGroups(nodes, [2, 3])).toEqual([1, 2, 3]);
    expect(expandSelectionToGroups(nodes, [3, 3])).toEqual([3]);
    expect(nextGroupId(nodes)).toBe("g3");
    expect(nextGroupId([])).toBe("g1");
  });

  test("group patches share one id; ungroup dissolves whole group", () => {
    const patches = groupPatches(nodes, [nodes[2]!, nodes[3]!]);
    expect(patches).toHaveLength(2);
    expect(patches[0]?.data.groupId).toBe("g3");
    expect(patches[1]?.data.groupId).toBe("g3");
    expect(groupPatches(nodes, [nodes[2]!])).toEqual([]);
    const dissolved = ungroupPatches(nodes, [nodes[0]!]);
    expect(dissolved.map((p) => p.id)).toEqual([1, 2]);
    expect(dissolved[0]?.data.groupId).toBe("");
    expect(ungroupPatches(nodes, [nodes[2]!])).toEqual([]);
  });

  test("guides from rect merge, dedupe, parse defensively", () => {
    const guides = guidesFromRect({ x: 10.4, y: 20, w: 100, h: 50 });
    expect(guides).toEqual([
      { axis: "x", pos: 10 },
      { axis: "x", pos: 110 },
      { axis: "y", pos: 20 },
      { axis: "y", pos: 70 },
    ]);
    const merged = mergeGuides(guides, [
      { axis: "x", pos: 11 },
      { axis: "x", pos: 300 },
    ]);
    expect(merged).toHaveLength(5);
    expect(parseLockedGuides(JSON.stringify(merged))).toEqual(merged);
    expect(parseLockedGuides("not json")).toEqual([]);
    expect(parseLockedGuides('[{"axis":"z","pos":1}]')).toEqual([]);
  });
});

describe("seed reuse + presets", () => {
  test("seed normalisation and prompt suffix", () => {
    expect(normalizeSeed(" 0042 ")).toBe("42");
    expect(normalizeSeed("abc")).toBe("");
    expect(normalizeSeed(undefined)).toBe("");
    expect(seedPromptSuffix("42")).toBe(", seed: 42");
    expect(seedPromptSuffix("")).toBe("");
    expect(randomSeed(() => 0.5)).toBe("1073741823");
  });

  test("presets upsert by name, cap, parse, remove", () => {
    let list = upsertGenPreset([], {
      name: "",
      instruction: "挥手打招呼",
      orientation: "portrait",
      seed: "42",
      useReference: true,
    });
    expect(list[0]?.name).toBe("挥手打招呼 · 竖版 · 种子 42");
    list = upsertGenPreset(list, {
      name: list[0]!.name,
      instruction: "夜景",
      orientation: "landscape",
      seed: "",
      useReference: false,
    });
    expect(list).toHaveLength(1);
    expect(list[0]?.instruction).toBe("夜景");
    for (let i = 0; i < 20; i++) {
      list = upsertGenPreset(list, {
        name: `预设${i}`,
        instruction: "",
        orientation: "square",
        seed: "",
        useReference: true,
      });
    }
    expect(list).toHaveLength(12);
    expect(parseGenPresets(JSON.stringify(list))).toEqual(list);
    expect(parseGenPresets("nope")).toEqual([]);
    expect(removeGenPreset(list, "预设19")).toHaveLength(11);
    expect(
      presetNameOf({
        instruction: "",
        orientation: "landscape",
        seed: "",
        useReference: true,
      }),
    ).toBe("生成预设 · 横版");
  });
});

describe("collections + batch export", () => {
  const nodes = [
    node(1, { collection: "定稿", prompt: "小鹿挥手" }),
    node(2, { collection: "定稿" }),
    node(3, { collection: "参考", tags: "夜景" }),
    node(4),
  ];

  test("counts and filing patches star the card", () => {
    expect(collectionCounts(nodes)).toEqual([
      { name: "定稿", count: 2 },
      { name: "参考", count: 1 },
    ]);
    const patches = collectionPatches([nodes[3]!], " 表情包 ");
    expect(patches[0]?.data.collection).toBe("表情包");
    expect(patches[0]?.data.favorite).toBe("1");
    const removed = collectionPatches([nodes[0]!], "");
    expect(removed[0]?.data.collection).toBe("");
  });

  test("markdown export carries heading, kind, collection, fields", () => {
    const md = assetListMarkdown(nodes.slice(0, 3), "收藏夹「定稿」", () => "参考图");
    expect(md).toContain("# 收藏夹「定稿」");
    expect(md).toContain("共 3 张卡");
    expect(md).toContain("卡1（参考图 · 收藏夹「定稿」）");
    expect(md).toContain("- 提示词：小鹿挥手");
    expect(md).toContain("- 标签：夜景");
  });
});

describe("voice alignment + duration suggestion", () => {
  test("alignment levels", () => {
    expect(voiceAlignment(5, 0).level).toBe("no-audio");
    expect(voiceAlignment(0, 4.2).level).toBe("no-shot");
    expect(voiceAlignment(5, 5.3).level).toBe("aligned");
    const longer = voiceAlignment(5, 6.5);
    expect(longer.level).toBe("audio-longer");
    expect(longer.deltaSec).toBe(1.5);
    expect(voiceAlignment(5, 3.5).level).toBe("audio-shorter");
  });

  test("suggestion trusts audio, then dialogue, whole seconds", () => {
    expect(suggestedShotDuration({ audioSec: 4.2 })).toEqual({
      sec: 5,
      basis: "audio",
      hint: "按配音 4.2 秒 + 气口，建议 5 秒",
    });
    const byDialogue = suggestedShotDuration({
      dialogue: "你好呀，今天也要开开心心的。",
    });
    expect(byDialogue.basis).toBe("dialogue");
    expect(byDialogue.sec).toBeGreaterThanOrEqual(3);
    expect(suggestedShotDuration({}).sec).toBe(0);
    expect(suggestedShotDuration({ audioSec: 0.4 }).sec).toBe(2);
  });
});

describe("dark preview + font hierarchy", () => {
  test("dark preview swaps tokens, keeps geometry settings", () => {
    const design = defaultDesign();
    expect(isDarkDesign(design)).toBe(false);
    const dark = darkPreviewDesign(design);
    expect(isDarkDesign(dark)).toBe(true);
    expect(dark.theme.bg).toBe("#000000");
    expect(dark.theme.radius).toBe(design.theme.radius);
    expect(dark.elements).toBe(design.elements);
    // Saved design untouched.
    expect(design.theme.bg).not.toBe("#000000");
  });

  test("flat screen and muddy levels are flagged with fixes", () => {
    const design = defaultDesign();
    design.elements = [
      makeElement({ type: "text", name: "标题", text: "标题", fontSize: 15, x: 16, y: 60, w: 200, h: 22 }),
      makeElement({ type: "text", name: "正文", text: "正文内容", fontSize: 14, x: 16, y: 100, w: 200, h: 20 }),
      makeElement({ type: "text", name: "说明", text: "说明文字", fontSize: 13, x: 16, y: 140, w: 200, h: 18 }),
    ];
    const issues = fontHierarchyIssues(design);
    expect(issues.some((i) => i.title === "没有标题层级")).toBe(true);
    expect(issues.some((i) => i.fixSize === 15)).toBe(true);
    const findings = critiqueDesign(design);
    expect(findings.some((f) => f.fix === "font-hierarchy")).toBe(true);
  });

  test("clear hierarchy passes", () => {
    const design = defaultDesign();
    design.elements = [
      makeElement({ type: "text", name: "大标题", text: "标题", fontSize: 28, weight: 700, x: 16, y: 60, w: 200, h: 34 }),
      makeElement({ type: "text", name: "正文", text: "正文内容", fontSize: 17, x: 16, y: 120, w: 200, h: 22 }),
      makeElement({ type: "text", name: "说明", text: "说明文字", fontSize: 13, x: 16, y: 160, w: 200, h: 18 }),
    ];
    expect(fontHierarchyIssues(design)).toEqual([]);
  });
});

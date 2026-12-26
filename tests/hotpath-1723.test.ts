// v1.7.23 search/asset-panel dedup equivalence: suggestion
// counting is one pass (was flatMap+map topCounts twice),
// smartTagCounts can reuse precomputed tags, frame member
// counts ride the grouping sweep, and the palette/asset
// panel no longer rebuild per-keystroke derivations.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import {
  emptyQuerySuggestions, querySuggestions, type SuggestCard,
} from "../client/src/lib/search-suggest";
import { smartTagCounts, smartTagsOf, type SmartAssetNode } from "../client/src/lib/smart-assets";
import { frameMembers, groupShownByFrame } from "../client/src/lib/node-utils";
import type { CanvasNode } from "../client/src/lib/types";

// Reference: the pre-1.7.23 two-traversal counting.
function refTop(values: string[], limit: number): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = v.trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}
function refEmpty(cards: SuggestCard[]) {
  const tags = refTop(cards.flatMap((c) => c.tags), 4).map(([tag, n]) => ({
    query: `#${tag}`, label: `#${tag}`, hint: `${n} 张卡带这个标签`,
  }));
  const kinds = refTop(cards.map((c) => c.kindLabel), 3).map(([label, n]) => ({
    query: `类型:${label}`, label: `只看${label}`, hint: `${n} 张`,
  }));
  return [...tags, ...kinds].slice(0, 6);
}

const card = (title: string, kindLabel: string, tags: string[]): SuggestCard =>
  ({ title, kind: "image", kindLabel, tags });

const sets: SuggestCard[][] = [
  [],
  [card("甲", "图片", [])],
  [
    card("小鹿定稿", "人物", ["定稿", "小鹿", "定稿"]),
    card("森林", "镜头", ["夜景", " 定稿 "]),
    card("夜景", "镜头", ["夜景", ""]),
    card("空白", "  ", ["  ", "小鹿"]),
    card("海边", "图片", ["户外", "夜景", "小鹿"]),
  ],
  // Ties everywhere: first-seen order must survive.
  Array.from({ length: 30 }, (_, i) =>
    card(`卡${i}`, ["图片", "镜头", "人物"][i % 3]!, [["甲"], ["乙"], ["丙"]][i % 3]!)),
  // Large board magnitude.
  Array.from({ length: 3000 }, (_, i) =>
    card(`标题 ${i}`, ["图片", "镜头"][i % 2]!, [`标签${i % 17}`, "常用"])),
];

describe("v1.7.23 搜索建议单趟计数等价", () => {
  test("emptyQuerySuggestions 与双趟版逐项一致（含空/并列/大画布）", () => {
    for (const cards of sets)
      expect(emptyQuerySuggestions(cards)).toEqual(refEmpty(cards));
  });

  test("querySuggestions 标签/类型/纠错/命令前缀不变", () => {
    const cards = sets[2]!;
    expect(querySuggestions(cards, "定").map((s) => s.query)).toContain("#定稿");
    expect(querySuggestions(cards, "镜头").map((s) => s.query)).toContain("类型:镜头");
    expect(querySuggestions(cards, "夜京").map((s) => s.query)).toContain("夜景");
    expect(querySuggestions(cards, ">定")).toEqual([]);
    expect(querySuggestions(cards, "  ")).toEqual([]);
    expect(querySuggestions([], "定稿")).toEqual([]);
    const big = querySuggestions(sets[4]!, "常用");
    expect(big[0]).toEqual({ query: "#常用", label: "#常用", hint: "标签 · 3000 张" });
  });

  test("smartTagCounts 预计算与现算一致（手动排除/limit/空）", () => {
    const nodes: SmartAssetNode[] = [
      { id: 1, kind: "character", title: "小鹿夜景定稿", data: {}, imageBlobKey: "a" },
      { id: 2, kind: "shot", title: "小鹿森林", data: { prompt: "夜晚" }, imageBlobKey: null },
      { id: 3, kind: "image", title: "海边", data: {}, imageBlobKey: "b" },
      { id: 4, kind: "image", title: "小鹿", data: { locked: "1" }, imageBlobKey: null },
    ];
    const pre = new Map(nodes.map((n) => [n.id, smartTagsOf(n)]));
    for (const manual of [[], ["小鹿"], ["图片", "有图"]])
      expect(smartTagCounts(nodes, manual, 8, pre))
        .toEqual(smartTagCounts(nodes, manual));
    expect(smartTagCounts(nodes, [], 2, pre)).toEqual(smartTagCounts(nodes, [], 2));
    expect(smartTagCounts([], [], 8, new Map())).toEqual([]);
    // Missing precomputed entry falls back to deriving.
    expect(smartTagCounts(nodes, [], 8, new Map()))
      .toEqual(smartTagCounts(nodes, []));
  });

  test("groupShownByFrame memberCounts 与逐框 frameMembers 一致", () => {
    const node = (patch: Partial<CanvasNode>): CanvasNode => ({
      id: 1, boardId: 1, kind: "image", title: "卡", x: 0, y: 0,
      w: 100, h: 100, z: 1, color: "orange", data: {},
      imageUrl: null, thumbUrl: null, imageBlobKey: null,
      thumbBlobKey: null, updatedAt: "2026-12-26T00:00:00.000Z",
      ...patch,
    } as CanvasNode);
    const frame = node({ id: 10, kind: "frame", w: 500, h: 500 });
    const innerFrame = node({ id: 11, kind: "frame", x: 10, y: 10, w: 200, h: 200 });
    const inside = node({ id: 12, x: 20, y: 20 });
    const outside = node({ id: 13, x: 900, y: 900 });
    const nodes = [frame, innerFrame, inside, outside];
    const g = groupShownByFrame(nodes, [frame, inside]);
    for (const f of [frame, innerFrame])
      expect(g.memberCounts.get(f.id)).toBe(frameMembers(f, nodes).length);
    expect(g.memberCounts.get(10)).toBe(1); // nested frame not a member
    expect(groupShownByFrame([], []).memberCounts.size).toBe(0);
  });

  test("源码守卫：逐键重建与多趟派生不回潮", () => {
    const palette = read("client/src/components/panels/GlobalSearch.tsx");
    const assets = read("client/src/components/panels/AssetPanels.tsx");
    const suggest = read("client/src/lib/search-suggest.ts");
    expect([
      palette.includes("props.boards.some"),
      (palette.match(/tagsOf\(n\)/g)?.length ?? 0) !== 1,
      assets.includes("flatMap((n) => tagsOf(n))"),
      assets.includes("nodeIds.includes"),
      assets.includes("frameMembers("),
      suggest.includes("flatMap((c) => c.tags)"),
    ]).toEqual([false, false, false, false, false, false]);
  });
});

// v1.4.6 round (researched plan batch 4, final): batch template +
// size extension, generation-record reuse, AI batch rename,
// multi-signal find-similar.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import {
  SIZE_EXTEND_PRESETS,
  baseTitleOf,
  extendedFrame,
  sizeExtendPlan,
  sizeExtendSummary,
} from "../client/src/lib/size-extend";
import { recipeOfGeneration, recipeSummary, seedFromPrompt } from "../client/src/lib/gen-reuse";
import { similarNodes } from "../client/src/lib/smart-assets";
import { renameDigest, renamePlan, sanitizeAiName } from "../server/src/ai-rename";


const src = (id: number, title: string, x = 0, y = 0) => ({
  id, title, x, y, w: 300, h: 400, color: "orange",
  data: { tags: "定稿", collection: "表情包" },
});

describe("批量套版 / 尺寸延展", () => {
  test("平台尺寸预设覆盖小红书/抖音/方图/横版/公众号", () => {
    expect(SIZE_EXTEND_PRESETS.map((p) => p.key)).toEqual([
      "xiaohongshu", "douyin", "square", "bilibili", "weibo", "wechat",
    ]);
  });
  test("延展框保持面积、换比例", () => {
    const preset = SIZE_EXTEND_PRESETS[3] as (typeof SIZE_EXTEND_PRESETS)[number];
    const frame = extendedFrame({ w: 300, h: 400 }, preset);
    expect(frame.w / frame.h).toBeCloseTo(16 / 9, 1);
    expect(frame.w * frame.h).toBeGreaterThan(300 * 400 * 0.9);
  });
  test("每张卡 × 每尺寸一份副本，排在选区右侧，标题带尺寸", () => {
    const plan = sizeExtendPlan(
      [src(1, "小鹿挥手", 0, 0), src(2, "小鹿生气", 0, 500)],
      ["xiaohongshu", "douyin"],
    );
    expect(plan).toHaveLength(4);
    expect(plan[0]?.title).toBe("小鹿挥手 · 小红书 3:4");
    expect(plan[0]?.data.genSize).toBe("3:4");
    expect(plan[0]?.data.extendedFrom).toBe("1");
    expect(plan.every((c) => c.x >= 372)).toBe(true);
    // Second row below first, second column right of first.
    expect((plan[2]?.y ?? 0)).toBeGreaterThan(plan[0]?.y ?? 0);
    expect((plan[1]?.x ?? 0)).toBeGreaterThan(plan[0]?.x ?? 0);
  });
  test("套版：第一张的颜色/标签/收藏夹套到所有副本", () => {
    const first = { ...src(1, "版式源"), color: "teal" };
    const second = { ...src(2, "另一张", 0, 500), color: "rose", data: {} };
    const plan = sizeExtendPlan([first, second], ["square"], { templateFromFirst: true });
    expect(plan.every((c) => c.color === "teal")).toBe(true);
    expect(plan[1]?.data.tags).toBe("定稿");
    expect(plan[1]?.data.collection).toBe("表情包");
    const plain = sizeExtendPlan([first, second], ["square"]);
    expect(plain[1]?.color).toBe("rose");
  });
  test("再延展不叠尺寸后缀；未知尺寸/空选不规划", () => {
    expect(baseTitleOf("小鹿挥手 · 小红书 3:4")).toBe("小鹿挥手");
    expect(sizeExtendPlan([src(1, "a")], ["nope"])).toEqual([]);
    expect(sizeExtendPlan([], ["square"])).toEqual([]);
    expect(sizeExtendSummary(2, ["square", "douyin"])).toContain("= 4 张副本");
  });
});

describe("生成记录复用", () => {
  test("要求+方向+种子一并复用", () => {
    const recipe = recipeOfGeneration({
      instruction: "挥手打招呼", prompt: "deer waving, seed: 12345", orientation: "landscape",
    });
    expect(recipe).toEqual({
      instruction: "挥手打招呼", orientation: "landscape", seed: "12345", fromPrompt: false,
    });
    expect(recipeSummary(recipe)).toContain("种子 12345");
  });
  test("只有完整提示词的记录按提示词复用并去掉种子尾巴", () => {
    const recipe = recipeOfGeneration({
      instruction: "", prompt: "a deer, plain background, seed: 777", orientation: "square",
    });
    expect(recipe.instruction).toBe("a deer, plain background");
    expect(recipe.fromPrompt).toBe(true);
    expect(seedFromPrompt("no seed here")).toBe("");
  });
});

describe("AI 批量重命名", () => {
  test("摘要只带内容字段，不带大块数据", () => {
    const digest = renameDigest("shot", "镜头 01", {
      scene: "夜晚森林", action: "小鹿挥手", uiDesign: "x".repeat(500),
    });
    expect(digest).toContain("夜晚森林");
    expect(digest).not.toContain("xxxx");
    expect(digest.length).toBeLessThanOrEqual(360);
  });
  test("清洗引号/标记，空名与原名不进计划，重名加后缀", () => {
    expect(sanitizeAiName("「小鹿挥手」")).toBe("小鹿挥手");
    const plan = renamePlan(
      [
        { id: 1, kind: "image", title: "参考图", digest: "" },
        { id: 2, kind: "image", title: "好名字", digest: "" },
        { id: 3, kind: "image", title: "未命名", digest: "" },
        { id: 4, kind: "image", title: "", digest: "" },
      ],
      [
        { id: 1, name: "小鹿挥手" },
        { id: 2, name: "好名字" },
        { id: 3, name: "小鹿挥手" },
        { id: 4, name: "  " },
      ],
    );
    expect(plan).toEqual([
      { id: 1, from: "参考图", to: "小鹿挥手" },
      { id: 3, from: "未命名", to: "小鹿挥手 2" },
    ]);
  });
});

describe("找相似多信号", () => {
  const node = (id: number, title: string, data: Record<string, string> = {}, kind = "image") =>
    ({ id, kind, title, color: "orange", data, imageBlobKey: "k" });
  test("同主体/同收藏夹/同来源/提示词相近都算且给理由", () => {
    const target = node(1, "小鹿挥手", {
      subjectName: "小鹿lumi", collection: "表情包", prompt: "deer waving plain background",
    });
    const result = similarNodes(target, [
      target,
      node(2, "完全不同", { subjectName: "小鹿lumi" }),
      node(3, "别的", { collection: "表情包" }),
      node(4, "延展副本", { extendedFrom: "1" }),
      node(5, "无关卡", {}, "note"),
    ]);
    const byId = new Map(result.map((r) => [r.node.id, r]));
    expect(byId.get(2)?.reasons.join()).toContain("同主体");
    expect(byId.get(3)?.reasons.join()).toContain("同收藏夹");
    expect(byId.get(4)?.reasons.join()).toContain("同来源");
    expect(byId.has(5)).toBe(false);
    expect(result[0]?.node.id).toBe(2);
  });
});

describe("入口与版本（防重复入口 / 防漏同步）", () => {
  test("套版延展只在多选批量菜单，AI 重命名只在智能命名弹窗，复用只在生成历史", () => {
    expect(read("client/src/components/chrome/MultiSelectBar.tsx")).toContain("批量套版 / 尺寸延展");
    const dialog = read("client/src/components/panels/BatchEditDialog.tsx");
    expect(read("client/src/components/panels/BatchEditExtras.tsx")).toContain("AI 重命名所选卡片");
    expect(dialog).toContain("api.cloneNodes");
    expect(read("client/src/components/panels/GenerationHistory.tsx")).toContain("复用参数");
    expect(read("server/src/actions/ai.ts")).toContain("aiRenameCards");
  });
  test("版本四处一致（以 VERSION 为准）", () => {
    const version = read("VERSION").trim();
    expect(read("client/src/lib/constants.ts")).toContain(`APP_VERSION = "${version}"`);
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
    expect(JSON.parse(read("package.json")).version).toBe(version);
    const bundle = read("scripts/check-bundle.mjs");
    expect(bundle).toContain(
      "const BUDGET = { js: 1_520_000, css: 110_000, total: 1_630_000 };" // v1.7.14 ratcheted down after editor deletion,
    );
    // v1.7.10 dedup: budget step history condensed into CHANGELOG.
    expect(bundle).toContain("history lives in CHANGELOG");
  });
});

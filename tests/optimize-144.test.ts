// v1.4.4 round (researched plan batch 2): 主体资产库 （主图+3辅助
// 图+音色+@名整包跨项目） + 对话 @引用 + 风格参考权重 (sref-style).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  applyMention,
  filterMentions,
  mentionNameOf,
  mentionQueryAt,
  type MentionCandidate,
} from "../client/src/lib/at-mention";
import {
  SUBJECT_AUX_MAX,
  normalizeAlias,
  parseRefIds,
  subjectBundleSummary,
  toggleRefId,
} from "../client/src/lib/subject-asset";
import { parseGenStrength } from "../client/src/lib/gen-strength";
import { withStyleDescription } from "../server/src/core";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const CANDIDATES: MentionCandidate[] = [
  { id: 1, kind: "image", title: "lumi 表情九宫格", alias: "", hasImage: true },
  { id: 2, kind: "subject", title: "小鹿 lumi", alias: "lumi", hasImage: true },
  { id: 3, kind: "shot", title: "开场镜头", alias: "", hasImage: false },
  { id: 4, kind: "character", title: "小鹿", alias: "", hasImage: true },
];

describe("@引用：输入解析与候选排序", () => {
  test("行首/空格后 @ 才触发，词中 @ 不触发", () => {
    expect(mentionQueryAt("@lu", 3)).toEqual({ query: "lu", start: 0 });
    expect(mentionQueryAt("让 @lumi 回头", 7)).toEqual({ query: "lumi", start: 2 });
    expect(mentionQueryAt("邮箱 a@b", 6)).toBeNull();
    expect(mentionQueryAt("没有引用", 4)).toBeNull();
    expect(mentionQueryAt("@", 1)).toEqual({ query: "", start: 0 });
  });

  test("精确 @名优先，主体排在图片前", () => {
    const hits = filterMentions(CANDIDATES, "lumi");
    expect(hits[0]?.id).toBe(2);
    expect(mentionNameOf(hits[0] as MentionCandidate)).toBe("lumi");
    const all = filterMentions(CANDIDATES, "");
    expect(all.map((c) => c.id)).toEqual([2, 4, 1, 3]);
    expect(filterMentions(CANDIDATES, "不存在")).toEqual([]);
  });

  test("选中后替换 @查询并留空格，光标落在后面", () => {
    const next = applyMention("让 @lu 回头", 2, 5, "lumi");
    expect(next.text).toBe("让 @lumi  回头");
    expect(next.caret).toBe(8);
  });
});

describe("主体资产包规则：主图 + 3 辅助 + 音色 + @名", () => {
  test("辅助图封顶 3 张，去重去脏", () => {
    expect(SUBJECT_AUX_MAX).toBe(3);
    expect(parseRefIds("1,2,2,3,4")).toEqual([1, 2, 3]);
    expect(parseRefIds("")).toEqual([]);
    expect(parseRefIds(undefined)).toEqual([]);
    expect(toggleRefId([1, 2, 3], 4)).toEqual([1, 2, 3]);
    expect(toggleRefId([1, 2], 2)).toEqual([1]);
    expect(toggleRefId([1], 5)).toEqual([1, 5]);
  });

  test("@名规范化与整包摘要", () => {
    expect(normalizeAlias(" @lumi ")).toBe("lumi");
    expect(normalizeAlias("小 鹿")).toBe("小鹿");
    expect(
      subjectBundleSummary({ hasMain: true, auxCount: 2, voice: "软糯童声", alias: "lumi" }),
    ).toBe("主图 · 辅助 2/3 · @lumi · 音色：软糯童声");
    expect(
      subjectBundleSummary({ hasMain: false, auxCount: 9, voice: "", alias: "" }),
    ).toBe("无主图 · 辅助 3/3");
  });
});

describe("风格参考权重 (sref-style)", () => {
  test("权重分档进提示词，空描述不动原文", () => {
    expect(withStyleDescription("a deer", "", 80)).toBe("a deer");
    expect(withStyleDescription("a deer", "soft pastel 3D", 10)).toContain("very subtle");
    expect(withStyleDescription("a deer", "soft pastel 3D", 50)).toContain("in this exact visual style: soft pastel 3D");
    expect(withStyleDescription("a deer", "soft pastel 3D", 100)).toContain("replicating this visual style exactly");
    expect(withStyleDescription("a deer", "soft pastel 3D", 999)).toContain("replicating");
    expect(withStyleDescription("a deer", "soft pastel 3D", Number.NaN)).toContain("in this exact visual style");
  });

  test("旧本机偏好没有风格参考权重时默认 50", () => {
    expect(parseGenStrength('{"referenceWeight":80,"styleStrength":60}'))
      .toEqual({ referenceWeight: 80, styleStrength: 60, styleRefWeight: 50 });
    expect(parseGenStrength('{"styleRefWeight":130}').styleRefWeight).toBe(100);
  });
});

describe("接线：一个功能一个入口", () => {
  test("主体资产包服务端动作齐全且模板列表不重复露出", () => {
    const actions = read("server/src/actions/subject-assets.ts");
    expect(actions).toContain("saveSubjectAsset");
    expect(actions).toContain("listSubjectAssets");
    expect(actions).toContain("applySubjectAsset");
    expect(actions).toContain("placeAuxCards");
    expect(read("server/src/actions/library.ts")).toContain("json_extract"); // SQL filter (item 8)
    expect(read("server/src/actions.ts")).toContain("subjectAssetActions");
  });

  test("对话面板 @引用走既有 sendToChat，主体带辅助图", () => {
    const hook = read("client/src/hooks/useAtMention.ts");
    expect(hook).toContain("parseRefIds");
    const composer = read("client/src/components/panels/AiChatComposer.tsx");
    expect(composer).toContain("MentionPicker");
    expect(composer).toContain("at.imageIds");
    expect(read("server/src/actions/ai-ui.ts")).toContain("音色：");
  });

  test("生成面板风格参考选择 + 描述强度，服务端只描述画风", () => {
    expect(read("client/src/components/panels/GenerateStrength.tsx")).toContain("风格描述强度");
    expect(read("server/src/actions/generation.ts")).toContain("stylePromptSuffix");
    expect(read("server/src/shared-style.ts")).toContain("Never mention the subject");
  });

  test("包体积预算守上限（精确值钉在最新轮次测试）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    const budget = bundle.match(
      /const BUDGET = \{ js: ([\d_]+), css: ([\d_]+), total: ([\d_]+) \};/,
    );
    expect(budget).not.toBeNull();
    const num = (raw: string | undefined) => Number((raw ?? "0").replace(/_/g, ""));
    expect(num(budget?.[1])).toBeLessThanOrEqual(1_616_000);
    expect(num(budget?.[2])).toBeLessThanOrEqual(102_000);
    expect(num(budget?.[3])).toBeLessThanOrEqual(1_714_000);
  });

  test("版本全处一致（以 VERSION 为准）", () => {
    const version = read("VERSION").trim();
    expect(read("client/src/lib/constants.ts")).toContain(`APP_VERSION = "${version}"`);
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
  });
});

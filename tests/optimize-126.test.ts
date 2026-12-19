// v1.2.6 auto-evolve round: search type filter (type:/类型:)
// shared by global search, card list and asset library.
import { describe, expect, test } from "bun:test";
import {
  buildSearchIndex,
  matchesAllTerms,
  parseSearchQuery,
  searchIndexQuery,
  searchKindOf,
} from "../client/src/lib/search-index";

const index = buildSearchIndex([
  { id: 1, title: "小鹿定稿", tags: "定稿 主体", kind: "subject", kindLabel: "主体", fieldValues: ["治愈乖巧"] },
  { id: 2, title: "雨夜送伞", tags: "夜景", kind: "shot", kindLabel: "镜头", fieldValues: ["小鹿走进森林 特写"] },
  { id: 3, title: "小鹿人物卡", tags: "", kind: "character", kindLabel: "人物", fieldValues: ["小鹿"] },
  { id: 4, title: "配音一", tags: "", kind: "audio", kindLabel: "音频", fieldValues: ["台词"] },
  { id: 5, title: "夜景镜头二", tags: "夜景", kind: "shot", kindLabel: "镜头", fieldValues: ["远景"] },
]);

describe("search type filter parsing", () => {
  test("english and chinese forms resolve to canonical kinds", () => {
    expect(parseSearchQuery("type:shot").kinds).toEqual(["shot"]);
    expect(parseSearchQuery("类型:镜头").kinds).toEqual(["shot"]);
    expect(parseSearchQuery("类型：人物").kinds).toEqual(["character"]);
    expect(parseSearchQuery("type:character").kinds).toEqual(["character"]);
    expect(parseSearchQuery("类型:提示词").kinds).toEqual(["prompt"]);
    expect(parseSearchQuery("类型:音频").kinds).toEqual(["audio"]);
    expect(parseSearchQuery("类型:文本").kinds).toEqual(["text"]);
    expect(parseSearchQuery("类型:图形").kinds).toEqual(["shape"]);
    expect(parseSearchQuery("类型:主体").kinds).toEqual(["subject"]);
    expect(searchKindOf("SHOT")).toBe("shot");
    expect(searchKindOf("不存在")).toBeNull();
  });
  test("multiple types union and dedupe", () => {
    expect(parseSearchQuery("type:shot 类型:镜头 type:audio").kinds)
      .toEqual(["shot", "audio"]);
  });
  test("unknown type degrades to a plain keyword, never empty", () => {
    const parsed = parseSearchQuery("type:不存在 小鹿");
    expect(parsed.kinds).toEqual([]);
    expect(parsed.include).toEqual(["type:不存在", "小鹿"]);
  });
  test("empty type value is ignored", () => {
    expect(parseSearchQuery("type: 小鹿")).toEqual({
      include: ["小鹿"], tags: [], exclude: [], kinds: [], colors: [],
    });
    expect(parseSearchQuery("类型:")).toEqual({
      include: [], tags: [], exclude: [], kinds: [], colors: [],
    });
  });
  test("combines with tags, exclude and quoted phrases", () => {
    const parsed = parseSearchQuery('类型:镜头 #夜景 -"特写"');
    expect(parsed.kinds).toEqual(["shot"]);
    expect(parsed.tags).toEqual(["夜景"]);
    expect(parsed.exclude).toEqual(["特写"]);
  });
});

describe("search type filter matching", () => {
  test("type-only query returns that kind", () => {
    expect(searchIndexQuery(index, "type:shot").map((h) => h.id)).toEqual([2, 5]);
    expect(searchIndexQuery(index, "类型:人物").map((h) => h.id)).toEqual([3]);
    expect(searchIndexQuery(index, "type:shot type:audio").map((h) => h.id))
      .toEqual([2, 4, 5]);
  });
  test("type combines with keywords, tags and exclusion", () => {
    expect(searchIndexQuery(index, "类型:镜头 #夜景").map((h) => h.id))
      .toEqual([2, 5]);
    expect(searchIndexQuery(index, '类型:镜头 #夜景 -"特写"').map((h) => h.id))
      .toEqual([5]);
    expect(searchIndexQuery(index, "小鹿 类型:主体").map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(index, "小鹿 类型:音频")).toEqual([]);
  });
  test("unknown type searches as keyword instead of clearing", () => {
    // No card contains the literal token, but parsing must not throw
    // and a card that does contain it still matches.
    expect(searchIndexQuery(index, "type:不存在")).toEqual([]);
    const withToken = buildSearchIndex([
      { id: 9, title: "type:不存在 说明", tags: "", kind: "note", kindLabel: "便签", fieldValues: [] },
    ]);
    expect(searchIndexQuery(withToken, "type:不存在").map((h) => h.id)).toEqual([9]);
  });
  test("matchesAllTerms honours kind for library items, projects excluded", () => {
    expect(matchesAllTerms("雨夜送伞 夜景", "类型:镜头 夜景", "夜景", "shot")).toBe(true);
    expect(matchesAllTerms("雨夜送伞 夜景", "类型:人物 夜景", "夜景", "shot")).toBe(false);
    expect(matchesAllTerms("我的项目", "type:shot", "")).toBe(false);
    expect(matchesAllTerms("我的项目", "项目", "")).toBe(true);
    expect(matchesAllTerms("雨夜送伞", "type:", "", "shot")).toBe(true);
  });
});

describe("search type filter safety", () => {
  test("regex special chars and overlong input never throw", () => {
    const nasty = [
      "type:.*", "type:(a+)+$", "类型:[镜头]", "type:\\d+", "type:shot|audio",
      "a".repeat(5000), `type:${"x".repeat(2000)}`, "类型:".repeat(200),
      '"unclosed type:shot', "# type: -", "type:shot ".repeat(100),
    ];
    for (const q of nasty) {
      expect(() => parseSearchQuery(q)).not.toThrow();
      expect(() => searchIndexQuery(index, q)).not.toThrow();
      expect(() => matchesAllTerms("小鹿", q, "", "shot")).not.toThrow();
    }
    // Regex metachars are literal keywords, not patterns.
    expect(parseSearchQuery("type:.*").kinds).toEqual([]);
    expect(parseSearchQuery("type:shot|audio").kinds).toEqual([]);
  });
  test("term cap still bounds total work", () => {
    const parsed = parseSearchQuery(
      "a b c d e f g h type:shot type:audio #x -y",
    );
    const total =
      parsed.include.length + parsed.tags.length +
      parsed.exclude.length + parsed.kinds.length;
    expect(total).toBeLessThanOrEqual(8);
  });
});

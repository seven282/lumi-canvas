// NOTE (review item 26): source-string assertions in this file
// are retained only where the text itself is the contract
// (copy honesty, one-function-one-entry, no duplicated chrome).
// Behaviour belongs in behavior-hooks-components.test.tsx and
// the pure-lib tests; do not add new source-grep assertions for
// things a behaviour test can prove.
// v1.4.8 end-to-end round: the five core user paths exercised as
// chains (not isolated units) plus entry-point guards found by the
// live probe audit. Path list + manual probe results: docs/E2E.md.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { applyMention, filterMentions, mentionQueryAt } from "../client/src/lib/at-mention";
import { recipeOfGeneration, recipeSummary } from "../client/src/lib/gen-reuse";
import { sizeExtendPlan, sizeExtendSummary } from "../client/src/lib/size-extend";
import { defaultDesign } from "../client/src/lib/ui-design";
import { codeExportFiles } from "../client/src/lib/ui-design-export";
import { filmSummary, splitScriptToShots } from "../client/src/lib/video-batch";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("路径1 建卡→生成→导出", () => {
  test("生成记录复用链：记录→配方→摘要可读", () => {
    const recipe = recipeOfGeneration({
      instruction: "挥手打招呼",
      prompt: "a toddler deer waving, seed 42",
      orientation: "portrait",
    });
    expect(recipe.instruction).toContain("挥手");
    expect(recipeSummary(recipe).length).toBeGreaterThan(0);
  });
  test("入口唯一：生成面板与导出菜单各一处挂载", () => {
    const app = read("client/src/App.tsx");
    expect(app.match(/<AiPanels/g)?.length ?? 0).toBeLessThanOrEqual(1);
    const top = read("client/src/components/chrome/TopBar.tsx") +
      read("client/src/components/chrome/TopBarActions.tsx");
    expect(top).toContain("导出");
  });
  test("生成面板折叠区标签互不重名（探针发现 6 个「高级设置」）", () => {
    const files = [
      "client/src/components/panels/AiPanels.tsx",
      "client/src/components/panels/GenerateExtras.tsx",
      "client/src/components/panels/GenerateStrength.tsx",
      "client/src/components/panels/PromptVersionCompare.tsx",
    ].map(read).join("\n");
    const labels = [...files.matchAll(/<AdvancedFold\s+label="([^"]+)"/g)]
      .map((m) => m[1]);
    expect(labels.length).toBeGreaterThanOrEqual(7);
    expect(new Set(labels).size).toBe(labels.length);
    expect(files).not.toContain("<AdvancedFold hint=");
  });
});

describe("路径2 主体 @引用", () => {
  test("@输入→候选主体优先→插入带空格", () => {
    const text = "让 @lu";
    const q = mentionQueryAt(text, text.length);
    expect(q?.query).toBe("lu");
    const hits = filterMentions([
      { id: 1, kind: "image", title: "lumi 参考图", alias: "", hasImage: true },
      { id: 2, kind: "subject", title: "小鹿lumi · IP主体", alias: "lumi", hasImage: true },
    ], q?.query ?? "");
    expect(hits[0]?.kind).toBe("subject");
    const applied = applyMention(text, q?.start ?? 0, text.length, "lumi");
    expect(applied.text).toBe("让 @lumi ");
    expect(applied.caret).toBe(applied.text.length);
  });
});

describe("路径3 时间线图文成片", () => {
  test("文案→镜头→时长→摘要整链", () => {
    const segments = splitScriptToShots(
      "小鹿推开木门，探出头来。\n\n等我一下，马上就好！\n\n它抱着小书包跑向森林。",
    );
    expect(segments).toHaveLength(3);
    expect(segments.every((s) => s.durationSec >= 2)).toBe(true);
    expect(filmSummary(segments)).toContain("3 个镜头");
  });
  test("时间线开关与面板关闭按钮 aria 不重名", () => {
    const zoom = read("client/src/components/chrome/ZoomBar.tsx");
    const panel = read("client/src/components/panels/timeline/TimelineHeader.tsx");
    expect(zoom).toContain("收起时间线面板");
    expect(panel).toContain('aria-label="关闭时间线"');
  });
});

describe("路径4 UI 导出代码", () => {
  test("默认画板→代码包含 HTML/React/令牌且自包含", () => {
    const files = codeExportFiles(defaultDesign(), "screen");
    const names = files.map((f) => f.name).join(" ");
    expect(names).toContain(".html");
    expect(files.length).toBeGreaterThanOrEqual(3);
    const html = files.find((f) => f.name.endsWith(".html"))?.content ?? "";
    expect(html).toContain("<!doctype html>");
    expect(html).not.toContain("https://cdn");
  });
  test("更多工具菜单固定定位，顶部项不被裁出视口（探针 P1）", () => {
    const rail = read("client/src/components/chrome/LeftRail.tsx");
    expect(rail).toContain("chrome-rail-menu"); // shared --chrome-* geometry (v1.6.68)
    expect(rail).toContain("<MenuPanel"); // panel shell unified in ui/Menu (absolute inside)
    expect(rail).toContain("max-h-rail-menu"); // host-visible shell height ceiling
    expect(rail).not.toContain("absolute bottom-0 left-full");
  });
});

describe("路径5 批量套版", () => {
  test("多选→套版计划→摘要整链，原卡不动", () => {
    const src = (id: number, title: string, y: number) => ({
      id, title, x: 0, y, w: 300, h: 400, color: "orange",
      data: { tags: "定稿", collection: "表情包" },
    });
    const plan = sizeExtendPlan(
      [src(1, "小鹿挥手", 0), src(2, "小鹿生气", 500)],
      ["xiaohongshu", "douyin"],
      { templateFromFirst: true },
    );
    expect(plan).toHaveLength(4);
    expect(plan.every((c) => c.data.tags === "定稿")).toBe(true);
    expect(sizeExtendSummary(2, ["xiaohongshu", "douyin"])).toContain("4 张副本");
  });
  test("多选菜单高度够露出批量套版入口", () => {
    const bar = read("client/src/components/chrome/MultiSelectBar.tsx");
    expect(bar).toContain("max-h-select-menu"); // vh fallback + dvh (code-review 15)
    expect(bar).toContain("批量套版 / 尺寸延展");
  });
});

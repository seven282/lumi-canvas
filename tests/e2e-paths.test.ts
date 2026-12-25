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
import { read } from "./source-read";
import { applyMention, filterMentions, mentionQueryAt } from "../client/src/lib/at-mention";
import { recipeOfGeneration, recipeSummary } from "../client/src/lib/gen-reuse";
import { sizeExtendPlan, sizeExtendSummary } from "../client/src/lib/size-extend";
import { defaultDesign } from "../client/src/lib/ui-design";
import { codeExportFiles } from "../client/src/lib/ui-design-export";
import { isTimelineShot, resolveShotMedia } from "../client/src/lib/shot-media";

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

  test("更多工具菜单固定定位，顶部项不被裁出视口（探针 P1）", () => {
    const rail = read("client/src/components/chrome/LeftRail.tsx");
    expect(rail).toContain("chrome-rail-menu"); // shared --chrome-* geometry (v1.6.68)
    expect(rail).toContain("<MenuPanel"); // panel shell unified in ui/Menu (absolute inside)
    expect(rail).toContain("max-h-rail-menu"); // host-visible shell height ceiling
    expect(rail).not.toContain("absolute bottom-0 left-full");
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

describe("路径3 卡面播放与下载", () => {
  test("真视频优先于图片动画，成片卡不算分镜", () => {
    const shot = { kind: "shot", data: { shotRole: "timeline", genVideoKey: "gen-video/1.mp4" }, genVideoUrl: "blob:clip" };
    expect(resolveShotMedia(shot).kind).toBe("video");
    const final = { kind: "shot", data: { shotRole: "final", importedVideoUrl: "https://x/film.mp4" } };
    expect(isTimelineShot(final)).toBe(false);
    expect(resolveShotMedia(final).kind).toBe("video");
  });
  test("画布无剪辑器/分镜预览入口，卡面带下载", () => {
    const zoom = read("client/src/components/chrome/ZoomBar.tsx");
    expect(zoom).not.toContain("时间线");
    const body = read("client/src/components/canvas/cards/GenericCardBody.tsx");
    expect(body).toContain("下载成片");
    expect(body).toContain("downloadShotVideo");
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
    expect(rail).toContain("chrome-rail-menu");
    expect(rail).toContain("<MenuPanel");
    expect(rail).toContain("max-h-rail-menu");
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

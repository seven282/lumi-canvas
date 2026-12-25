// UI design mode: design.json parse/sanitise, component library,
// rubric critique + one-tap fixes, HTML/React/token export.
import { describe, expect, test } from "bun:test";
import { defaultDesign, insertComponent, IOS_FONT_SIZES, IOS_LAYOUT, makeElement, THEME_PRESETS, UI_COMPONENTS } from "../client/src/lib/ui-design";
import { parseDesign, serializeDesign, toSkillDesignJson } from "../client/src/lib/ui-design-io";
import { critiqueDesign } from "../client/src/lib/ui-critique";
import { applyFindingFix, hasEmoji, isIndigoPurple, stripEmojiText, uiContrast } from "../client/src/lib/ui-critique-fix";
import { codeExportFiles, cssColorValue, exportHtml, exportReact, exportTokens } from "../client/src/lib/ui-design-export";
import { dataInSchema } from "../server/src/core";

describe("ui design model", () => {
  test("default design round-trips through serialize/parse", () => {
    const d = defaultDesign("phone", "dark");
    const back = parseDesign(serializeDesign(d));
    expect(back.frame).toEqual({ preset: "phone", w: 390, h: 844 });
    expect(back.elements.length).toBe(d.elements.length);
    expect(back.theme.primary).toBe(d.theme.primary);
  });
  test("crafted design JSON is sanitised, never throws", () => {
    const evil = JSON.stringify({
      name: "x".repeat(500),
      frame: { preset: "phone", w: 99999, h: -5 },
      theme: { primary: "red;position:fixed", bg: "#123456", radius: 999 },
      elements: [
        { type: "button", id: "ok-1", x: 1e9, y: 0, w: 10, h: 10, text: "点我", fill: "url(javascript:1)", color: "primary" },
        { type: "script", text: "alert(1)" },
        { type: "text", id: "ok-1", text: "重复 id" },
        "junk",
      ],
    });
    const d = parseDesign(evil);
    expect(d.name.length).toBeLessThanOrEqual(60);
    expect(d.frame.w).toBeLessThanOrEqual(3000);
    expect(d.theme.primary).toMatch(/^#[0-9a-f]{6}$/);
    expect(d.theme.bg).toBe("#123456");
    expect(d.elements.length).toBe(2);
    expect(d.elements[0]?.fill).toBe("");
    expect(new Set(d.elements.map((e) => e.id)).size).toBe(2);
    expect(parseDesign("not json").elements.length).toBeGreaterThan(0);
    expect(parseDesign(undefined).frame.w).toBe(390);
  });
  test("component library has 30 modules and inserts inside frame width", () => {
    expect(UI_COMPONENTS.length).toBeGreaterThanOrEqual(30);
    let d = defaultDesign("phone", "light");
    for (const c of UI_COMPONENTS) {
      const next = insertComponent(d, c.key, 16);
      expect(next.elements.length).toBeGreaterThan(d.elements.length);
      for (const e of next.elements.slice(d.elements.length)) {
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.x + e.w).toBeLessThanOrEqual(d.frame.w + 1);
      }
      d = defaultDesign("phone", "light");
    }
  });
  test("skill design.json shape: frames/rootIds/nodes consistent", () => {
    const parsed = JSON.parse(toSkillDesignJson(defaultDesign())) as {
      frames: { id: string; width: number }[];
      rootIds: Record<string, string>;
      nodes: Record<string, { parent: string | null; children: string[]; w: number }>;
    };
    const rootId = parsed.rootIds["f-main"];
    expect(rootId).toBeTruthy();
    const root = parsed.nodes[rootId as string];
    expect(root?.parent).toBeNull();
    expect(root?.w).toBe(parsed.frames[0]?.width);
    for (const childId of root?.children ?? []) {
      expect(parsed.nodes[childId]?.parent).toBe(rootId);
    }
  });
});

describe("ui critique + fixes", () => {
  test("flags overflow, small target, low contrast; fixes apply", () => {
    const d = defaultDesign("phone", "dark");
    d.elements = [
      makeElement({ type: "button", name: "小按钮", x: 350, y: 820, w: 80, h: 30, text: "提交", fill: "#222222", color: "#333333" }),
    ];
    const findings = critiqueDesign(d);
    const kinds = findings.map((f) => f.fix);
    expect(kinds).toContain("clamp-inside");
    expect(kinds).toContain("target-size");
    expect(kinds).toContain("contrast");
    let fixed = d;
    for (const f of findings) fixed = applyFindingFix(fixed, f);
    const el = fixed.elements[0];
    expect(el).toBeTruthy();
    expect((el?.x ?? 0) + (el?.w ?? 0)).toBeLessThanOrEqual(390);
    expect(el?.h).toBeGreaterThanOrEqual(44);
    expect(uiContrast(el?.color ?? "#fff", "#222222")).toBeGreaterThanOrEqual(4.5);
  });
  test("clean default design has no high findings", () => {
    const findings = critiqueDesign(defaultDesign("phone", "dark"));
    expect(findings.filter((f) => f.severity === "high")).toEqual([]);
  });
});

describe("ui export", () => {
  test("html escapes text and carries frame size", () => {
    const d = defaultDesign("desktop", "light");
    d.elements = [makeElement({ type: "text", text: "<script>alert(1)</script>", x: 32, y: 32, w: 300, h: 40 })];
    const html = exportHtml(d);
    expect(html).toContain("1440px");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
  test("html export is editable: semantic tags, CSS variables, named classes", () => {
    const d = defaultDesign("phone", "ios-light");
    const html = exportHtml(d);
    expect(html).toContain("<h1");
    expect(html).toContain('type="button"');
    expect(html).toContain('placeholder="搜索"');
    expect(html).toContain("--color-primary: #007aff");
    expect(html).toContain("var(--color-primary)");
    expect(html).toContain("/* text · 大标题 */");
    expect(html).toContain("怎么改");
    expect(html).not.toContain('style="position:absolute');
    // token + theme-matching hex become variables; raw hex stays literal
    expect(cssColorValue(d.theme, "primary", "text")).toBe("var(--color-primary)");
    expect(cssColorValue(d.theme, "#007aff", "text")).toBe("var(--color-primary)");
    expect(cssColorValue(d.theme, "#123456", "text")).toBe("#123456");
  });
  test("react export is semantic with real inner structure, no placeholders", () => {
    const d = defaultDesign("phone", "ios-light");
    d.elements.push(makeElement({ type: "tabs", name: "标签页", x: 16, y: 500, w: 320, h: 49, items: ["推荐", "关注"] }));
    const tsx = exportReact(d);
    expect(tsx).toContain("<h1");
    expect(tsx).toContain("<nav");
    expect(tsx).toContain("推荐");
    expect(tsx).toContain("var(--color-primary)");
    expect(tsx).not.toContain("补内部结构");
  });
  test("html/react export inline real SVG icons, no placeholder glyph", () => {
    const d = defaultDesign("phone", "ios-light");
    d.elements = [
      makeElement({ type: "icon", name: "通知", icon: "bell", color: "primary", x: 16, y: 16, w: 28, h: 28 }),
      makeElement({ type: "icon", name: "未知图标", icon: "no-such-icon", x: 56, y: 16, w: 28, h: 28 }),
      makeElement({ type: "icon", name: "别名图标", icon: "trending-up", x: 96, y: 16, w: 28, h: 28 }),
    ];
    const html = exportHtml(d);
    expect(html).not.toContain("◆");
    expect(html).toContain('data-icon="bell"');
    expect(html).toContain("<svg");
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('viewBox="0 0 24 24"');
    // bell path from the Lucide set the canvas renders
    expect(html).toContain("M10.268 21a2 2 0 0 0 3.464 0");
    // unknown name falls back to star, alias resolves to chart
    expect(html).toContain('data-icon="star"');
    expect(html).toContain('data-icon="chart"');
    const tsx = exportReact(d);
    expect(tsx).not.toContain("◆");
    expect(tsx).toContain('data-icon="bell"');
    expect(tsx).toContain("strokeWidth={1.9}");
    expect(tsx).toContain("M10.268 21a2 2 0 0 0 3.464 0");
  });
  test("bar chart export carries axis labels and bar hierarchy", () => {
    const d = defaultDesign("phone", "ios-light");
    d.elements = [
      makeElement({
        type: "chart", name: "一周步数", chartKind: "bar",
        data: [6200, 7100, 5800, 8300], items: ["周一", "周二", "周三", "周四"],
        x: 16, y: 16, w: 358, h: 120,
      }),
    ];
    const html = exportHtml(d);
    expect(html).toContain("周一");
    expect(html).toContain("周四");
    expect(html).toContain("opacity:0.55");
    expect(html).toContain("border-bottom:1px solid var(--color-border)");
    const tsx = exportReact(d);
    expect(tsx).toContain("周一");
    expect(tsx).toContain("0.55");
  });
  test("chart fill is the series colour, never a solid container block", () => {
    // Regression: AI-generated charts carry fill:"primary"; painting
    // the chart box with it hid same-colour bars in a solid block
    // （健康趋势实心绿块）, on canvas and in export alike.
    const d = defaultDesign("phone", "ios-light");
    d.elements = [
      makeElement({
        type: "chart", name: "一周步数柱状图", chartKind: "bar", fill: "primary",
        data: [6200, 7100, 5800, 8300], items: ["周一", "周二", "周三", "周四"],
        x: 16, y: 16, w: 358, h: 120,
      }),
    ];
    const html = exportHtml(d);
    const containerRule = html.split(".el-1 {")[1]?.split("}")[0] ?? "";
    expect(containerRule).not.toContain("background:");
    // bars still carry the series colour at data heights
    expect(html).toContain("background:var(--color-primary);border-radius:4px 4px 0 0;height:");
    const tsx = exportReact(d);
    expect(tsx).not.toContain('background: "var(--color-primary)", borderRadius: "14px"');
    expect(tsx).toContain('background: "var(--color-primary)", borderRadius: "4px 4px 0 0"');
    // a non-primary fill recolours the series, matching the canvas
    const d2 = defaultDesign("phone", "ios-light");
    d2.elements = [
      makeElement({
        type: "chart", name: "趋势", chartKind: "bar", fill: "success",
        data: [1, 2, 3], items: ["一", "二", "三"], x: 16, y: 16, w: 358, h: 120,
      }),
    ];
    expect(exportHtml(d2)).toContain("background:var(--color-success);border-radius:4px 4px 0 0");
    expect(exportReact(d2)).toContain('background: "var(--color-success)"');
  });
  test("exported comments cannot be broken out of by crafted names", () => {
    const d = defaultDesign("phone", "ios-light");
    d.name = "x --> <script>alert(1)</script>\nimport evil";
    d.elements = [makeElement({ type: "text", name: "y */ </style><script>alert(2)</script>", text: "hi", x: 16, y: 16, w: 200, h: 28 })];
    const html = exportHtml(d);
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("</style><script>");
    const tsx = exportReact(d);
    expect(tsx).not.toContain("\nimport evil");
    expect(tsx).not.toContain("<script>alert");
  });
  test("code package bundles html/react/tokens/design/readme", () => {
    const files = codeExportFiles(defaultDesign(), "健康App首页");
    expect(files.map((f) => f.name)).toEqual(["index.html", "UiScreen.tsx", "tokens.css", "design.json", "README.md"]);
    expect(files[0]?.content).toContain("<!doctype html>");
    expect(JSON.parse(files[3]?.content ?? "{}").frames).toBeTruthy();
    expect(files[4]?.content).toContain("可编辑");
  });
  test("react + tokens export carry theme", () => {
    const d = defaultDesign("phone", "indigo");
    expect(exportReact(d)).toContain("export default function");
    expect(exportReact(d)).toContain("390");
    expect(exportTokens(d)).toContain("--color-primary: #4f46e5");
  });
});

describe("ui design storage bound", () => {
  test("uiDesign field may exceed 4000 but stays bounded; other fields do not", () => {
    expect(dataInSchema.safeParse({ uiDesign: "x".repeat(20000) }).success).toBe(true);
    expect(dataInSchema.safeParse({ uiDesign: "x".repeat(120001) }).success).toBe(false);
    expect(dataInSchema.safeParse({ prompt: "x".repeat(4001) }).success).toBe(false);
  });
});

describe("iOS spec (apple-design / HIG)", () => {
  test("iOS light/dark presets carry semantic colours, 17pt body", () => {
    const light = THEME_PRESETS.find((t) => t.key === "ios-light");
    const dark = THEME_PRESETS.find((t) => t.key === "ios-dark");
    expect(light?.theme.bg).toBe("#f2f2f7");
    expect(light?.theme.surface).toBe("#ffffff");
    expect(light?.theme.fontSize).toBe(17);
    expect(dark?.theme.bg).toBe("#000000");
    expect(dark?.theme.surface).toBe("#1c1c1e");
    // secondary label stays readable on grouped backgrounds
    expect(uiContrast(light?.theme.muted ?? "", "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(uiContrast(dark?.theme.muted ?? "", "#1c1c1e")).toBeGreaterThanOrEqual(4.5);
  });
  test("default phone design is an iOS large-title page with tab bar, HIG-clean", () => {
    const d = defaultDesign();
    expect(d.theme.bg).toBe("#f2f2f7");
    const title = d.elements.find((e) => e.name === "大标题");
    expect(title?.fontSize).toBe(34);
    expect(title?.y).toBeGreaterThanOrEqual(IOS_LAYOUT.safeTop);
    const tabBar = d.elements.find((e) => e.name === "标签栏底");
    expect(tabBar?.y).toBe(d.frame.h - IOS_LAYOUT.tabBarTotalH);
    expect(critiqueDesign(d)).toEqual([]);
    expect(critiqueDesign(defaultDesign("phone", "ios-dark"))).toEqual([]);
  });
  test("iOS components exist and insert in-frame", () => {
    const ios = UI_COMPONENTS.filter((c) => c.group === "iOS");
    expect(ios.length).toBeGreaterThanOrEqual(7);
    for (const c of ios) {
      const d = insertComponent(defaultDesign(), c.key, 16);
      for (const e of d.elements) {
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.x + e.w).toBeLessThanOrEqual(d.frame.w + 1);
      }
    }
    // inserting a module must not cover the tab bar
    const auto = insertComponent(defaultDesign(), "ios-grouped-list");
    const added = auto.elements.slice(defaultDesign().elements.length);
    for (const e of added) expect(e.y + e.h).toBeLessThanOrEqual(844 - IOS_LAYOUT.tabBarTotalH);
    const list = insertComponent(defaultDesign(), "ios-grouped-list", 16);
    const toggle = list.elements.find((e) => e.type === "toggle");
    expect(toggle?.w).toBe(51);
    expect(toggle?.h).toBe(31);
  });
  test("HIG critique: safe area, type scale, tab count, primary uniqueness + fixes", () => {
    const d = defaultDesign();
    d.elements = [
      makeElement({ type: "button", name: "顶部按钮", x: 16, y: 20, w: 160, h: 50, text: "点我" }),
      makeElement({ type: "button", name: "第二个主按钮", x: 16, y: 200, w: 160, h: 50, text: "也点我" }),
      makeElement({ type: "text", name: "怪字号", x: 16, y: 300, w: 200, h: 24, text: "正文", fontSize: 14 }),
      makeElement({ type: "tabs", name: "太多标签", x: 16, y: 400, w: 358, h: 49, items: ["1", "2", "3", "4", "5", "6"] }),
    ];
    const findings = critiqueDesign(d);
    const fixes = findings.map((f) => f.fix);
    expect(fixes).toContain("safe-area");
    expect(fixes).toContain("type-scale");
    expect(findings.some((f) => f.title.includes("标签太多"))).toBe(true);
    expect(findings.some((f) => f.title.includes("主按钮不唯一"))).toBe(true);
    let fixed = d;
    for (const f of findings) fixed = applyFindingFix(fixed, f);
    const top = fixed.elements.find((e) => e.name === "顶部按钮");
    expect(top?.y).toBeGreaterThanOrEqual(IOS_LAYOUT.safeTop);
    const text = fixed.elements.find((e) => e.name === "怪字号");
    expect(IOS_FONT_SIZES).toContain(text?.fontSize ?? 0);
  });
  test("tokens export carries iOS semantic colours + type scale", () => {
    const tokens = exportTokens(defaultDesign());
    expect(tokens).toContain("--color-system-grouped-background: #f2f2f7");
    expect(tokens).toContain("--color-secondary-label:");
    expect(tokens).toContain("--font-largeTitle: 34px");
    expect(tokens).toContain("--font-body: 17px");
    expect(tokens).toContain("--touch-target: 44px");
    expect(tokens).toContain("--safe-area-top: 59px");
  });
});

describe("anti-slop rubric （去 AI 味）", () => {
  test("emoji / indigo detection helpers", () => {
    expect(hasEmoji("🚀 快速开始")).toBe(true);
    expect(hasEmoji("★★★★☆ 4.8")).toBe(false);
    expect(stripEmojiText("🔥 热门推荐")).toBe("热门推荐");
    expect(isIndigoPurple("#4f46e5")).toBe(true);
    expect(isIndigoPurple("#8b5cf6")).toBe(true);
    expect(isIndigoPurple("#007aff")).toBe(false);
    expect(isIndigoPurple("#34c759")).toBe(false);
    expect(isIndigoPurple("#cc4e02")).toBe(false);
  });
  test("slop design is flagged per trope and one-tap fixes clean it", () => {
    const d = defaultDesign("phone", "ios-light");
    d.theme = { ...d.theme, primary: "#6366f1", radius: 28 };
    d.elements = [
      makeElement({ type: "text", name: "眉题", x: 16, y: 68, w: 200, h: 16, text: "FEATURES", fontSize: 12 }),
      makeElement({ type: "text", name: "标题", x: 16, y: 92, w: 358, h: 41, text: "🚀 极致体验，行业领先", fontSize: 28, weight: 700 }),
      makeElement({ type: "text", name: "指标一", x: 16, y: 148, w: 160, h: 28, text: "8,432 步", fontSize: 20, weight: 700 }),
      makeElement({ type: "text", name: "指标二", x: 16, y: 184, w: 160, h: 28, text: "8,432 步", fontSize: 17 }),
      makeElement({ type: "card", name: "功能卡1", x: 16, y: 232, w: 110, h: 120, text: "功能一\n说明" }),
      makeElement({ type: "card", name: "功能卡2", x: 140, y: 232, w: 110, h: 120, text: "功能二\n说明" }),
      makeElement({ type: "card", name: "功能卡3", x: 264, y: 232, w: 110, h: 120, text: "功能三\n说明" }),
      makeElement({ type: "badge", name: "徽章1", x: 16, y: 372, w: 64, h: 26, text: "新" }),
      makeElement({ type: "badge", name: "徽章2", x: 92, y: 372, w: 64, h: 26, text: "热" }),
      makeElement({ type: "badge", name: "徽章3", x: 168, y: 372, w: 64, h: 26, text: "荐" }),
      makeElement({ type: "badge", name: "徽章4", x: 244, y: 372, w: 64, h: 26, text: "限时" }),
      makeElement({ type: "text", name: "虚荣指标", x: 16, y: 420, w: 358, h: 24, text: "99.9% 好评，10x 更快", fontSize: 15 }),
    ];
    const findings = critiqueDesign(d);
    const slop = findings.filter((f) => f.category === "slop");
    const fixes = slop.map((f) => f.fix);
    expect(fixes).toContain("strip-emoji");
    expect(fixes).toContain("de-purple");
    expect(fixes).toContain("break-card-grid");
    expect(fixes).toContain("strip-copy");
    expect(fixes).toContain("sentence-case");
    expect(fixes).toContain("trim-badges");
    expect(fixes).toContain("dedupe-metric");
    expect(fixes).toContain("restrain-radius");
    // apply fixes the way the editor does: re-critique after each
    let fixed = d;
    for (let round = 0; round < 16; round += 1) {
      const next = critiqueDesign(fixed).find((f) => f.category === "slop" && f.fix);
      if (!next) break;
      fixed = applyFindingFix(fixed, next);
    }
    const rest = critiqueDesign(fixed).filter((f) => f.category === "slop");
    expect(rest).toEqual([]);
    expect(fixed.theme.primary).toBe("#007aff");
    expect(fixed.theme.radius).toBeLessThanOrEqual(12);
    expect(fixed.elements.some((e) => hasEmoji(e.text))).toBe(false);
    expect(fixed.elements.filter((e) => e.type === "badge").length).toBe(2);
    expect(fixed.elements.filter((e) => e.text.includes("8,432")).length).toBe(1);
    const cards = fixed.elements.filter((e) => e.type === "card");
    expect(cards.every((c) => c.w === 358)).toBe(true);
    expect(new Set(cards.map((c) => c.y)).size).toBe(3);
  });
  test("clean iOS design has no slop findings either", () => {
    expect(critiqueDesign(defaultDesign()).filter((f) => f.category === "slop")).toEqual([]);
    expect(critiqueDesign(defaultDesign("phone", "ios-dark")).filter((f) => f.category === "slop")).toEqual([]);
  });
  test("spacing token: editable, clamped on parse, exported as scale", () => {
    const d = defaultDesign();
    expect(d.theme.space).toBe(8);
    d.theme = { ...d.theme, space: 10 };
    const tokens = exportTokens(d);
    expect(tokens).toContain("--space-unit: 10px");
    expect(tokens).toContain("--space-md: 20px");
    expect(tokens).toContain("--space-2xl: 60px");
    const parsed = JSON.parse(toSkillDesignJson(d)) as { theme: { space: Record<string, number> } };
    expect(parsed.theme.space.md).toBe(20);
    const back = parseDesign(serializeDesign(d));
    expect(back.theme.space).toBe(10);
    const evil = parseDesign(JSON.stringify({ theme: { space: 9999 }, elements: [] }));
    expect(evil.theme.space).toBeLessThanOrEqual(16);
    // old designs without the field get the 8pt default
    const legacy = parseDesign(JSON.stringify({ theme: { primary: "#007aff" }, elements: [] }));
    expect(legacy.theme.space).toBe(8);
  });
});

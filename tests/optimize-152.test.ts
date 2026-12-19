// v1.5.2 unified scrollbars: one thin floating thumb for every
// scroll region (menus / dialogs / panels / asset drawer /
// horizontal strips), hover widens + deepens, no arrow buttons,
// touch devices hide the bar, scroll-edge fade driven by the
// element's own scroll timeline. Root cause fixed here: the old
// base.css set scrollbar-width/color alongside
// ::-webkit-scrollbar, which makes Chrome ignore the pseudo
// elements and fall back to the native Windows bar with arrows.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) return tsxFiles(rel);
    return name.endsWith(".tsx") ? [rel] : [];
  });
}

describe("统一滚动条", () => {
  test("标准属性只给 Firefox，Chrome 走 webkit 伪元素（根源修复）", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toContain("@supports not selector(::-webkit-scrollbar)");
    const firefox = base.slice(
      base.indexOf("@supports not selector(::-webkit-scrollbar)"),
    );
    expect(firefox).toContain("scrollbar-width: thin");
    expect(firefox).toContain(
      "scrollbar-color: var(--scroll-thumb) transparent",
    );
    // Outside the Firefox block + touch-hide block, no standard
    // pair may sit next to the webkit rules again.
    const before = base.slice(
      0,
      base.indexOf("@supports not selector(::-webkit-scrollbar)"),
    );
    expect(before).not.toContain("scrollbar-width:");
    expect(before).not.toContain("scrollbar-color:");
  });

  test("10px 可抓 / 6px 可见、圆角、透明轨道、无箭头、最小拇指", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toMatch(/\*::-webkit-scrollbar \{\s*width: 10px;\s*height: 10px;/);
    expect(base).toContain("*::-webkit-scrollbar-track");
    expect(base).toContain("*::-webkit-scrollbar-corner");
    expect(base).toMatch(
      /\*::-webkit-scrollbar-button \{\s*display: none;/,
    );
    expect(base).toContain("background: var(--scroll-thumb)");
    expect(base).toContain("background-clip: padding-box");
    expect(base).toContain("border: 2px solid transparent");
    expect(base).toContain("border-radius: 999px");
    expect(base).toContain("min-height: 36px");
    expect(base).toContain("min-width: 36px");
  });

  test("悬停变宽加深、按压再加深（仅精确指针）", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toContain("@media (hover: hover) and (pointer: fine)");
    expect(base).toContain("*::-webkit-scrollbar-thumb:hover");
    expect(base).toContain("background: var(--scroll-thumb-hover)");
    expect(base).toContain("*::-webkit-scrollbar-thumb:active");
    expect(base).toContain("background: var(--scroll-thumb-active)");
    // Hover thumb is 8px visible: 1px border inside the 10px strip.
    const hover = base.slice(base.indexOf("thumb:hover"));
    expect(hover.slice(0, 200)).toContain("border-width: 1px");
  });

  test("滚动条令牌四套主题齐全，深色条在深色 chrome 上仍可见", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const name of [
      "--scroll-thumb:",
      "--scroll-thumb-hover:",
      "--scroll-thumb-active:",
    ]) {
      expect(tokens.match(new RegExp(name, "g"))?.length).toBe(4);
    }
    expect(tokens).toContain("--scroll-thumb: rgba(20, 20, 25, 0.22)");
    expect(tokens).toContain("--scroll-thumb: rgba(255, 255, 255, 0.22)");
    const components = read("client/src/styles/components.css");
    expect(components).toMatch(
      /\.dark-bar,\s*\.dark-menu \{\s*--scroll-thumb: rgba\(255, 255, 255, 0\.28\)/,
    );
  });

  test("触屏隐藏滚动条保留滑动，菜单/弹窗滚动不链到画布", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toContain("@media (hover: none) and (pointer: coarse)");
    const touch = base.slice(
      base.indexOf("@media (hover: none) and (pointer: coarse)"),
    );
    expect(touch).toContain("scrollbar-width: none");
    expect(touch).toContain("display: none");
    expect(base).toContain("overscroll-behavior: contain");
    expect(base).toContain('[role="dialog"]');
  });

  test("边缘渐隐由滚动时间线驱动，不滚/到底不淡、无支持不淡", () => {
    const components = read("client/src/styles/components.css");
    expect(components).toContain("@property --scroll-fade-top");
    expect(components).toContain("@property --scroll-fade-bottom");
    expect(components).toContain("@property --scroll-fade-left");
    expect(components).toContain("@property --scroll-fade-right");
    expect(components).toContain("@supports (animation-timeline: scroll())");
    expect(components).toContain("animation-timeline: scroll(self block)");
    expect(components).toContain("animation-timeline: scroll(self inline)");
    // Fade depths start at 0, so unsupported engines show no fade.
    expect(components).toMatch(
      /@property --scroll-fade-bottom \{[^}]*initial-value: 0px/,
    );
    // Expanded mask keeps the glass shadow from being clipped.
    expect(components).toContain("mask-clip: no-clip");
    expect(components).toContain("calc(100% + 96px)");
  });

  test("可滚菜单入场动画与渐隐共存，减少动态时只留渐隐", () => {
    const components = read("client/src/styles/components.css");
    for (const cls of ["menu-in", "menu-up-in", "menu-out", "banner-in"]) {
      expect(components).toContain(`.scroll-fade-y.${cls}`);
    }
    expect(components).toContain(
      "animation-timeline: auto, scroll(self block), scroll(self block)",
    );
    const reduced = components.slice(
      components.indexOf("@media (prefers-reduced-motion: reduce)", components.indexOf(".scroll-fade-y.banner-in")),
    );
    expect(reduced).toContain(".scroll-fade-y.menu-in");
    expect(reduced).toContain(".scroll-fade-y.banner-in");
  });

  test("主要滚动面全部接入渐隐：菜单/面板/资产/看板/横向条", () => {
    const sites: [string, string][] = [
      ["client/src/components/chrome/TopBarMoreMenu.tsx", "menu-panel scroll-fade-y"],
      ["client/src/components/chrome/TopBarExportMenu.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/ContextMenu.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/LeftRail.tsx", "scroll-fade-y"],
      ["client/src/components/panels/BoardMenu.tsx", "scroll-fade-y"],
      ["client/src/components/panels/Inspector.tsx", "scroll-fade-y"],
      ["client/src/components/panels/AssetPanels.tsx", "scroll-fade-y"],
      ["client/src/components/panels/LayersPanel.tsx", "scroll-fade-y"],
      ["client/src/components/panels/LibraryPanel.tsx", "scroll-fade-y"],
      ["client/src/components/panels/AiPanels.tsx", "scroll-fade-y"],
      ["client/src/components/panels/GlobalSearch.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/KanbanBoard.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/GanttBoard.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/CalendarBoard.tsx", "scroll-fade-y"],
      ["client/src/components/panels/TimelinePanel.tsx", "scroll-fade-x"],
      ["client/src/components/panels/AiChatComposer.tsx", "scroll-fade-x"],
      ["client/src/components/panels/ChatTemplateLibrary.tsx", "scroll-fade-x"],
      ["client/src/components/canvas/cards/CardTopBar.tsx", "scroll-fade-x"],
      ["client/src/components/chrome/MultiSelectBar.tsx", "scroll-fade-x"],
    ];
    for (const [file, cls] of sites) {
      expect(read(file), file).toContain(cls);
    }
    // Coverage floor: fade is the norm, not a one-off.
    const all = tsxFiles("client/src")
      .map((f) => read(f))
      .join("\n");
    expect(all.match(/scroll-fade-y/g)?.length).toBeGreaterThanOrEqual(35);
    expect(all.match(/scroll-fade-x/g)?.length).toBeGreaterThanOrEqual(10);
  });

  test("横向条统一无条+渐隐，不再露原生横条", () => {
    for (const file of tsxFiles("client/src")) {
      const src = read(file);
      for (const line of src.split("\n")) {
        if (line.includes("overflow-x-auto")) {
          expect(line, `${file}: ${line.trim()}`).toContain("no-scrollbar");
          expect(line, `${file}: ${line.trim()}`).toContain("scroll-fade-x");
        }
      }
    }
  });

  test("包体积预算钉死本轮实测后的值", () => {
    expect(read("scripts/check-bundle.mjs")).toContain(
      "const BUDGET = { js: 1_610_000, css: 92_000, total: 1_702_000 };",
    );
  });

  test("全站不再散落自写滚动条样式（只剩 base/components）", () => {
    for (const file of tsxFiles("client/src")) {
      const src = read(file);
      expect(src, file).not.toContain("scrollbarWidth");
      expect(src, file).not.toContain("scrollbarColor");
      expect(src, file).not.toContain("::-webkit-scrollbar");
    }
    for (const css of ["chrome.css", "motion.css", "tokens.css"]) {
      expect(read(`client/src/styles/${css}`), css).not.toContain(
        "::-webkit-scrollbar",
      );
    }
  });
});

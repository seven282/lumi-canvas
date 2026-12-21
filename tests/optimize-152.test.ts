// v1.5.2 scroll system, v1.6.19 spec: scrollbars hidden
// globally on every scroll region (menus / dialogs / panels /
// asset drawer / horizontal strips), desktop and touch alike;
// scrolling itself untouched, scroll-edge fade driven by the
// element's own scroll timeline is the affordance. The v1.5.2
// thin floating thumb + --scroll-thumb tokens were removed.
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

describe("全局隐藏滚动条", () => {
  test("base.css 一条全局规则隐藏所有滚动条（各引擎覆盖）", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toMatch(
      /\* \{\s*scrollbar-width: none;\s*-ms-overflow-style: none;\s*\}/,
    );
    expect(base).toMatch(
      /\*::-webkit-scrollbar \{\s*display: none;\s*width: 0;\s*height: 0;\s*\}/,
    );
  });

  test("旧细拇指样式与令牌全部移除，不留半套", () => {
    const base = read("client/src/styles/base.css");
    expect(base).not.toContain("scrollbar-thumb");
    expect(base).not.toContain("scrollbar-track");
    expect(base).not.toContain("scrollbar-width: thin");
    expect(base).not.toContain("--scroll-thumb");
    const tokens = read("client/src/styles/tokens.css");
    expect(tokens).not.toContain("--scroll-thumb");
    const components = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(components).not.toContain("--scroll-thumb");
  });

  test("隐藏只藏条不藏滚动：菜单/弹窗滚动不链到画布", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toContain("overscroll-behavior: contain");
    expect(base).toContain('[role="dialog"]');
    // No overflow suppression on scroll regions snuck in with
    // the hidden bars; only the document itself is locked
    // (canvas app — focusing a bottom sheet must not scroll
    // the shell and clip the top bar / banners).
    expect(base).toContain("html, body { overflow: hidden; }");
    expect(base.match(/overflow: hidden/g)).toHaveLength(1);
  });

  test("边缘渐隐由滚动时间线驱动，不滚/到底不淡、无支持不淡", () => {
    const components = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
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
    const components = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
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
      ["client/src/components/chrome/TopBarMoreMenu.tsx", "<MenuPanel"], // scroll fade via MenuPanel scroll prop
      ["client/src/components/chrome/TopBarExportMenu.tsx", "<MenuPanel"], // scroll fade via MenuPanel scroll prop
      ["client/src/components/chrome/ContextMenu.tsx", "<MenuPanel"], // scroll fade via MenuPanel scroll prop
      ["client/src/components/chrome/LeftRail.tsx", "<MenuPanel"], // scroll fade via MenuPanel scroll prop
      ["client/src/components/panels/BoardMenu.tsx", "<MenuPanel"], // scroll fade via MenuPanel scroll prop
      ["client/src/components/panels/Inspector.tsx", "scroll-fade-y"],
      ["client/src/components/panels/AssetPanels.tsx", "scroll-fade-y"],
      ["client/src/components/panels/LayersPanel.tsx", "scroll-fade-y"],
      ["client/src/components/panels/LibraryPanel.tsx", "scroll-fade-y"],
      ["client/src/components/panels/AiPanels.tsx", "scroll-fade-y"],
      ["client/src/components/panels/GlobalSearch.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/KanbanBoard.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/GanttBoard.tsx", "scroll-fade-y"],
      ["client/src/components/chrome/CalendarBoard.tsx", "scroll-fade-y"],
      ["client/src/components/panels/TimelinePanel.tsx", "ScrollRow"],
      // v1.6.21: every horizontal strip fades via the one
      // ScrollRow; no site writes the fade itself any more.
      ["client/src/components/panels/AiChatComposer.tsx", "ScrollRow"],
      ["client/src/components/panels/ChatTemplateLibrary.tsx", "ScrollRow"],
      ["client/src/components/ui/ScrollRow.tsx", "scroll-fade-x"],
      ["client/src/components/canvas/cards/CardTopBar.tsx", "ScrollRow"],
      ["client/src/components/chrome/MultiSelectBar.tsx", "ScrollRow"],
    ];
    for (const [file, cls] of sites) {
      expect(read(file), file).toContain(cls);
    }
    // Coverage floor: fade is the norm, not a one-off.
    const all = tsxFiles("client/src")
      .map((f) => read(f))
      .join("\n");
    // 33 since MenuPanel centralised menu scroll fades (one
    // scroll-fade-y in ui/Menu serves every menu panel).
    expect(all.match(/scroll-fade-y/g)?.length).toBeGreaterThanOrEqual(33);
    // 1 since v1.6.21: all nine horizontal strips share
    // ScrollRow's one fade instead of writing it per site.
    expect(all.match(/scroll-fade-x/g)?.length).toBe(1);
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
      "const BUDGET = { js: 1_500_000, css: 102_000, total: 1_598_000 };",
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

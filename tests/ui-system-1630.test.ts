// v1.6.30 UI system completion: spacing walks the 4pt scale,
// layers and motion are named token scales, static inline
// styles live in component classes (inline = dynamic values
// only), and the 8-state feedback system is pinned at the
// primitive level. scripts/check-tokens.mjs is the gate;
// these tests pin the scales and the audit findings.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CANVAS_Z, DUR_MS } from "../client/src/lib/tokens";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const walk = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );
const components = walk("client/src/components").filter((f) =>
  f.endsWith(".tsx"),
);

describe("UI 系统补齐 v1.6.30", () => {
  test("间距：任意 px 类清零，走 4pt 阶梯，平台几何进组件规格", () => {
    for (const file of components) {
      const src = read(file);
      expect(src).not.toMatch(/\b[a-z-]+-\[-?\d+(?:\.\d+)?px\]/);
    }
    // Panel widths / chrome offsets are spacing steps now.
    expect(read("client/src/components/panels/AssetPanels.tsx")).toContain(
      "sm:w-85",
    );
    // v1.6.68: rail position/ceiling live in the shared
    // --chrome-* geometry (styles/chrome.css), not utilities.
    expect(read("client/src/components/chrome/LeftRail.tsx")).toContain(
      "tool-rail",
    );
    expect(read("client/src/styles/chrome.css")).toContain(
      "max-height: calc(100% - var(--chrome-content-top)",
    );
    // iOS switch/checkbox geometry: one spec, not arbitrary classes.
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    for (const spec of [
      ".ui-switch-track",
      "width: 51px",
      "height: 31px",
      ".ui-switch-knob",
      ".ui-check-box",
      "border-width: 1.5px",
      ".ui-radio-dot",
    ])
      expect(css).toContain(spec);
    expect(read("client/src/components/ui/Toggles.tsx")).toContain(
      "ui-switch-track",
    );
    // Nested-radius rule: rail outer = inner row radius + padding.
    expect(read("client/src/components/chrome/LeftRail.tsx")).toContain(
      "rounded-card",
    );
    expect(read("client/src/styles/tokens.css")).toContain(
      "--radius-micro: 4px",
    );
  });

  test("层级：命名令牌阶梯，裸数字清零，画布世界单独成带", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const decl of [
      "--z-raised: 10",
      "--z-sticky: 20",
      "--z-rail: 30",
      "--z-banner: 35",
      "--z-panel: 40",
      "--z-menu: 55", // #404 menu above dialog
      "--z-dialog-nested: 56",
      "--z-dialog: 50",
      "--z-toast: 60",
      "--z-stage: 70",
      "--z-tooltip: 200",
    ])
      expect(tokens).toContain(decl);
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    for (const util of [
      "@utility z-panel",
      "@utility z-menu",
      "@utility z-dialog",
      "@utility z-toast",
      "@utility z-stage",
    ])
      expect(css).toContain(util);
    for (const file of components) {
      const src = read(file);
      expect(src).not.toMatch(/\bz-(?:\d+|\[\d+\])\b/);
      expect(src).not.toMatch(/zIndex:\s*\d+/);
    }
    for (const name of ["base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css"])
      expect(read(`client/src/styles/${name}`)).not.toMatch(/z-index:\s*\d+/);
    // Canvas-world bands stay ordered above any card count.
    expect(CANVAS_Z.guide).toBeLessThan(CANVAS_Z.edge);
    expect(CANVAS_Z.edge).toBeLessThan(CANVAS_Z.multiBar);
    expect(CANVAS_Z.multiBar).toBeLessThan(CANVAS_Z.overlay);
    expect(CANVAS_Z.overlay).toBeLessThan(CANVAS_Z.overlayTop);
    expect(CANVAS_Z.overlayTop).toBeLessThan(CANVAS_Z.selection);
    expect(
      read("client/src/components/chrome/CanvasWorld.tsx"),
    ).toContain("CANVAS_Z.overlay");
  });

  test("动效：120/220/320 + exit，样式层与组件层无裸时长", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const decl of [
      "--dur-micro: 120ms",
      "--dur-standard: 220ms",
      "--dur-panel: 320ms",
      "--dur-exit: 180ms",
      "--ease-standard: cubic-bezier(0.2, 0, 0, 1)",
      "--ease-enter:",
      "--ease-exit:",
    ])
      expect(tokens).toContain(decl);
    expect(DUR_MS).toEqual({
      micro: 120,
      standard: 220,
      panel: 320,
      exit: 180,
    });
    for (const name of ["base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css"]) {
      const bare = read(`client/src/styles/${name}`).replace(
        /\/\*[\s\S]*?\*\//g,
        "",
      );
      expect(bare).not.toMatch(/\b\d+(?:\.\d+)?(?:ms|s)\b/);
    }
    for (const file of components) {
      const src = read(file);
      expect(src).not.toMatch(/\bduration-\d+\b/);
      expect(src).not.toMatch(
        /(?<![\w.-])transition(?:-[a-z]+)?(?=[\s"`])/,
      );
    }
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    for (const util of ["@utility trans ", "@utility dur-panel"])
      expect(css).toContain(util);
    // Reduced motion kills class transitions too.
    expect(read("client/src/styles/motion.css")).toContain(
      "prefers-reduced-motion",
    );
    expect(read("client/src/styles/motion.css")).toContain(".trans,");
  });

  test("内联样式：静态进组件类，只剩动态值且有棘轮", () => {
    let inline = 0;
    for (const file of components) {
      const src = read(file);
      inline += (src.match(/style=\{\{/g) ?? []).length;
      expect(src).not.toMatch(
        /style=\{\{\s*(?:transformOrigin|touchAction|minHeight):\s*(?:"[^"]*"|0)\s*\}\}/,
      );
      expect(src).not.toMatch(
        /style=\{\{\s*background:\s*"(?:var\(--[\w-]+\)|rgba?\([^"]*\))"\s*\}\}/,
      );
      expect(src).not.toMatch(/\bshadow-\[/);
      expect(src).not.toMatch(/\bbg-\[rgba?\(/);
    }
    // v1.6.30: 224 -> 182 in components; gate ratchet mirrors this.
    expect(inline).toBeLessThanOrEqual(182);
    expect(read("scripts/check-tokens.mjs")).toContain(
      "INLINE_STYLE_MAX = 168",
    );
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    for (const spec of [".img-blur-placeholder", ".checkerboard", ".dot-grid-22"])
      expect(css).toContain(spec);
  });

  test("8 状态：焦点环/按压/禁用/加载/错误在原语层齐全", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain(":focus-visible, .swatch-color-input:focus-within {");
    expect(css).toContain("outline: 2px solid var(--accent)");
    expect(css).toContain("button:disabled");
    expect(css).toContain('[aria-busy="true"]');
    expect(css).toContain('input[aria-invalid="true"]');
    expect(css).toContain("@media (hover: hover)");
    const motion = read("client/src/styles/motion.css");
    expect(motion).toContain("button:active:not(:disabled)");
    expect(motion).toContain("scale(0.97)");
    // Centred floating buttons keep centring while pressed.
    expect(motion).toContain("button.center-y:active");
    // Inputs that suppress the outline show border + soft ring.
    expect(motion).toContain("input:focus");
    expect(motion).toContain("box-shadow: 0 0 0 3px var(--accent-soft)");
    // Coarse-pointer 44px targets (HIG) stay in chrome.css.
    const chrome = read("client/src/styles/chrome.css");
    expect(chrome).toContain("@media (pointer: coarse)");
    expect(chrome).toContain("min-height: var(--touch)");
    // Icon-only controls carry accessible names (audit sample:
    // the count stays in the hundreds, never near zero).
    let aria = 0;
    for (const file of components)
      aria += (read(file).match(/aria-label/g) ?? []).length;
    expect(aria).toBeGreaterThan(800);
  });

  test("对比度：正文/次要/强调色在浅深表面均过 AA", () => {
    const lum = (hex: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) =>
        parseInt(hex.slice(i, i + 2), 16),
      );
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
    };
    // Light: text/dim/accent on white surface.
    expect(ratio("#17171a", "#ffffff")).toBeGreaterThan(7);
    expect(ratio("#5f5f69", "#ffffff")).toBeGreaterThan(4.5);
    expect(ratio("#b54502", "#ffffff")).toBeGreaterThan(4.5);
    // Dark (forced theme): text/dim on charcoal surface.
    expect(ratio("#f4f4f6", "#1e1e23")).toBeGreaterThan(7);
    expect(ratio("#a6a6b0", "#1e1e23")).toBeGreaterThan(4.5);
    // Token values pinned so a palette tweak re-runs this check.
    const tokens = read("client/src/styles/tokens.css");
    expect(tokens).toContain("--dim: #5f5f69");
    expect(tokens).toContain("--accent: #b54502");
  });
});

// Independent transform properties (Tailwind v4 translate /
// rotate utilities) compose with classic transform in modern
// browsers, so the older-WebView transform fallbacks in base.css
// must also switch the independent property off — otherwise
// centred icons offset twice and chevrons spin 360deg. Glass
// blur / scroll-fade masks must yield on coarse pointers and in
// smooth mode (chrome.css), where they cost a re-blur per frame.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("translate/rotate 独立属性兼容覆盖", () => {
  const base = read("client/src/styles/base.css");

  test("translate 覆盖关独立属性，只剩 transform 一份偏移", () => {
    expect(base).toMatch(
      /\.-translate-x-1\\\/2 \{\s*translate: none;\s*transform: translateX\(-50%\);/,
    );
    expect(base).toMatch(
      /\.-translate-y-1\\\/2 \{\s*translate: none;\s*transform: translateY\(-50%\);/,
    );
  });

  test("rotate-45/180 补 transform 回退并关独立属性", () => {
    expect(base).toMatch(
      /\.rotate-45 \{\s*rotate: none;\s*transform: rotate\(45deg\);/,
    );
    expect(base).toMatch(
      /\.rotate-180 \{\s*rotate: none;\s*transform: rotate\(180deg\);/,
    );
  });
});

describe("毛玻璃/滚动遮罩移动端与流畅模式降级", () => {
  const chrome = read("client/src/styles/glass.css");

  test("coarse 指针与 data-smooth 都关 backdrop blur 与 fade mask", () => {
    expect(chrome).toContain("@media (pointer: coarse)");
    expect(chrome).toContain('html[data-smooth="1"] .glass-panel');
    expect(chrome).toContain('html[data-smooth="1"] .dark-menu');
    expect(chrome).toContain("backdrop-filter: none");
    expect(chrome).toContain("mask-image: none");
  });

  test("smoothMode 镜像到 html dataset 供 CSS 使用", () => {
    const ui = read("client/src/hooks/useCanvasUiState.ts");
    expect(ui).toContain('document.documentElement.dataset.smooth = smoothMode ? "1" : "0"');
  });
});

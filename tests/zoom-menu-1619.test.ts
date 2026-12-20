// v1.6.19 zoom bar: +/- buttons removed (wheel / pinch /
// keyboard zoom instead, Figma-style); the percentage itself
// opens a menu — 适应全部 / 100% / 50% / 200% — under the one
// menu dismissal spec (outside tap / Esc / trigger toggle).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("底栏比例菜单（无 +/-）", () => {
  test("ZoomBar 不再有放大/缩小按钮与图标", () => {
    const zoom = read("client/src/components/chrome/ZoomBar.tsx");
    expect(zoom).not.toContain('aria-label="缩小"');
    expect(zoom).not.toContain('aria-label="放大"');
    expect(zoom).not.toContain("Minus");
    expect(zoom).not.toContain("Plus");
    expect(zoom).not.toContain("zoomStep(1.25)");
    expect(zoom).not.toContain("zoomStep(1 / 1.25)");
  });

  test("比例数字是菜单触发器，菜单含适应全部与三档比例", () => {
    const zoom = read("client/src/components/chrome/ZoomBar.tsx");
    expect(zoom).toContain("打开缩放菜单");
    expect(zoom).toContain('aria-haspopup="menu"');
    expect(zoom).toContain("aria-expanded={showZoomMenu}");
    expect(zoom).toContain('aria-label="缩放菜单"');
    expect(zoom).toContain("适应全部");
    expect(zoom).toContain("[1, 0.5, 2].map");
    expect(zoom).toContain("zoomStep(target / viewport.k)");
    // Current scale gets the check mark.
    expect(zoom).toContain("Math.round(viewport.k * 100) === target * 100");
  });

  test("缩放菜单接入统一关闭规范，滚轮与键盘缩放不变", () => {
    const ui = read("client/src/hooks/useCanvasUiState.ts");
    expect(ui).toContain('if (except !== "zoom") setShowZoomMenu(false);');
    const zoomHook = read("client/src/hooks/useCanvasZoom.ts");
    expect(zoomHook).toContain('el.addEventListener("wheel"');
    const keys = read("client/src/hooks/useKeyboardShortcuts.ts");
    expect(keys).toContain("zoomStep(1.25)");
    expect(keys).toContain("zoomStep(1 / 1.25)");
  });
});

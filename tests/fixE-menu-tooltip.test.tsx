// MenuPanel shell + touch long-press tooltip (review round:
// hand-assembled menu panels, native title unreachable on
// touch). Behaviour-level: render the panel, check the pure
// long-press predicate.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MenuPanel } from "../client/src/components/ui/Menu";
import {
  shouldShowLongPressTooltip,
  TOOLTIP_LONG_PRESS_MS,
} from "../client/src/lib/tooltip";

describe("MenuPanel 统一面板壳", () => {
  test("glass 默认：glass-panel + menu-panel + z-menu + menu-in", () => {
    const html = renderToString(
      <MenuPanel role="menu" aria-label="测试菜单" className="left-0 top-full">
        内容
      </MenuPanel>,
    );
    expect(html).toContain("glass-panel menu-panel");
    expect(html).toContain("z-menu");
    expect(html).toContain("menu-in");
    expect(html).toContain("left-0 top-full");
    expect(html).toContain('role="menu"');
  });

  test("dark + rail + flipUp + wide + scroll 组合", () => {
    const html = renderToString(
      <MenuPanel tone="dark" layer="rail" flipUp wide scroll>
        内容
      </MenuPanel>,
    );
    expect(html).toContain("dark-menu menu-panel menu-panel-wide");
    expect(html).toContain("scroll-fade-y");
    expect(html).toContain("z-rail");
    expect(html).toContain("menu-up-in");
  });

  test("leaving 播放 menu-out 且优先于 flipUp", () => {
    const html = renderToString(
      <MenuPanel leaving flipUp>
        内容
      </MenuPanel>,
    );
    expect(html).toContain("menu-out leaving");
    expect(html).not.toContain("menu-up-in");
  });
});

describe("触摸长按 tooltip", () => {
  test("仅 touch 且偏好开启时触发", () => {
    expect(
      shouldShowLongPressTooltip({ enabled: true, pointerType: "touch" }),
    ).toBe(true);
    expect(
      shouldShowLongPressTooltip({ enabled: false, pointerType: "touch" }),
    ).toBe(false);
    expect(
      shouldShowLongPressTooltip({ enabled: true, pointerType: "mouse" }),
    ).toBe(false);
    expect(
      shouldShowLongPressTooltip({ enabled: true, pointerType: "pen" }),
    ).toBe(false);
  });

  test("长按阈值 500ms（不与点击/拖拽抢）", () => {
    expect(TOOLTIP_LONG_PRESS_MS).toBe(500);
  });
});

// v1.6.2 Alt+M minimap toggle: fixed combo, code-matched,
// suppressed by extra modifiers / IME composition. The hook
// additionally returns early while typing in a field, and the
// toggle itself is the same persisted switch as the capsule
// button (useCanvasUiState toggleMinimap).
import { describe, expect, test } from "bun:test";
import { isMinimapToggleKey } from "../client/src/lib/shortcuts";

const base = {
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  code: "KeyM",
};

describe("Alt+M 小地图开关", () => {
  test("Alt+M 触发（按 code，macOS Option+M 打 µ 也认）", () => {
    expect(isMinimapToggleKey(base)).toBe(true);
    expect(isMinimapToggleKey({ ...base, isComposing: false })).toBe(true);
  });

  test("无 Alt / 其它键不触发", () => {
    expect(isMinimapToggleKey({ ...base, altKey: false })).toBe(false);
    expect(isMinimapToggleKey({ ...base, code: "KeyN" })).toBe(false);
    expect(isMinimapToggleKey({ ...base, code: "Digit2" })).toBe(false);
  });

  test("多余修饰键不触发（不抢 Ctrl+Alt+M 等组合）", () => {
    expect(isMinimapToggleKey({ ...base, ctrlKey: true })).toBe(false);
    expect(isMinimapToggleKey({ ...base, metaKey: true })).toBe(false);
    expect(isMinimapToggleKey({ ...base, shiftKey: true })).toBe(false);
  });

  test("中文组字中不触发", () => {
    expect(isMinimapToggleKey({ ...base, isComposing: true })).toBe(false);
  });

  test("开关双向：同一谓词开/关都认（状态翻转在 toggleMinimap）", () => {
    let show = true;
    const press = () => {
      if (isMinimapToggleKey(base)) show = !show;
    };
    press();
    expect(show).toBe(false);
    press();
    expect(show).toBe(true);
  });
});

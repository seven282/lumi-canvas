// v1.6.85: AI sheet top grab bar removed; invisible hot zone
// keeps drag/keyboard resize, title row moves up (Web/App).
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";

const composer = read("client/src/components/panels/AiChatComposer.tsx");

describe("AI弹窗顶部白条移除", () => {
  test("无可见把手白条，顶部间距压缩", () => {
    expect(composer.includes("h-1.5 w-12 rounded-full bg-dim")).toBe(false);
    expect(composer.includes("h-7 w-24")).toBe(false);
    expect(composer.includes("px-3 pb-3 pt-0")).toBe(true);
  });
  test("不可见热区保留拖动与键盘缩放", () => {
    expect(composer.includes('role="slider"')).toBe(true);
    expect(composer.includes("h-3 w-24 shrink-0 cursor-grab touch-none")).toBe(true);
    expect(composer.includes("onPointerDown={onHandleDown}")).toBe(true);
    expect(composer.includes("onKeyDown={(e) => onHandleKey(e.key)}")).toBe(true);
  });
});

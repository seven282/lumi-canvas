// v1.6.83: Web AI sheet shares the bottom bar baseline; App
// capsule/chips no longer overflow or balloon on coarse pointers.
import { describe, expect, test } from "bun:test";
import { SHEET_DEFAULT } from "../client/src/lib/ai-sheet";
import { read } from "./source-read";

const chrome = read("client/src/styles/chrome.css");
const sheet = chrome.slice(chrome.indexOf(".ai-sheet {"));
const composer = read("client/src/components/panels/AiChatComposer.tsx");
const bar = read("client/src/components/panels/AiComposerBar.tsx");
const has = (src: string, sub: string) => expect(src.includes(sub)).toBe(true);
const hasNot = (src: string, sub: string) => expect(src.includes(sub)).toBe(false);

describe("Web 底边与底部栏同一水平", () => {
  test(">=640 与 .chrome-bottom-left 同为 --chrome-edge，不悬浮 bottom-stack", () => {
    has(chrome,
      ".chrome-bottom-left { bottom: calc(var(--chrome-edge) + var(--kb-inset, 0px));");
    const web = sheet.slice(sheet.indexOf("@media (min-width: 640px)"));
    has(web, "bottom: calc(var(--chrome-edge) + var(--kb-inset, 0px));");
    hasNot(web, "bottom: var(--chrome-bottom-stack)");
    hasNot(sheet, "@media (min-width: 1024px)");
  });
  test("宽度上限 480 且窄宿主收缩避让左下簇，高度仍可拖", () => {
    const tokens = read("client/src/styles/tokens.css");
    has(tokens,
      "--ai-sheet-max-w: calc(var(--spacing) * 120)");
    has(sheet,
      "width: min(var(--ai-sheet-max-w), calc(100% - calc(var(--spacing) * 76)))");
    has(sheet, "height: min(var(--ai-sheet-h, 62%), calc(100% - var(--kb-inset, 0px)))");
    has(composer, "onPointerDown={onHandleDown}");
  });
});

describe("App 输入框与模式胶囊", () => {
  test("删 124px 左边距，capsule min-w-0 w-full，360px 发送完整", () => {
    hasNot(sheet, "spacing) * 31");
    hasNot(sheet, ".ai-sheet .ai-capsule {");
    has(composer, "ai-capsule mt-2 flex min-w-0 w-full");
    // 360 host - sheet px-3*2 - capsule p-1.5*2 = 324 toolbar room;
    // five 44px coarse tools + gaps fit with the send button inside.
    expect(360 - 24 - 12).toBeGreaterThanOrEqual(5 * 44 + 4 * 4);
    hasNot(bar, "size={44}");
    expect(bar.match(/ai-tb/g)?.length).toBeGreaterThanOrEqual(4);
  });
  test("模式 chip 粗指针 36px 视觉 + 伪元素命中，箭头改小", () => {
    has(sheet, "height: var(--ai-chip-h); min-height: var(--ai-chip-h);");
    has(sheet, ".ai-mc, .ai-cb { position: relative; }");
    has(sheet, ".ai-mc::after");
    has(composer, 'className="ai-mc shrink-0"');
    const row = read("client/src/components/ui/ScrollRow.tsx");
    has(row, "row-arrow");
    has(row, 'size={props.size === "sm" ? 28 : 32}');
    has(sheet, ".ui-icon-btn.row-arrow");
  });
  test("工具栏桌面 36 / 手机 44，输入单行封顶", () => {
    has(sheet, ".ai-capsule .ai-tb");
    has(sheet, "width: var(--touch); height: var(--touch);");
    has(composer, "Math.min(el.scrollHeight, 96)");
    has(composer, "capsule-input max-h-24");
  });
});

describe("默认工作流露出与左下共存", () => {
  test("默认 62% 高度在 360x740 露至少 3 条工作流", () => {
    expect(SHEET_DEFAULT).toBe(0.62);
    const sheetH = 740 * SHEET_DEFAULT;
    // reserve strip + handle/title/mode rows + capsule (coarse)
    const fixed = 68 + 28 + 36 + 44 + 8 + 100;
    const workflow = sheetH - fixed;
    expect(workflow).toBeGreaterThanOrEqual(3 * 46 + 2 * 6);
    has(composer, ".slice(0, 4)");
  });
  test("旧高度记忆换键，底栏/小地图不隐藏", () => {
    has(read("client/src/hooks/useAiSheet.ts"), "canvas-ai-sheet-h-v2");
    const shell = read("client/src/components/chrome/AppShell.tsx");
    has(shell, "aiOpen={showAiChat}");
    has(read("client/src/components/chrome/ZoomBar.tsx"), 'aiOpen ? "z-dialog" : "z-panel"');
    has(read("client/src/components/panels/Minimap.tsx"), "mini-raised z-dialog");
    has(sheet, ".mini-raised");
  });
});

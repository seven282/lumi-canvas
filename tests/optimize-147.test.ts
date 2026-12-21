// v1.4.7 polish round (no new features): unified dialog keyboard
// contract, toast kind inference, skeleton loading, menu shortcut
// hints, micro-interactions on the duration token (120ms since v1.6.30).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  isErrorNoticeText,
  isTopmostDialog,
  noticeKindOf,
  noticeStayMs,
} from "../client/src/lib/polish";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("toast 文案统一", () => {
  test("失败类文案自动是错误样式，不再绿勾", () => {
    for (const text of [
      "删除失败，请再试一次",
      "新建画布失败",
      "复制失败，请手动选中",
      "模板没读出来，模板还在。",
      "生成失败，请换个描述再试",
      "图片已失效",
    ]) {
      expect(noticeKindOf(text)).toBe("error");
    }
  });
  test("成功是确认样式，引导文案是 info（review11）", () => {
    for (const text of ["已保存", "已复制 3 张卡，Ctrl+V 粘贴"]) {
      expect(noticeKindOf(text)).toBe("success");
      expect(isErrorNoticeText(text)).toBe(false);
    }
    for (const text of ["先选一张卡再导出", "再点一张卡片，就把它们连起来", "卡已锁定，先解锁"]) {
      expect(noticeKindOf(text)).toBe("info");
      expect(isErrorNoticeText(text)).toBe(false);
    }
  });
  test("显式 kind 优先于文案推断", () => {
    expect(noticeKindOf("删除失败", "info")).toBe("info");
    expect(noticeKindOf("已保存", "error")).toBe("error");
  });
  test("停留时长：带按钮最久，错误次之，确认最短", () => {
    expect(noticeStayMs("success", true)).toBe(6500);
    expect(noticeStayMs("error", false)).toBe(4600);
    expect(noticeStayMs("success", false)).toBe(2600);
  });
  test("showNotice 一处接入推断", () => {
    const src = read("client/src/hooks/useCanvasUiState.ts");
    expect(src).toContain("noticeKindOf(text, opts?.kind)");
    expect(src).toContain("noticeStayMs(kind,");
  });
});

describe("弹窗键盘契约", () => {
  test("Esc 只认最上层弹窗", () => {
    expect(isTopmostDialog([1, 2, 3], 3)).toBe(true);
    expect(isTopmostDialog([1, 2, 3], 2)).toBe(false);
    expect(isTopmostDialog([], 1)).toBe(false);
  });
  test("DialogShell 统一 Esc / Tab 陷阱 / 焦点进出", () => {
    const src = read("client/src/components/ui/Dialog.tsx");
    expect(src).toContain("isTopmostDialog(dialogStack, id)");
    expect(src).toContain('e.key === "Escape"');
    expect(src).toContain('e.key === "Tab"');
    expect(src).toContain("previouslyFocused");
    expect(src).toContain('aria-modal="true"');
    expect(src).toContain("closeOnEscape");
  });
  test("快捷键改绑时 Esc 只取消改绑，不关面板", () => {
    expect(read("client/src/components/chrome/ShortcutPanel.tsx")).toContain(
      "closeOnEscape={!listening}",
    );
  });
  test("@引用与文字编辑的 Esc 不冒泡", () => {
    expect(read("client/src/components/panels/AiChatComposer.tsx")).toContain(
      "e.stopPropagation();\n              at.closePicker();",
    );
    expect(read("client/src/components/canvas/cards/TextCardBody.tsx")).toContain(
      "e.stopPropagation();",
    );
  });
});

describe("加载与空状态统一", () => {
  test("骨架屏行替代加载文字与孤转圈", () => {
    expect(read("client/src/components/panels/BookmarkMenu.tsx")).toContain(
      "SkeletonRows",
    );
    expect(read("client/src/components/panels/BookmarkMenu.tsx")).not.toContain(
      "加载中…",
    );
    expect(read("client/src/components/panels/CardTemplatesPanel.tsx")).toContain(
      "SkeletonRows",
    );
  });
  test("空状态走统一 EmptyState 并给下一步", () => {
    expect(read("client/src/components/panels/BookmarkMenu.tsx")).toContain(
      "保存当前视角",
    );
    expect(read("client/src/components/panels/CardTemplatesPanel.tsx")).toContain(
      'title="还没有模板"',
    );
    expect(read("client/src/components/ui/Feedback.tsx")).toContain("compact");
  });
});

describe("菜单提示与微交互", () => {
  test("顶栏更多：撤销/重做/快捷键带快捷键提示", () => {
    const src = read("client/src/components/chrome/TopBarMoreMenu.tsx");
    const actions = read("client/src/components/chrome/TopBarActions.tsx");
    // v1.6.35: 撤销 moved to the mobile top bar (hint in its
    // title), 重做 stays in the menu, data rows merged.
    expect(actions).toContain("Ctrl+Z");
    expect(src).toContain("Ctrl+Shift+Z");
    expect(src).toContain('aria-label="快捷键面板"');
    expect(src).toContain("dataAndBackup");
  });
  test("微交互统一走时长令牌（v1.6.30 起 120ms），拖拽走合成层", () => {
    expect(read("client/src/styles/tokens.css")).toContain("--dur-micro: 120ms");
    expect(read("client/src/styles/motion.css")).toContain("will-change: transform");
    expect((["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"))).toContain(
      '[role="dialog"]:focus',
    );
  });
  test("版本与预算钉版", () => {
    const version = read("VERSION").trim();
    expect(read("client/src/lib/constants.ts")).toContain(`APP_VERSION = "${version}"`);
    expect(read("scripts/check-bundle.mjs")).toContain(
      "const BUDGET = { js: 1_500_000, css: 102_000, total: 1_598_000 };",
    );
  });
});

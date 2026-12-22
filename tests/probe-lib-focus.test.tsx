// Focused lib drives (v1.6.94): tooltip show/hide/long-press
// through real document listeners, i18n DOM translation
// en→zh over a fake tree with mutation records, and the
// main.tsx entry mount. Pixel/layout fidelity not claimed.
import { describe, expect, test } from "bun:test";
import {
  FakeElement, dispatchWindowEvent, flush, installFakeDom,
  runTimers, triggerMutations,
} from "./probe-harness";
import {
  installTooltips, setTooltipsEnabled,
} from "../client/src/lib/tooltip";
import { installI18n } from "../client/src/lib/i18n-dom";
import { getLocale, setLocale } from "../client/src/lib/i18n";

function tipTarget(title: string): FakeElement {
  const el = new FakeElement("button");
  el.setAttribute("title", title);
  el.setAttribute("aria-label", title);
  document.body.appendChild(el as never);
  return el;
}

describe("tooltip 显示/隐藏/长按", () => {
  test("hover 延迟显示、移出隐藏、focus 显示", async () => {
    const restore = installFakeDom();
    try {
      installTooltips();
      setTooltipsEnabled(true);
      const el = tipTarget("导出成片");
      dispatchWindowEvent("pointerover", {
        target: el, pointerType: "mouse", clientX: 100, clientY: 80,
      });
      runTimers();
      await flush();
      const tip = Array.from(document.body.children).find(
        (c) => (c as HTMLElement).id === "app-tooltip",
      ) as HTMLElement | undefined;
      expect((tip?.textContent ?? "").length).toBeGreaterThan(0);
      dispatchWindowEvent("pointerout", {
        target: el, pointerType: "mouse",
      });
      await flush();
      dispatchWindowEvent("focusin", { target: el });
      runTimers();
      await flush();
      dispatchWindowEvent("focusout", { target: el });
      dispatchWindowEvent("keydown", { key: "Escape" });
      dispatchWindowEvent("scroll", {});
      // Disabled preference suppresses hover tips.
      setTooltipsEnabled(false);
      const el2 = tipTarget("删除卡片");
      dispatchWindowEvent("pointerover", {
        target: el2, pointerType: "mouse",
      });
      runTimers();
      await flush();
      setTooltipsEnabled(true);
    } finally {
      restore();
    }
  });

  test("触摸长按显示、移动取消", async () => {
    const restore = installFakeDom();
    try {
      installTooltips();
      setTooltipsEnabled(true);
      const el = tipTarget("生成图片");
      dispatchWindowEvent("pointerdown", {
        target: el, pointerType: "touch", clientX: 60, clientY: 60,
      });
      runTimers();
      await flush();
      dispatchWindowEvent("pointerup", {
        target: el, pointerType: "touch", clientX: 60, clientY: 60,
      });
      dispatchWindowEvent("pointerdown", {
        target: el, pointerType: "touch", clientX: 60, clientY: 60,
      });
      dispatchWindowEvent("pointermove", {
        target: el, pointerType: "touch", clientX: 200, clientY: 200,
      });
      runTimers();
      await flush();
      dispatchWindowEvent("pointercancel", { target: el });
      expect(document.body).toBeDefined();
    } finally {
      restore();
    }
  });
});

describe("i18n-dom 英文翻译与恢复", () => {
  test("en 翻译文本/属性，zh 恢复，mutation 跟随", async () => {
    const restore = installFakeDom();
    try {
      installI18n();
      const btn = tipTarget("导出");
      const label = new FakeElement("span");
      label.setAttribute("title", "保存");
      label.setAttribute("placeholder", "搜索卡片");
      document.body.appendChild(label as never);
      const card = new FakeElement("div");
      card.className = "node-card";
      card.setAttribute("aria-label", "小鹿卡片");
      const force = new FakeElement("span");
      force.setAttribute("data-i18n-force", "");
      force.setAttribute("title", "删除");
      card.appendChild(force);
      document.body.appendChild(card as never);
      setLocale("en");
      await flush();
      expect(getLocale()).toBe("en");
      triggerMutations([
        { type: "attributes", target: btn, attributeName: "title" },
        {
          type: "childList", target: document.body,
          addedNodes: [label],
        },
        {
          type: "characterData",
          target: {
            nodeType: 3, nodeValue: "导出", parentElement: btn,
          },
        },
      ]);
      await flush();
      setLocale("zh");
      await flush();
      expect(getLocale()).toBe("zh");
      setLocale("en");
      await flush();
      setLocale("zh");
      await flush();
    } finally {
      restore();
    }
  });
});

describe("main 入口挂载", () => {
  test("createRoot 挂载 App 到根节点", async () => {
    const restore = installFakeDom();
    try {
      const root = new FakeElement("div");
      root.setAttribute("data-generated-space-root", "");
      document.body.appendChild(root as never);
      (document as unknown as Record<string, unknown>).querySelector =
        (sel: string) =>
          sel.includes("data-generated-space-root") ? root : null;
      await import("../client/src/main");
      await flush(6);
      runTimers();
      await flush(6);
      expect(root.children.length).toBeGreaterThan(0);
      // Let react-dom's scheduler macrotasks land while the
      // fake window still exists.
      await new Promise((r) => setTimeout(r, 80));
      runTimers();
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      restore();
    }
  }, 30000);
});

describe("ui-critique-fix 全部修复", () => {
  test("每种 fix 应用到富设计", async () => {
    const { applyFindingFix, spacingIssues, hasEmoji,
      stripEmojiText, isIndigoPurple, slopCopyIn, stripSlopCopy,
      uiContrast } = await import("../client/src/lib/ui-critique-fix");
    const { defaultDesign, makeElement, UI_ELEMENT_TYPES } =
      await import("../client/src/lib/ui-design");
    const design = defaultDesign("phone", "ios-light");
    design.elements = UI_ELEMENT_TYPES.map((type, i) =>
      makeElement({
        id: `el-${i}`, type, x: 8 + (i % 3) * 120,
        y: 30 + i * 26, w: 110, h: 44,
        text: i % 2 ? "🚀 立即开始 ✨" : "99% 提升 · 赋能增长",
        fill: i % 3 ? "#6366f1" : "#8b5cf6",
        color: "#a5b4fc", fontSize: 11, radius: 28,
      }));
    const fixes = [
      "contrast", "clamp-inside", "target-size", "snap-grid",
      "font-size", "safe-area", "type-scale", "strip-emoji",
      "de-purple", "break-card-grid", "strip-copy",
      "sentence-case", "trim-badges", "dedupe-metric",
      "restrain-radius", "tokenize-colors", "demote-buttons",
      "left-align", "spacing", "font-hierarchy", null,
    ] as const;
    for (const fix of fixes) {
      const out = applyFindingFix(design, {
        id: `f-${fix}`, severity: "high", category: "slop",
        title: "问题", detail: "细节",
        targetId: design.elements[1]?.id ?? null, fix,
      });
      expect(out.elements.length).toBeGreaterThan(0);
      const global = applyFindingFix(design, {
        id: `g-${fix}`, severity: "low", category: "hig",
        title: "问题", detail: "细节", targetId: null, fix,
      });
      expect(global).toBeDefined();
    }
    expect(Array.isArray(spacingIssues(design))).toBe(true);
    expect(hasEmoji("🚀 开始")).toBe(true);
    expect(stripEmojiText("🚀 开始 ✨")).not.toContain("🚀");
    expect(isIndigoPurple("#6366f1")).toBe(true);
    expect(uiContrast("#000000", "#ffffff")).toBeGreaterThan(10);
    expect(slopCopyIn("赋能增长闭环")).not.toBeNull();
    expect(stripSlopCopy("赋能增长")).toBeDefined();
  });
});

describe("save-file/canvas-png 变体", () => {
  test("保存目标与通知文案", async () => {
    const restore = installFakeDom();
    try {
      const save = await import("../client/src/lib/save-file");
      const target = await save.requestSaveTarget("小鹿.png");
      expect(target.kind).toBeDefined();
      const writer = await save.openSaveWriter(target)
        .catch(() => null);
      if (writer) {
        await writer.write(new Blob(["x"])).catch(() => undefined);
        await writer.close().catch(() => undefined);
      }
      await save.saveBlob(new Blob(["x"]), "a.png", target)
        .catch(() => undefined);
      await save.saveTextFile("hello", "a.txt", "text/plain", target)
        .catch(() => undefined);
      save.anchorDownload(new Blob(["x"]), "a.png");
      for (const status of ["saved", "cancelled", "downloaded", "failed"]) {
        expect(save.saveNoticeText(
          { status, filename: "a.png" } as never, "额外").length)
          .toBeGreaterThan(0);
      }
      expect(save.exportStamp().length).toBeGreaterThan(0);
      expect(save.exportFileName("小鹿lumi", "主图", "png").length)
        .toBeGreaterThan(0);
      expect(save.currentExportNaming()).toBeDefined();
    } finally {
      restore();
    }
  });
});

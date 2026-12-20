// v1.6.26 bilingual UI: one locale state, switchable,
// system-following default, shared glossary, user content
// untouched. Guards the wiring so a future round cannot
// quietly fork a second language table or drop the switch.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  formatDate,
  formatNumber,
  glossarySize,
  localeTag,
  parseLocale,
  resolveLocale,
  t,
  translateText,
} from "../client/src/lib/i18n";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("双语切换 v1.6.26", () => {
  test("语言解析：保存的选择优先，其次系统，兜底中文", () => {
    expect(parseLocale("zh")).toBe("zh");
    expect(parseLocale("en")).toBe("en");
    expect(parseLocale("fr")).toBeNull();
    expect(parseLocale(null)).toBeNull();
    expect(resolveLocale("en", ["zh-CN"])).toBe("en");
    expect(resolveLocale("zh", ["en-US"])).toBe("zh");
    expect(resolveLocale(null, ["en-US", "zh-CN"])).toBe("en");
    expect(resolveLocale(null, ["zh-Hans-CN"])).toBe("zh");
    expect(resolveLocale(null, ["fr-FR"])).toBe("zh");
    expect(resolveLocale(null, [])).toBe("zh");
    expect(localeTag("zh")).toBe("zh-CN");
    expect(localeTag("en")).toBe("en-US");
  });

  test("消息目录双语齐全，语言名保留本名", () => {
    expect(t("language", "zh")).toBe("语言");
    expect(t("language", "en")).toBe("Language");
    expect(t("languageZh", "en")).toBe("中文");
    expect(t("languageEn", "zh")).toBe("English");
    expect(t("actionFailed", "en")).toContain("try again");
  });

  test("词典翻译：整句标签精确、句子组合、数字保留", () => {
    expect(glossarySize()).toBeGreaterThan(2000);
    expect(translateText("只读预览", "en")).toBe("Read-only preview");
    expect(translateText("使用帮助", "en")).toBe("Help");
    expect(translateText("回收站", "en")).toBe("Trash");
    expect(translateText("待同步 3 项", "en")).toContain("3");
    expect(translateText("待同步 3 项", "en")).not.toMatch(/[\u4e00-\u9fff]/);
    expect(translateText("画布还是空的，先建一张卡再导出", "en")).not.toMatch(
      /[\u4e00-\u9fff]/,
    );
    // Chinese mode is identity; Latin copy passes through.
    expect(translateText("只读预览", "zh")).toBe("只读预览");
    expect(translateText("Lottie 动画", "en")).toContain("Lottie");
    expect(translateText("Ctrl+K", "en")).toBe("Ctrl+K");
  });

  test("日期数字按 locale 格式化", () => {
    const when = new Date("2026-12-20T14:00:00");
    expect(formatDate(when, undefined, "en")).toContain("2026");
    expect(formatDate(when, undefined, "zh")).toContain("2026");
    expect(formatNumber(1234567, undefined, "en")).toBe("1,234,567");
  });

  test("全局一致接线：单一入口、单一状态、用户内容不译", () => {
    const menu = read("client/src/components/chrome/TopBarLanguageMenu.tsx");
    // v1.6.35: one toggle row instead of two radio rows.
    expect(menu).toContain("setLocale(next)");
    expect(menu).toContain('role="menuitem"');
    expect(menu).toContain("data-i18n-ignore");
    const more = read("client/src/components/chrome/TopBarMoreMenu.tsx");
    expect(more).toContain("<TopBarLanguageMenu />");
    const main = read("client/src/main.tsx");
    expect(main).toContain("installI18n()");
    const dom = read("client/src/lib/i18n-dom.ts");
    // User content zones are skipped, originals restored.
    expect(dom).toContain(".node-card");
    expect(dom).toContain("[data-i18n-ignore]");
    expect(dom).toContain("contenteditable");
    expect(dom).toContain("attributeFilter: ATTRS");
    const core = read("client/src/lib/i18n.ts");
    expect(core).toContain('LOCALE_KEY = "canvas-locale"');
    expect(core).toContain("subscribeLocale");
    // Display dates follow the locale, not a hard-coded tag.
    for (const file of [
      "client/src/components/chrome/TopBar.tsx",
      "client/src/components/panels/HistoryPanel.tsx",
      "client/src/components/panels/DataPanel.tsx",
      "client/src/components/panels/AssetRow.tsx",
    ]) {
      expect(read(file)).toContain("localeTag()");
      expect(read(file)).not.toContain('toLocaleString("zh-CN"');
    }
    // Lint coverage gate keeps new copy translatable.
    expect(read("scripts/lint.mjs")).toContain("i18n-coverage");
  });
});

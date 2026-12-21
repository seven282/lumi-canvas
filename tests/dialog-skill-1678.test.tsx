// v1.6.78: API Key eye toggle removed (always masked, saved
// key never echoed), dialog size tokens, skill picker/store
// large dialog instead of the in-assistant panel.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { SkillPickerDialog } from "../client/src/components/panels/SkillPanel";
import { DialogPanel } from "../client/src/components/ui/Dialog";
import { HelpDialog } from "../client/src/components/chrome/HelpDialog";
import { ShortcutPanel } from "../client/src/components/chrome/ShortcutPanel";

describe("模型弹窗与技能弹窗 v1.6.78", () => {
  test("弹窗尺寸令牌 sm/full", () => {
    expect(renderToString(<DialogPanel size="sm">x</DialogPanel>)).toContain("max-w-sm");
    expect(renderToString(<DialogPanel size="full">x</DialogPanel>)).toContain("max-w-6xl");
  });

  test("DialogPanel 渲染类名不含 hidden/注释残留（#542 注释误入 className 曾让全部弹窗 display:none）", () => {
    for (const html of [
      renderToString(<DialogPanel label="x">体</DialogPanel>),
      renderToString(<DialogPanel label="x" column size="full">体</DialogPanel>),
      renderToString(<SkillPickerDialog mode="drama" onPick={() => {}} onClose={() => {}} />),
      renderToString(<HelpDialog helpPresence={{ mounted: true, leaving: false }}
        setGuideStep={() => {}} setShowGuide={() => {}} setShowHelp={() => {}} setShowSearch={() => {}} />),
      renderToString(<ShortcutPanel onClose={() => {}} showNotice={() => {}} />),
    ]) {
      const classes = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1] ?? "");
      for (const cls of classes) {
        expect(cls.split(/\s+/)).not.toContain("hidden");
        expect(cls).not.toContain("/*");
        expect(cls).not.toContain("#542");
      }
    }
  });

  test("技能选择弹窗：分类/列表/详情/创建/商店入口", () => {
    const html = renderToString(
      <SkillPickerDialog mode="drama" onPick={() => {}} onClose={() => {}} />);
    for (const text of ["搜索技能", "我的技能", "收藏", "短剧剧本", "技能详情", "套用到输入框", "创建技能", "技能商店"])
      expect(html).toContain(text);
  });

  test("技能商店：模式过滤/卡片网格/使用", () => {
    const html = renderToString(
      <SkillPickerDialog mode="drama" initialView="store" onPick={() => {}} onClose={() => {}} />);
    for (const text of ["技能商店", "全部模式", "创作", "使用技能", "返回技能"])
      expect(html).toContain(text);
  });
});

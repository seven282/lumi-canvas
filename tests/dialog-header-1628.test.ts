// v1.6.28 fixed dialog top bar: DialogHeader is the one
// sticky title/close bar for every modal (Figma/Apple sheet
// spec) — scrolling a dialog body never takes the title or
// the close button away, and no dialog hand-rolls its sheet
// or header any more. Full-screen surfaces (UI editor,
// prototype, timeline/image preview) keep their own pinned
// top bars; floating side panels use SidePanelHeader.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const walk = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );

describe("弹窗固定顶栏 v1.6.28", () => {
  test("DialogHeader 是吸顶顶栏：sticky、面板底色、发丝线", () => {
    const dialog = read("client/src/components/ui/Dialog.tsx");
    expect(dialog).toContain('className={`dialog-header');
    expect(dialog).toContain("shrink-0");
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    const bar = css.slice(css.indexOf(".dialog-header {"));
    expect(bar).toContain("position: sticky");
    expect(bar).toContain("background: var(--panel)");
    expect(bar).toContain("border-bottom: 1px solid var(--border)");
    // Panel padding is declared as vars so the bar bleeds to
    // the panel edges for every pad variant.
    for (const cls of ["dialog-pad", "dialog-pad-roomy", "dialog-pad-compact"])
      expect(css).toContain(`.${cls} {`);
    expect(dialog).toContain("dialog-pad-roomy");
    expect(dialog).toContain("dialog-pad-compact");
  });

  test("帮助弹窗走统一组件，标题与关闭固定顶栏", () => {
    const help = read("client/src/components/chrome/HelpDialog.tsx");
    expect(help).toContain("<DialogShell");
    expect(help).toContain("<DialogPanel");
    expect(help).toContain("<DialogHeader");
    expect(help).toContain('title="怎么用这块画布"');
    expect(help).toContain('closeLabel="关闭帮助"');
    expect(help).toContain("scroll");
    // No hand-rolled sheet/header left.
    expect(help).not.toContain('role="dialog"');
    expect(help).not.toContain("<X ");
    expect(help).not.toContain("overflow-y-auto r-t-xl");
  });

  test("全站模态弹窗统一 DialogPanel + DialogHeader", () => {
    const modalFiles = [
      "client/src/components/chrome/HelpDialog.tsx",
      "client/src/components/chrome/KanbanBoard.tsx",
      "client/src/components/chrome/CalendarBoard.tsx",
      "client/src/components/chrome/GanttBoard.tsx",
      "client/src/components/chrome/BatchWatermarkDialog.tsx",
      "client/src/components/chrome/BatchCompressDialog.tsx",
      "client/src/components/chrome/ShortcutPanel.tsx",
      "client/src/components/panels/OnboardingGuide.tsx",
      "client/src/components/panels/DataPanel.tsx",
      "client/src/components/panels/CardTemplatesPanel.tsx",
      "client/src/components/panels/GlobalSearch.tsx",
      "client/src/components/panels/StoryProjectDialog.tsx",
      "client/src/components/panels/BatchEditDialog.tsx",
      "client/src/components/panels/PngExportDialog.tsx",
      "client/src/components/panels/ImageEditor.tsx",
      "client/src/components/panels/GenerateDialogs.tsx",
      "client/src/components/panels/ImageRefineDialog.tsx",
      "client/src/components/panels/TextToFilmDialog.tsx",
      "client/src/components/panels/UiGenerate.tsx",
    ];
    for (const file of modalFiles) {
      const src = read(file);
      expect(src).toContain("<DialogPanel");
      expect(src).toContain("<DialogHeader");
      // Sheets are not hand-rolled outside ui/Dialog.
      expect(src).not.toContain("glass-panel dialog-in");
    }
  });

  test("role=dialog 只剩全屏面与统一组件本身", () => {
    const allowed = new Set([
      "client/src/components/ui/Dialog.tsx",
      // Full-screen editor / prototype / previews: flex-col
      // with their own pinned top bars, not modal sheets.
      "client/src/components/panels/UiDesign.tsx",
      "client/src/components/panels/UiGenerate.tsx",
      "client/src/components/panels/TimelinePreview.tsx",
      "client/src/components/panels/HistoryPanel.tsx",
    ]);
    const offenders = walk("client/src/components").filter(
      (f) => f.endsWith(".tsx") && read(f).includes('role="dialog"') && !allowed.has(f),
    );
    expect(offenders).toEqual([]);
  });

  test("关闭按钮只有 DialogHeader 一处实现（模态弹窗内）", () => {
    const dialog = read("client/src/components/ui/Dialog.tsx");
    expect(dialog).toContain("aria-label={props.closeLabel}");
    // Migrated dialogs no longer render their own close X.
    for (const file of [
      "client/src/components/chrome/HelpDialog.tsx",
      "client/src/components/panels/OnboardingGuide.tsx",
      "client/src/components/panels/DataPanel.tsx",
      "client/src/components/panels/GlobalSearch.tsx",
    ]) {
      expect(read(file)).not.toContain("<X ");
    }
  });
});

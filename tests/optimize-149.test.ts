// v1.4.9 full UI round: prompt chips above the chat input in one
// scrolling row, slim dialog headers (stats only, no standing
// instructions), DateField chips instead of raw yyyy-mm-dd
// placeholders, compact empty kanban columns, radius tokens.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dateChipLabel } from "../client/src/lib/card-due";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("对话框：提示词在输入框上面", () => {
  const src = read("client/src/components/panels/AiChatComposer.tsx");
  test("模板库与 AI 快捷 chips 都在胶囊输入框之前渲染", () => {
    const tpl = src.indexOf("<ChatTemplateLibrary");
    const ai = src.indexOf('aria-label={`AI ${label}`}');
    const capsule = src.indexOf("ai-capsule mt-2");
    expect(tpl).toBeGreaterThan(-1);
    expect(ai).toBeGreaterThan(tpl);
    expect(capsule).toBeGreaterThan(ai);
  });
  test("标题行只留名称与引用状态，没有常驻说明", () => {
    expect(src).not.toContain("选中图片或输入 @引用主体");
    expect(src).toContain("已引用 ${activeRefs.length} 张图");
  });
  test("输入框圆角走令牌，发送按钮 40px", () => {
    expect(src).toContain("r-xl");
    expect(src).toContain("size={40}");
    expect(src).not.toContain("rounded-[28px]");
  });
  test("模板 chips 一行横滑不换行，高度统一", () => {
    const lib = read("client/src/components/panels/ChatTemplateLibrary.tsx");
    // v1.6.21: the row is the shared ScrollRow (arrows +
    // hidden scrollbar + fade live in ui/ScrollRow).
    expect(lib).toContain("<ScrollRow");
    expect(read("client/src/components/ui/ScrollRow.tsx")).toContain(
      "no-scrollbar scroll-fade-x flex min-w-0 flex-1 overflow-x-auto",
    );
    expect(lib).not.toContain("flex flex-wrap items-center gap-1.5");
    expect(lib).toContain('<ToggleChip');
    expect(lib).toContain('size="sm" className="shrink-0 min-h-0"');
    expect(lib).not.toContain("星标收藏和最近使用存在本机");
  });
});

describe("日期控件：不露 yyyy-mm-dd 占位", () => {
  test("dateChipLabel 短标签，跨年带年份，无效为空", () => {
    expect(dateChipLabel("2026-12-19", "2026-12-19")).toBe("12月19日");
    expect(dateChipLabel("2027-01-05", "2026-12-19")).toBe("2027年1月5日");
    expect(dateChipLabel("", "2026-12-19")).toBe("");
    expect(dateChipLabel("2026-02-31", "2026-12-19")).toBe("");
  });
  test("全站原生 date 输入只剩 DateField 一处", () => {
    for (const f of ["KanbanBoard", "CalendarBoard", "GanttBoard"]) {
      const src = read(`client/src/components/chrome/${f}.tsx`);
      expect(src).not.toContain('type="date"');
      expect(src).toContain("<DateField");
    }
    const field = read("client/src/components/ui/DateField.tsx");
    expect(field).toContain("设日期");
    expect(field).toContain("showPicker");
  });
});

describe("看板/甘特/日历：标题精简、空状态一行", () => {
  test("三块板统一 DialogHeader，副标题只报数不讲用法", () => {
    const kanban = read("client/src/components/chrome/KanbanBoard.tsx");
    const calendar = read("client/src/components/chrome/CalendarBoard.tsx");
    const gantt = read("client/src/components/chrome/GanttBoard.tsx");
    for (const src of [kanban, calendar, gantt]) {
      expect(src).toContain("<DialogHeader");
    }
    expect(kanban).not.toContain("箭头移动状态");
    expect(calendar).not.toContain("点日期看当天的卡");
    expect(gantt).not.toContain("点卡名定位，日期和依赖直接改");
    expect(gantt).toContain('<EmptyState compact title="还没有排期的卡" hint="先设截止日期。" />');
  });
  test("看板空列只剩列头，不占一整块", () => {
    const kanban = read("client/src/components/chrome/KanbanBoard.tsx");
    expect(kanban).not.toMatch(/>\s*没有卡\s*</);
    expect(kanban).toContain("self-start");
  });
  test("批量弹窗同样统一标题行", () => {
    for (const f of ["BatchCompressDialog", "BatchWatermarkDialog"]) {
      const src = read(`client/src/components/chrome/${f}.tsx`);
      expect(src).toContain("<DialogHeader");
      expect(src).not.toContain("画布原图不动。\n");
    }
  });
});

describe("圆角令牌统一", () => {
  test("与令牌同值的任意圆角都改引令牌", () => {
    const dialog = read("client/src/components/ui/Dialog.tsx");
    expect(dialog).toContain("r-xl");
    expect(dialog).not.toContain("rounded-[24px]");
    expect((["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"))).toContain(
      "@utility r-xl { border-radius: var(--radius-xl); }",
    );
  });
});

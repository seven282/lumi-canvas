// Precise panel sequences (v1.6.95): GanttBoard overdue /
// milestone / blocked / missing deps / show-more, Calendar
// day rows + assign, CardTemplatesPanel apply/delete.
import { describe, expect, test } from "bun:test";
import { clickLabel, mount95, setInput, wait } from "./probe95-drive";
import { makeNode } from "./probe-fixtures";
import { GanttBoard } from "../client/src/components/chrome/GanttBoard";
import { CalendarBoard } from "../client/src/components/chrome/CalendarBoard";
import { CardTemplatesPanel } from "../client/src/components/panels/CardTemplatesPanel";
import { todayKey } from "../client/src/lib/card-due";

function shiftDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

describe("GanttBoard 排期", () => {
  test("逾期里程碑、被挡住、缺失前置、关键路径、未排期", async () => {
    const today = todayKey();
    const nodes = [
      makeNode({
        id: 1, kind: "text", title: "前置任务",
        data: { start: shiftDays(today, -5), due: shiftDays(today, -1), status: "doing" },
      }),
      makeNode({
        id: 2, kind: "text", title: "里程碑卡",
        data: {
          start: shiftDays(today, -3), due: shiftDays(today, -2),
          milestone: "1", dependsOn: "1,999",
        },
      }),
      makeNode({
        id: 3, kind: "shot", title: "后续镜头",
        data: {
          start: today, due: shiftDays(today, 4), dependsOn: "2",
          status: "todo",
        },
      }),
      ...Array.from({ length: 25 }, (_, i) =>
        makeNode({ id: 100 + i, kind: "note", title: `未排期${i}`, data: {} })),
    ];
    const m = await mount95("GanttBoard", GanttBoard, {
      nodes, readOnly: false,
    });
    try {
      const text = m.probe.text();
      expect(text).toContain("已逾期");
      expect(text).toContain("里程碑");
      expect(text).toContain("挡住");
      expect(text).toContain("未排期");
      expect(await clickLabel(m.probe, "标记 前置任务 为里程碑")).toBe(true);
      expect(await clickLabel(m.probe, "移除 里程碑卡 对 前置任务 的依赖")).toBe(true);
      expect(await clickLabel(m.probe, "清理 里程碑卡 已删除的前置依赖")).toBe(true);
      expect(await clickLabel(m.probe, "给 后续镜头 添加前置依赖卡")).toBe(true);
      await setInput(m.probe, "搜索 后续镜头 的前置依赖卡", "前置");
      expect(await clickLabel(m.probe, "把 前置任务 设为 后续镜头 的前置卡")).toBe(true);
      expect(m.notices.flat().join(" ")).toContain("完成后再做");
      expect(await clickLabel(m.probe, "定位到卡片 里程碑卡")).toBe(true);
    } finally { m.dispose(); }
  }, 60000);

  test("160 行显示更多、空排期", async () => {
    const today = todayKey();
    const nodes = Array.from({ length: 160 }, (_, i) =>
      makeNode({
        id: 200 + i, kind: "text", title: `排期卡${i}`,
        data: { start: today, due: shiftDays(today, 2) },
      }));
    const m = await mount95("GanttBoard", GanttBoard, {
      nodes, readOnly: true,
    });
    try {
      expect(await clickLabel(m.probe, "显示更多甘特行")).toBe(true);
    } finally { m.dispose(); }
    const empty = await mount95("GanttBoard", GanttBoard, {
      nodes: [], readOnly: false,
    });
    try {
      expect(empty.probe.text()).toContain("还没有排期的卡");
    } finally { empty.dispose(); }
  }, 60000);
});

describe("CalendarBoard 日历", () => {
  test("今日卡行、未排期排到今天、翻月", async () => {
    const today = todayKey();
    const nodes = [
      makeNode({
        id: 1, kind: "text", title: "今日截止",
        data: { due: today, status: "doing" },
      }),
      makeNode({
        id: 2, kind: "shot", title: "逾期镜头",
        data: { due: shiftDays(today, -2) },
      }),
      makeNode({ id: 3, kind: "note", title: "没排期", data: {} }),
    ];
    const m = await mount95("CalendarBoard", CalendarBoard, {
      nodes, readOnly: false,
    });
    try {
      expect(m.probe.text()).toContain("今日截止");
      expect(await clickLabel(m.probe, "定位到卡片 今日截止")).toBe(true);
      expect(await clickLabel(m.probe, `把 没排期 排到 ${today}`)).toBe(true);
      expect(await clickLabel(m.probe, "上个月")).toBe(true);
      expect(await clickLabel(m.probe, "下个月")).toBe(true);
      expect(await clickLabel(m.probe, "回到本月今天")).toBe(true);
      // Pick the overdue day cell.
      await clickLabel(m.probe, shiftDays(today, -2));
      expect(m.probe.text()).toContain("逾期镜头");
    } finally { m.dispose(); }
  }, 60000);
});

describe("CardTemplatesPanel 模板", () => {
  test("模板列表、应用、删除", async () => {
    const m = await mount95("CardTemplatesPanel", CardTemplatesPanel, {
      activeBoardId: 1,
      templateSpot: () => ({ x: 120, y: 80 }),
      patchBoard: () => true,
    });
    try {
      await wait(m.probe, 80);
      expect(m.probe.text()).toContain("角色模板");
      expect(m.probe.text()).toContain("音频模板");
      await clickLabel(m.probe, "角色模板");
      await wait(m.probe, 80);
      expect(m.notices.flat().join(" ")).toContain("已放到画布上");
    } finally { m.dispose(); }
    const m2 = await mount95("CardTemplatesPanel", CardTemplatesPanel, {
      activeBoardId: 1,
      templateSpot: () => ({ x: 0, y: 0 }),
      patchBoard: () => true,
    });
    try {
      await wait(m2.probe, 80);
      await clickLabel(m2.probe, "删除模板");
      await wait(m2.probe, 80);
      expect(m2.notices.flat().join(" ")).toContain("模板已删除");
    } finally { m2.dispose(); }
  }, 60000);
});

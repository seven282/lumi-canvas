// v1.7.20 hot-path dedup equivalence: single-pass kanban /
// calendar / cleanup / selection / smart-assets / gantt keep
// the exact ordering, counts and copy of the multi-scan
// versions they replaced; shared notices stay single-source.
import { describe, expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { read, root } from "./source-read";
import { kanbanColumns, kanbanSummary } from "../client/src/lib/kanban";
import {
  calendarSummary, cardReminders, type CalendarCard,
} from "../client/src/lib/card-calendar";
import { cleanupSuggestions } from "../client/src/lib/asset-insights";
import { selectionStats } from "../client/src/lib/selection-stats";
import {
  similarNodes, smartGroupsOf, suggestedBatchTags,
} from "../client/src/lib/smart-assets";
import { ganttModel } from "../client/src/lib/card-gantt";
import {
  LINK_FAILED_SUFFIX, PLACE_BACK_FAILED_NOTICE, SET_FAILED_NOTICE,
} from "../client/src/lib/constants";

const TODAY = "2026-12-26";
const card = (
  id: number, kind: string, title: string, data: Record<string, string> = {},
) => ({ id, kind, title, data });

describe("v1.7.20 热路径单次遍历等价", () => {
  test("kanbanColumns 分桶/排序/逾期与多扫描版一致", () => {
    const nodes = [
      card(1, "frame", "框", { status: "todo", due: "2026-12-01" }),
      card(2, "shot", "乙", { status: "todo", due: "2026-12-20" }),
      card(3, "shot", "甲", { status: "todo", due: "2026-12-20" }),
      card(4, "note", "丙", { status: "todo" }),
      card(5, "shot", "丁", { status: "doing", due: TODAY }),
      card(6, "shot", "戊", { status: "done", due: "2026-12-01" }),
      card(7, "note", "己", { status: "bogus", due: "2026-12-25" }),
      card(8, "note", "庚", { due: "2026-02-31" }),
    ];
    const cols = kanbanColumns(nodes, TODAY);
    expect(cols.map((c) => c.key)).toEqual(
      ["todo", "doing", "review", "done", "none"]);
    expect(cols[0]?.cards.map((n) => n.title)).toEqual(["甲", "乙", "丙"]);
    expect(cols.map((c) => c.overdueCount)).toEqual([2, 0, 0, 0, 1]);
    expect(cols[4]?.cards.map((n) => n.title)).toEqual(["己", "庚"]);
    const summary = kanbanSummary(nodes, TODAY);
    expect(summary).toEqual({
      total: 7, done: 1, overdue: 3, dueToday: 1, progress: 14,
      label: "共 7 张 · 已完成 1 · 逾期 3 · 今天截止 1",
    });
  });

  test("kanbanSummary 原始 status 判断与空板不变", () => {
    const odd = [card(1, "shot", "x", { status: "done ", due: "2026-12-01" })];
    expect(kanbanSummary(odd, TODAY).overdue).toBe(1);
    expect(kanbanSummary(odd, TODAY).done).toBe(0);
    expect(kanbanSummary([], TODAY)).toEqual({
      total: 0, done: 0, overdue: 0, dueToday: 0, progress: null,
      label: "共 0 张 · 已完成 0",
    });
  });

  test("cardReminders 分桶/逾期升序稳定/文案一致", () => {
    const cards: CalendarCard[] = [
      card(1, "shot", "a", { due: "2026-12-24" }),
      card(2, "shot", "b", { due: "2026-12-20" }),
      card(3, "shot", "c", { due: "2026-12-20" }),
      card(4, "shot", "d", { due: TODAY }),
      card(5, "shot", "e", { due: "2026-12-27" }),
      card(6, "shot", "f", { due: "2026-12-01", status: "done" }),
      card(7, "frame", "g", { due: "2026-12-01" }),
      card(8, "shot", "h", { due: "2026-02-31" }),
    ];
    const r = cardReminders(cards, TODAY);
    expect(r.overdue.map((c) => c.id)).toEqual([2, 3, 1]);
    expect(r.today.map((c) => c.id)).toEqual([4]);
    expect(r.tomorrow.map((c) => c.id)).toEqual([5]);
    expect(r.label).toBe("卡片提醒：3 张已逾期，1 张今天截止");
    expect(cardReminders([card(9, "shot", "i", { due: "2026-12-27" })], TODAY)
      .label).toBe("卡片提醒：1 张明天截止");
    expect(cardReminders([], TODAY).label).toBe("");
  });

  test("calendarSummary 单次计数一致", () => {
    const cards: CalendarCard[] = [
      card(1, "shot", "a", { due: "2026-12-20" }),
      card(2, "shot", "b", { due: "2026-12-10", status: "done" }),
      card(3, "shot", "c", { due: "2026-11-30" }),
      card(4, "shot", "d", {}),
      card(5, "frame", "e", { due: "2026-12-15" }),
      card(6, "shot", "f", { due: "2026-02-31" }),
    ];
    expect(calendarSummary(cards, "2026-12", TODAY))
      .toBe("本月 2 张有截止日期 · 已完成 1 · 逾期 2 · 未排期 2");
  });

  test("cleanupSuggestions 六组顺序与 id 顺序一致", () => {
    const nodes = [
      { ...card(1, "frame", "", { hidden: "1" }), imageUrl: null },
      { ...card(2, "shot", "同名", {}), imageUrl: "x" },
      { ...card(3, "shot", "同名", { tag: "a", prompt: "p" }), imageUrl: null },
      { ...card(4, "note", "孤", {}), imageUrl: null },
    ];
    const groups = cleanupSuggestions(nodes, [{ fromId: 2, toId: 3 }],
      (n) => (n.data.tag ? [n.data.tag] : []));
    expect(groups.map((g) => [g.key, g.nodeIds])).toEqual([
      ["untitled", [1]], ["untagged", [2, 4]], ["hidden", [1]],
      ["unconnected", [4]], ["duplicate-title", [2, 3]], ["empty", [4]],
    ]);
  });

  test("selectionStats 计数/包围盒一致，空选为零", () => {
    const nodes: {
      kind: string; x: number; y: number; w: number; h: number;
      imageUrl: string | null; data: Record<string, string>;
    }[] = [
      { kind: "shot", x: 0, y: 0, w: 100, h: 50, imageUrl: "x", data: { favorite: "1" } },
      { kind: "shot", x: 50, y: 20, w: 100, h: 50, imageUrl: null, data: {} },
      { kind: "audio", x: 200, y: 0, w: 10, h: 10, imageUrl: "x", data: {} },
      { kind: "note", x: -10, y: 5, w: 10, h: 10, imageUrl: null, data: { favorite: "1" } },
    ];
    expect(selectionStats(nodes)).toEqual({
      total: 4,
      byKind: [
        { kind: "shot", count: 2 }, { kind: "audio", count: 1 },
        { kind: "note", count: 1 },
      ],
      withImage: 1, favorites: 2, width: 220, height: 70,
      minX: -10, minY: 0, maxX: 210, maxY: 70,
    });
    expect(selectionStats([])).toEqual({
      total: 0, byKind: [], withImage: 0, favorites: 0, width: 0, height: 0,
      minX: 0, minY: 0, maxX: 0, maxY: 0,
    });
  });

  test("smartGroupsOf/similarNodes/suggestedBatchTags 行为不变", () => {
    const nodes = [
      card(1, "shot", "收藏卡", { favorite: "1" }),
      card(2, "shot", "夜晚森林", {}),
      card(3, "shot", "月亮夜晚", {}),
      card(4, "shot", "普通卡", { prompt: "白天阳光" }),
    ];
    expect(smartGroupsOf(nodes).map((g) => [g.label, g.nodes.map((n) => n.id)]))
      .toEqual([["收藏", [1]], ["智能 · 夜景", [2, 3]], ["其他", [4]]]);

    const target = card(1, "shot", "小鹿夜晚",
      { subjectName: "lumi", prompt: "森林月亮" });
    const similar = similarNodes(target, [
      target,
      card(2, "shot", "小鹿清晨", { subjectName: "lumi", prompt: "森林月亮星空" }),
      card(3, "note", "无关", {}),
    ]);
    expect(similar.map((s) => s.node.id)).toEqual([2]);
    expect(similar[0]?.reasons).toContain("同主体 lumi");

    const batch = suggestedBatchTags([
      card(1, "shot", "小鹿夜晚", { tags: "夜景" }),
      card(2, "shot", "小鹿月亮", { tags: "夜景 其他" }),
    ]);
    expect([...batch].sort()).toEqual(["小鹿", "镜头"].sort());
  });

  test("ganttModel 计数/范围一致", () => {
    const model = ganttModel([
      card(1, "shot", "a", { start: "2026-12-20", due: "2026-12-22", status: "todo" }),
      card(2, "shot", "b", { due: "2026-12-27", status: "done" }),
      card(3, "shot", "c", {}),
      card(4, "frame", "d", { due: "2026-12-21" }),
    ], TODAY);
    expect(model.rows.map((r) => r.card.id)).toEqual([1, 2]);
    expect(model.unscheduled.map((n) => n.id)).toEqual([3]);
    expect(model.rangeStart).toBe("2026-12-19");
    expect(model.rangeEnd).toBe("2026-12-28");
    expect(model.totalDays).toBe(10);
    expect(model.summary).toContain("2 张已排期");
    expect(model.summary).toContain("已完成 1");
    expect(model.summary).toContain("逾期 1");
    expect(model.summary).toContain("未排期 1");
  });

  test("共享提示文案在 client/src 只出现一处定义", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(root, dir))) {
        const rel = `${dir}/${name}`;
        if (statSync(join(root, rel)).isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(name)) files.push(rel);
      }
    };
    walk("client/src");
    const corpus = files.map((f) => read(f)).join("\n");
    for (const text of [LINK_FAILED_SUFFIX, PLACE_BACK_FAILED_NOTICE,
      SET_FAILED_NOTICE, "还没有带台词的镜头，先给镜头填台词再导出字幕"]) {
      expect(corpus.split(`"${text}"`).length - 1).toBe(1);
    }
  });
});

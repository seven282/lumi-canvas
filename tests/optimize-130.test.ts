// v1.3.0 round: kanban board + card due dates, prompt A/B test +
// batch outpaint presets, project archive + backup reminder,
// component usage stats + token export formats, shot dependency
// graph + final-cut checklist.
import { describe, expect, test } from "bun:test";
import {
  compareByDue,
  dueDaysLeft,
  dueLabel,
  duePresets,
  dueState,
  normalizeDue,
  overdueCards,
} from "../client/src/lib/card-due";
import {
  kanbanColumns,
  kanbanMoveTarget,
  kanbanSummary,
} from "../client/src/lib/kanban";
import { comparePrompts, promptAbJobs } from "../client/src/lib/prompt-ab";
import {
  OUTPAINT_PRESETS,
  outpaintJobs,
  outpaintPresetOf,
} from "../client/src/lib/outpaint";
import {
  nextBoardAfterArchive,
  parseArchivedBoards,
  partitionBoards,
  toggleArchivedBoard,
} from "../client/src/lib/board-archive";
import {
  backupReminder,
  backupSnoozeUntil,
  parseBackupReminderDays,
} from "../client/src/lib/backup-reminder";
import { uiUsageStats } from "../client/src/lib/ui-usage";
import {
  exportTokensJson,
  exportTokensScss,
  exportTokensTailwind,
  tokenEntries,
} from "../client/src/lib/ui-tokens-export";
import { shotDependencyGraph } from "../client/src/lib/shot-deps";
import { finalChecklist } from "../client/src/lib/final-checklist";
import { makeElement } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";

const TODAY = "2026-12-19";

describe("画布：卡片截止日期", () => {
  test("校验真实日期，乱写降级为空", () => {
    expect(normalizeDue("2026-12-25")).toBe("2026-12-25");
    expect(normalizeDue("2026-02-31")).toBe("");
    expect(normalizeDue("明天")).toBe("");
    expect(normalizeDue(undefined)).toBe("");
  });
  test("状态与文案按天算", () => {
    expect(dueState({ due: "2026-12-17" }, TODAY)).toBe("overdue");
    expect(dueLabel({ due: "2026-12-17" }, TODAY)).toBe("逾期 2 天");
    expect(dueLabel({ due: TODAY }, TODAY)).toBe("今天截止");
    expect(dueLabel({ due: "2026-12-20" }, TODAY)).toBe("明天截止");
    expect(dueLabel({ due: "2026-12-23" }, TODAY)).toBe("还剩 4 天");
    expect(dueLabel({ due: "2027-01-05" }, TODAY)).toBe("1月5日截止");
    expect(dueDaysLeft({}, TODAY)).toBeNull();
  });
  test("预设：今天/明天/3天后/下周一（2026-12-19 是周六）", () => {
    const presets = duePresets(new Date(2026, 11, 19));
    expect(presets.map((p) => p.due)).toEqual([
      "2026-12-19",
      "2026-12-20",
      "2026-12-22",
      "2026-12-21",
    ]);
  });
  test("逾期清单排除已完成与框，排序有日期在前", () => {
    const nodes: { kind: string; data: Record<string, string> }[] = [
      { kind: "shot", data: { due: "2026-12-10", status: "doing" } },
      { kind: "shot", data: { due: "2026-12-01", status: "done" } },
      { kind: "frame", data: { due: "2026-12-01" } },
      { kind: "image", data: { due: "2026-12-18" } },
    ];
    expect(overdueCards(nodes, TODAY)).toHaveLength(2);
    const sorted = [...nodes].sort(compareByDue);
    expect(sorted[0]?.data.due).toBe("2026-12-01");
  });
});

describe("画布：看板视图", () => {
  const node = (title: string, status = "", due = "") => ({
    kind: "shot",
    title,
    data: { ...(status ? { status } : {}), ...(due ? { due } : {}) },
  });
  test("按状态分列、未标记在最后、列内按截止日排", () => {
    const columns = kanbanColumns(
      [
        node("B", "doing", "2026-12-25"),
        node("A", "doing", "2026-12-20"),
        node("C"),
        node("D", "done", "2026-12-01"),
        { kind: "frame", title: "框", data: { status: "todo" } },
      ],
      TODAY,
    );
    expect(columns.map((c) => c.key)).toEqual([
      "todo", "doing", "review", "done", "none",
    ]);
    expect(columns[1]?.cards.map((c) => c.title)).toEqual(["A", "B"]);
    expect(columns[4]?.cards).toHaveLength(1);
    // done 列的过期不算逾期
    expect(columns[3]?.overdueCount).toBe(0);
  });
  test("左右移动状态，两端停住", () => {
    expect(kanbanMoveTarget({}, 1)).toBe("todo");
    expect(kanbanMoveTarget({ status: "todo" }, -1)).toBe("");
    expect(kanbanMoveTarget({ status: "done" }, 1)).toBeNull();
    expect(kanbanMoveTarget({}, -1)).toBeNull();
  });
  test("汇总：完成率与逾期计数", () => {
    const summary = kanbanSummary(
      [node("A", "done"), node("B", "doing", "2026-12-18"), node("C", "", TODAY)],
      TODAY,
    );
    expect(summary.total).toBe(3);
    expect(summary.progress).toBe(33);
    expect(summary.overdue).toBe(1);
    expect(summary.dueToday).toBe(1);
    expect(kanbanSummary([], TODAY).progress).toBeNull();
  });
});

describe("生成：提示词 A/B 与批量扩图", () => {
  test("A/B 评分对比与胜负判定", () => {
    const weak = "小鹿";
    const strong = "一只圆滚滚的小鹿挥手微笑，浅色纯背景，暖色柔光，3D 毛绒质感，全身居中，不要文字";
    const cmp = comparePrompts(weak, strong);
    expect(cmp.winner).toBe("B");
    expect(cmp.b.onlyHits.length).toBeGreaterThan(0);
    expect(comparePrompts("", strong).winner).toBe("empty");
    expect(comparePrompts(strong, strong).winner).toBe("tie");
  });
  test("A/B 任务带版号标题", () => {
    const jobs = promptAbJobs({ id: 7, title: "小鹿" }, "挥手", "跳舞");
    expect(jobs.map((j) => j.titleOverride)).toEqual(["小鹿 · A 版", "小鹿 · B 版"]);
    expect(jobs[1]?.instruction).toBe("跳舞");
  });
  test("扩图预设方向与任务", () => {
    expect(OUTPAINT_PRESETS).toHaveLength(5);
    expect(outpaintPresetOf("left-right")?.orientation).toBe("landscape");
    expect(outpaintPresetOf("不存在")).toBeNull();
    const jobs = outpaintJobs([{ id: 1, title: "" }], "around");
    expect(jobs[0]?.titleOverride).toBe("未命名 · 四周扩图");
    expect(jobs[0]?.instruction).toContain("不要重绘主体");
    expect(outpaintJobs([{ id: 1, title: "x" }], "不存在")).toEqual([]);
  });
});

describe("资产：项目归档与备份提醒", () => {
  test("归档集合解析与切换", () => {
    expect(parseArchivedBoards("[1,2,2,-3,\"x\"]")).toEqual([1, 2]);
    expect(parseArchivedBoards("坏了")).toEqual([]);
    expect(parseArchivedBoards(null)).toEqual([]);
    expect(toggleArchivedBoard([1], 2)).toEqual([1, 2]);
    expect(toggleArchivedBoard([1, 2], 2)).toEqual([1]);
  });
  test("分区：当前项目永不隐藏；归档当前项目有落点", () => {
    const boards = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const part = partitionBoards(boards, [2, 3], 3);
    expect(part.active.map((b) => b.id)).toEqual([1, 3]);
    expect(part.archived.map((b) => b.id)).toEqual([2]);
    expect(nextBoardAfterArchive(boards, [2], 1)).toBe(3);
    expect(nextBoardAfterArchive([{ id: 1 }], [], 1)).toBeNull();
  });
  test("备份提醒：间隔、自动备份、延后", () => {
    const now = Date.parse("2026-12-19T12:00:00");
    const day = 86400000;
    expect(parseBackupReminderDays("3")).toBe(3);
    expect(parseBackupReminderDays("99")).toBe(7);
    expect(
      backupReminder({ intervalDays: 7, lastAt: 0, snoozedUntil: 0, autoEnabled: false, now }).due,
    ).toBe(true);
    expect(
      backupReminder({ intervalDays: 7, lastAt: now - 2 * day, snoozedUntil: 0, autoEnabled: false, now }).due,
    ).toBe(false);
    expect(
      backupReminder({ intervalDays: 7, lastAt: now - 9 * day, snoozedUntil: 0, autoEnabled: true, now }).due,
    ).toBe(false);
    expect(
      backupReminder({ intervalDays: 7, lastAt: now - 9 * day, snoozedUntil: backupSnoozeUntil(now), autoEnabled: false, now }).due,
    ).toBe(false);
    expect(
      backupReminder({ intervalDays: 0, lastAt: 0, snoozedUntil: 0, autoEnabled: false, now }).due,
    ).toBe(false);
  });
});

describe("UI：组件使用统计与令牌导出增强", () => {
  const design = () => {
    const d = parseDesign("");
    d.elements = [
      makeElement({ type: "text", name: "标题" }),
      { ...makeElement({ type: "text" }), name: "" },
      makeElement({ type: "button", name: "主按钮", hidden: true }),
    ];
    return d;
  };
  test("使用统计：占比、未用类型、隐藏计数", () => {
    const stats = uiUsageStats(design());
    expect(stats.total).toBe(3);
    expect(stats.rows[0]).toMatchObject({ label: "文字", count: 2, share: 66.7 });
    expect(stats.unusedLabels).toContain("图表");
    expect(stats.hiddenCount).toBe(1);
    expect(stats.unnamedCount).toBe(1);
    expect(uiUsageStats({ ...design(), elements: [] }).summary).toContain("还没有元素");
  });
  test("令牌三格式同源", () => {
    const d = design();
    const entries = tokenEntries(d);
    expect(entries.length).toBeGreaterThan(30);
    const json = JSON.parse(exportTokensJson(d)) as Record<string, Record<string, { $value: string }>>;
    expect(json.color?.primary?.$value).toBe(d.theme.primary);
    expect(exportTokensScss(d)).toContain(`$color-primary: ${d.theme.primary};`);
    const tailwind = exportTokensTailwind(d);
    expect(tailwind).toContain("@theme {");
    expect(tailwind).toContain(`--color-primary: ${d.theme.primary};`);
  });
});

describe("视频：镜头依赖图与成片检查清单", () => {
  const nodes: { id: number; kind: string; title: string; data: Record<string, string> }[] = [
    { id: 1, kind: "shot", title: "开场", data: { dialogue: "你好呀" } },
    { id: 2, kind: "shot", title: "特写", data: {} },
    { id: 3, kind: "character", title: "小鹿", data: {} },
    { id: 4, kind: "audio", title: "配音", data: {} },
  ];
  const edges = [
    { fromId: 1, toId: 3, label: "" },
    { fromId: 1, toId: 4, label: "台词" },
    { fromId: 2, toId: 3, label: "" },
  ];
  test("依赖图：共用素材与缺口", () => {
    const graph = shotDependencyGraph(nodes.slice(0, 2), nodes, edges);
    expect(graph.rows[0]?.dependsOn).toHaveLength(2);
    expect(graph.rows[0]?.gaps).toEqual([]);
    expect(graph.shared[0]).toMatchObject({ title: "小鹿", shotCount: 2 });
    const orphan = shotDependencyGraph([nodes[1]!], nodes, []);
    expect(orphan.orphanShotIndexes).toEqual([0]);
    expect(orphan.rows[0]?.gaps[0]).toContain("孤立镜头");
  });
  test("有台词没配音会被点名", () => {
    const graph = shotDependencyGraph([nodes[0]!], nodes, [edges[0]!]);
    expect(graph.rows[0]?.gaps).toContain("有台词但没连配音");
  });
  test("成片清单：全过与定位首个问题镜", () => {
    const good = {
      id: 1, title: "镜1", hasImage: true, durationSec: 5,
      data: { scene: "森林", action: "挥手", dialogue: "你好", sound: "鸟鸣", qcVerdict: "通过", status: "done" },
    };
    const bad = { id: 2, title: "镜2", hasImage: false, durationSec: 0, data: {} };
    expect(finalChecklist([good]).ready).toBe(true);
    const list = finalChecklist([good, bad]);
    expect(list.ready).toBe(false);
    expect(list.items.find((i) => i.key === "image")?.firstBadShotId).toBe(2);
    expect(list.verdict).toContain("点条目定位");
    expect(finalChecklist([]).items).toEqual([]);
  });
});

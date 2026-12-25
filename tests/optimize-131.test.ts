// v1.3.1 round: calendar view + card reminders, prompt version
// comparison + style-transfer presets, smart search suggestions +
// batch watermark, prototype flow graph + jump check, shot
// duration distribution + voice script export.
import { describe, expect, test } from "bun:test";
import {
  calendarMonth,
  calendarSummary,
  cardReminders,
  monthLabel,
  reminderSnoozed,
  shiftMonth,
  undatedCards,
  type CalendarCard,
} from "../client/src/lib/card-calendar";
import {
  comparePromptVersions,
  promptTerms,
  promptVersionCandidates,
} from "../client/src/lib/prompt-versions";
import {
  STYLE_TRANSFER_PRESETS,
  activeStyleTransfer,
  applyStyleTransfer,
} from "../client/src/lib/style-transfer";
import {
  emptyQuerySuggestions,
  querySuggestions,
  type SuggestCard,
} from "../client/src/lib/search-suggest";
import { watermarkEntryNames, watermarkTargets } from "../client/src/lib/batch-watermark";
import { flowColumns, uiFlowReport, type FlowBoard } from "../client/src/lib/ui-flow";
import { makeElement, type UiDesign } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";

const TODAY = "2026-12-19"; // a Saturday
const card = (
  id: number,
  due: string,
  status = "",
  kind = "shot",
): CalendarCard => ({ id, kind, title: `卡${id}`, data: { due, status } });

describe("画布：日历视图", () => {
  test("月格周一起、42 格、卡按截止日落格", () => {
    const days = calendarMonth(
      [card(1, "2026-12-19"), card(2, "2026-12-19"), card(3, "2026-12-01")],
      "2026-12",
      TODAY,
    );
    expect(days.length).toBe(42);
    // 2026-12-01 is a Tuesday, so the grid starts Mon 2026-11-30.
    expect(days[0]?.key).toBe("2026-11-30");
    expect(days[0]?.inMonth).toBe(false);
    const today = days.find((d) => d.key === TODAY);
    expect(today?.isToday).toBe(true);
    expect(today?.cards.map((c) => c.id)).toEqual([1, 2]);
  });
  test("逾期计数不算已完成，分组框不进日历", () => {
    const days = calendarMonth(
      [card(1, "2026-12-10"), card(2, "2026-12-10", "done"), card(3, "2026-12-10", "", "frame")],
      "2026-12",
      TODAY,
    );
    const day = days.find((d) => d.key === "2026-12-10");
    expect(day?.cards.length).toBe(2);
    expect(day?.overdueCount).toBe(1);
  });
  test("月份切换与标题跨年正确", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthLabel("2026-12")).toBe("2026 年 12 月");
  });
  test("未排期与汇总", () => {
    const cards = [card(1, "2026-12-20", "done"), card(2, ""), card(3, "2026-12-01")];
    expect(undatedCards(cards).map((c) => c.id)).toEqual([2]);
    expect(calendarSummary(cards, "2026-12", TODAY)).toContain("逾期 1");
  });
});

describe("画布：卡片提醒", () => {
  test("逾期/今天/明天分组，已完成不提醒", () => {
    const r = cardReminders(
      [
        card(1, "2026-12-17"),
        card(2, "2026-12-19"),
        card(3, "2026-12-20"),
        card(4, "2026-12-10", "done"),
        card(5, "2026-12-30"),
      ],
      TODAY,
    );
    expect(r.overdue.map((c) => c.id)).toEqual([1]);
    expect(r.today.map((c) => c.id)).toEqual([2]);
    expect(r.tomorrow.map((c) => c.id)).toEqual([3]);
    expect(r.label).toBe("卡片提醒：1 张已逾期，1 张今天截止");
  });
  test("只有明天时也提醒，没事不提醒", () => {
    expect(cardReminders([card(1, "2026-12-20")], TODAY).label).toContain("明天截止");
    expect(cardReminders([card(1, "2026-12-30")], TODAY).label).toBe("");
    expect(cardReminders([], TODAY).label).toBe("");
  });
  test("延后到明天：今天静默、明天恢复", () => {
    expect(reminderSnoozed("2026-12-19", TODAY)).toBe(true);
    expect(reminderSnoozed("2026-12-18", TODAY)).toBe(false);
    expect(reminderSnoozed("", TODAY)).toBe(false);
  });
});

describe("生成：提示词版本对比", () => {
  test("词条拆分去重", () => {
    expect(promptTerms("小鹿，挥手, 小鹿；浅色背景")).toEqual([
      "小鹿",
      "挥手",
      "浅色背景",
    ]);
  });
  test("增删保留与评分变化", () => {
    const diff = comparePromptVersions(
      "小鹿，挥手",
      "小鹿，挥手，浅色纯背景，暖色柔光，全身居中，不要文字",
    );
    expect(diff.added).toContain("浅色纯背景");
    expect(diff.removed).toEqual([]);
    expect(diff.kept).toEqual(["小鹿", "挥手"]);
    expect(diff.scoreDelta).toBeGreaterThan(0);
    expect(diff.summary).toContain("更完整了");
  });
  test("删多了评分下降，一模一样有提示", () => {
    const diff = comparePromptVersions("小鹿挥手，浅色背景，暖色光", "小鹿");
    expect(diff.removed.length).toBeGreaterThan(0);
    expect(comparePromptVersions("小鹿", "小鹿").identical).toBe(true);
    expect(comparePromptVersions("小鹿", "小鹿").summary).toContain("一模一样");
  });
  test("候选旧版：收藏优先、去重、排除当前", () => {
    expect(
      promptVersionCandidates(["旧一", "当前句", "旧一"], ["收藏句"], "当前句"),
    ).toEqual(["收藏句", "旧一"]);
  });
});

describe("生成：风格迁移预设", () => {
  test("套用、替换、再点移除", () => {
    const watercolor = STYLE_TRANSFER_PRESETS[0] as (typeof STYLE_TRANSFER_PRESETS)[number];
    const clay = STYLE_TRANSFER_PRESETS.find((p) => p.key === "to-clay3d") as typeof watercolor;
    const once = applyStyleTransfer("小鹿挥手", watercolor);
    expect(once).toContain("保持主体、构图、姿势");
    expect(activeStyleTransfer(once)?.key).toBe("to-watercolor");
    const swapped = applyStyleTransfer(once, clay);
    expect(activeStyleTransfer(swapped)?.key).toBe("to-clay3d");
    expect(swapped).not.toContain("水彩");
    expect(swapped.startsWith("小鹿挥手")).toBe(true);
    expect(applyStyleTransfer(swapped, clay)).toBe("小鹿挥手");
  });
  test("空指令直接成为迁移指令", () => {
    const lineart = STYLE_TRANSFER_PRESETS.find((p) => p.key === "to-lineart") as (typeof STYLE_TRANSFER_PRESETS)[number];
    expect(applyStyleTransfer("", lineart)).toBe(lineart.directive);
  });
});

const suggestCards: SuggestCard[] = [
  { title: "小鹿定稿图", kind: "character", kindLabel: "人物", tags: ["定稿", "小鹿"] },
  { title: "森林镜头", kind: "shot", kindLabel: "镜头", tags: ["定稿", "夜景"] },
  { title: "夜景镜头", kind: "shot", kindLabel: "镜头", tags: ["夜景"] },
];

describe("资产：智能搜索建议", () => {
  test("空查询给常用标签和类型，查询语法可直接用", () => {
    const list = emptyQuerySuggestions(suggestCards);
    expect(list[0]?.query).toBe("#定稿");
    expect(list.some((s) => s.query === "类型:镜头")).toBe(true);
    expect(list.length).toBeLessThanOrEqual(6);
  });
  test("输入中补全标签与类型", () => {
    expect(querySuggestions(suggestCards, "定").some((s) => s.query === "#定稿")).toBe(true);
    expect(querySuggestions(suggestCards, "镜头").some((s) => s.query === "类型:镜头")).toBe(true);
    expect(querySuggestions(suggestCards, ">")).toEqual([]);
    expect(querySuggestions(suggestCards, "")).toEqual([]);
  });
  test("打错字给相近词纠正", () => {
    const list = querySuggestions(suggestCards, "定稿图x");
    // near miss of a title word or tag, never the query itself
    for (const s of list) expect(s.query).not.toBe("定稿图x");
    const typo = querySuggestions(suggestCards, "夜京");
    expect(typo.some((s) => s.query === "夜景")).toBe(true);
  });
});

describe("资产：批量打水印", () => {
  test("只挑有图卡，音频/Lottie 不算", () => {
    const nodes = [
      { kind: "image", title: "图", data: {}, imageUrl: "x" },
      { kind: "audio", title: "音", data: {}, imageUrl: "x" },
      { kind: "character", title: "无图", data: {}, imageUrl: null },
    ];
    expect(watermarkTargets(nodes).map((n) => n.title)).toEqual(["图"]);
  });
  test("ZIP 内文件名编号去重带水印标记", () => {
    expect(watermarkEntryNames(["小鹿", "小鹿", ""])).toEqual([
      "01-小鹿-水印.png",
      "02-小鹿-水印.png",
      "03-图片-水印.png",
    ]);
  });
});

function board(nodeId: number, title: string, links: [string, number, boolean?][]): FlowBoard {
  const design: UiDesign = parseDesign("");
  design.elements = links.map(([name, to, hidden]) =>
    makeElement({ type: "button", name, text: name, linkNodeId: to, hidden: hidden ?? false }),
  );
  return { nodeId, title, design };
}

describe("UI：原型流程图与跳转检查", () => {
  test("层级、断链、自跳、隐藏、到不了、终点页", () => {
    const boards = [
      board(1, "首页", [["去详情", 2], ["去已删", 99], ["回自己", 1], ["隐藏钮", 2, true]]),
      board(2, "详情", []),
      board(3, "孤岛", [["回首页", 1]]),
    ];
    const report = uiFlowReport(boards, 1);
    expect(report.depthOf.get(1)).toBe(0);
    expect(report.depthOf.get(2)).toBe(1);
    expect(report.broken.length).toBe(1);
    expect(report.selfLoops.length).toBe(1);
    expect(report.hiddenLinks.length).toBe(1);
    expect(report.unreachable.map((b) => b.title)).toEqual(["孤岛"]);
    expect(report.deadEnds.map((b) => b.title)).toEqual(["详情"]);
    expect(report.ok).toBe(false);
    expect(report.summary).toContain("断链 1");
    const columns = flowColumns(boards, report);
    expect(columns[columns.length - 1]?.depth).toBe(-1);
  });
  test("全通时 ok，未设跳转的按钮点名", () => {
    const home = board(1, "首页", [["去详情", 2]]);
    home.design.elements.push(makeElement({ type: "button", name: "没跳转钮", text: "点我" }));
    const report = uiFlowReport([home, board(2, "详情", [["返回", 1]])], 1);
    expect(report.ok).toBe(true);
    expect(report.summary).toContain("跳转都通");
    expect(report.unlinkedButtons.map((b) => b.name)).toEqual(["没跳转钮"]);
  });
  test("只有一张画板时给下一步提示", () => {
    const report = uiFlowReport([board(1, "首页", [])], 1);
    expect(report.summary).toContain("只有一张");
    expect(report.ok).toBe(false);
  });
});

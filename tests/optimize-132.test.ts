// v1.3.2 round: gantt + card dependencies, prompt translation +
// batch style unification, smart naming + project templates,
// variant matrix + design review, shot check-off + subtitle timing.
import { describe, expect, test } from "bun:test";
import { ganttModel, ganttRangeLabel } from "../client/src/lib/card-gantt";
import {
  depCandidates,
  depStateOf,
  depSummary,
  serializeDeps,
  wouldCreateCycle,
  type DepCard,
} from "../client/src/lib/card-deps";
import {
  canTranslate,
  defaultTranslateTarget,
  detectPromptLanguage,
} from "../client/src/lib/prompt-translate";
import { styleUnifyJobs, styleUnifyPresetOf } from "../client/src/lib/style-unify";
import { isGenericTitle, smartNamePlan, smartNameSummary } from "../client/src/lib/smart-name";
import { PROJECT_TEMPLATES } from "../client/src/lib/project-templates";
import {
  PROJECT_TEMPLATE_KEYS,
  projectTemplateSeeds,
} from "../server/src/project-templates";
import { makeElement, type UiDesign } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";
import { variantMatrix, variantMatrixSummary } from "../client/src/lib/ui-variant-matrix";
import { buildReviewReport, uiReview } from "../client/src/lib/ui-review";
import { buildShotCheckSheet, shotCheck } from "../client/src/lib/shot-check";
import {
  applySubOffset,
  serializeSubOffset,
  subOffsetOf,
  subTimingSummary,
} from "../client/src/lib/subtitle-timing";
import { subtitleCuesOf } from "../client/src/lib/timeline-keyframes";

const TODAY = "2026-12-19";
const card = (
  id: number,
  data: Record<string, string> = {},
  kind = "shot",
  title = `卡${id}`,
): DepCard => ({ id, kind, title, data });

describe("画布：甘特图", () => {
  test("开始→截止成条，单日期一天条，未排期单列", () => {
    const model = ganttModel(
      [
        card(1, { start: "2026-12-18", due: "2026-12-25", status: "doing" }),
        card(2, { due: "2026-12-20" }),
        card(3, {}),
        card(4, { due: "2026-12-01" }, "frame"),
      ],
      TODAY,
    );
    expect(model.rows.length).toBe(2);
    expect(model.rows[0]?.days).toBe(8);
    expect(model.rows[0]?.progress).toBe(0.5);
    expect(model.rows[1]?.days).toBe(1);
    expect(model.unscheduled.map((c) => c.id)).toEqual([3]);
    expect(model.todayPct).not.toBeNull();
    expect(ganttRangeLabel(model.rows[0] as never)).toContain("8 天");
  });
  test("逾期标红口径：已完成不逾期，坏日期不画条", () => {
    const model = ganttModel(
      [
        card(1, { due: "2026-12-10" }),
        card(2, { due: "2026-12-10", status: "done" }),
        card(3, { due: "2026-02-31" }),
      ],
      TODAY,
    );
    expect(model.rows.find((r) => r.card.id === 1)?.overdue).toBe(true);
    expect(model.rows.find((r) => r.card.id === 2)?.overdue).toBe(false);
    expect(model.unscheduled.map((c) => c.id)).toEqual([3]);
    expect(model.summary).toContain("逾期 1");
  });
  test("开始晚于截止自动对调", () => {
    const model = ganttModel([card(1, { start: "2026-12-25", due: "2026-12-20" })], TODAY);
    expect(model.rows[0]?.start).toBe("2026-12-20");
    expect(model.rows[0]?.end).toBe("2026-12-25");
  });
});

describe("画布：卡片依赖", () => {
  const cards = [
    card(1, { status: "doing" }),
    card(2, { dependsOn: "1" }),
    card(3, { dependsOn: "2,99" }),
    card(4, { status: "done" }),
    card(5, { dependsOn: "4" }),
  ];
  test("被未完成前置卡挡住，已完成的不挡", () => {
    expect(depStateOf(cards, cards[1] as DepCard).blocked).toBe(true);
    expect(depStateOf(cards, cards[4] as DepCard).blocked).toBe(false);
    expect(depStateOf(cards, cards[2] as DepCard).missingIds).toEqual([99]);
  });
  test("环路拒绝：直接与传递", () => {
    expect(wouldCreateCycle(cards, 1, 2)).toBe(true);
    expect(wouldCreateCycle(cards, 1, 3)).toBe(true);
    expect(wouldCreateCycle(cards, 2, 4)).toBe(false);
    expect(wouldCreateCycle(cards, 2, 2)).toBe(true);
  });
  test("候选排除自己/已依赖/会成环/分组框", () => {
    const pool = [...cards, card(6, {}, "frame")];
    const ids = depCandidates(pool, cards[1] as DepCard).map((c) => c.id);
    expect(ids).not.toContain(2);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(3);
    expect(ids).not.toContain(6);
    expect(ids).toContain(4);
  });
  test("序列化去重，汇总点名挡住与已删除", () => {
    expect(serializeDeps([1, 1, 2, -3])).toBe("1,2");
    expect(depSummary(cards)).toContain("被前置卡挡住");
    expect(depSummary(cards)).toContain("已删除");
    expect(depSummary([card(1)])).toContain("还没有卡片依赖");
  });
});

describe("生成：提示词翻译", () => {
  test("语言检测与默认方向", () => {
    expect(detectPromptLanguage("小鹿挥手，浅色背景")).toBe("zh");
    expect(detectPromptLanguage("a deer waving")).toBe("en");
    expect(detectPromptLanguage("鹿が手を振る")).toBe("ja");
    expect(detectPromptLanguage("사슴이 손을 흔든다")).toBe("ko");
    expect(defaultTranslateTarget("小鹿挥手")).toBe("en");
    expect(defaultTranslateTarget("a deer waving")).toBe("zh");
  });
  test("空与纯符号不翻译", () => {
    expect(canTranslate("")).toBe(false);
    expect(canTranslate("，。！")).toBe(false);
    expect(canTranslate("挥手")).toBe(true);
  });
});

describe("生成：批量风格统一", () => {
  test("每卡一任务，指令带系列一致约束", () => {
    const jobs = styleUnifyJobs(
      [{ id: 1, title: "小鹿开心" }, { id: 2, title: "" }],
      "to-watercolor",
    );
    expect(jobs.length).toBe(2);
    expect(jobs[0]?.title).toBe("小鹿开心 · 水彩统一版");
    expect(jobs[0]?.instruction).toContain("保持主体");
    expect(jobs[0]?.instruction).toContain("同一套系列作品");
    expect(jobs[1]?.title).toContain("未命名");
  });
  test("未知预设不生成任务", () => {
    expect(styleUnifyPresetOf("nope")).toBeNull();
    expect(styleUnifyJobs([{ id: 1, title: "x" }], "nope")).toEqual([]);
  });
});

describe("资产：智能命名", () => {
  test("通用名按内容改，好名字不动，没内容不改", () => {
    const plan = smartNamePlan([
      { id: 1, kind: "shot", title: "镜头 01", data: { seq: "1", scene: "森林清晨", action: "小鹿跑向镜头" } },
      { id: 2, kind: "image", title: "定稿-挥手版", data: { caption: "别的" } },
      { id: 3, kind: "image", title: "参考图", data: {} },
      { id: 4, kind: "character", title: "未命名", data: { role: "主角", appearance: "圆耳朵小鹿" } },
    ]);
    expect(plan[0]?.changed).toBe(true);
    expect(plan[0]?.to).toContain("森林清晨");
    expect(plan[1]?.changed).toBe(false);
    expect(plan[2]?.changed).toBe(false);
    expect(plan[3]?.to).toContain("主角");
    expect(smartNameSummary(plan)).toContain("2 张卡可改名");
  });
  test("同名建议加序号，通用名判定", () => {
    const plan = smartNamePlan([
      { id: 1, kind: "image", title: "参考图", data: { caption: "夜景" } },
      { id: 2, kind: "image", title: "图片 2", data: { caption: "夜景" } },
    ]);
    expect(plan[0]?.to).toBe("夜景");
    expect(plan[1]?.to).toBe("夜景 2");
    expect(isGenericTitle("01 打招呼")).toBe(false);
    expect(isGenericTitle("镜头 03")).toBe(true);
  });
});

describe("资产：项目模板", () => {
  test("六个模板客户端目录与服务端种子一致", () => {
    expect(PROJECT_TEMPLATES.map((t) => t.key)).toEqual([...PROJECT_TEMPLATE_KEYS]);
    for (const tpl of PROJECT_TEMPLATES) {
      const { seeds, links } = projectTemplateSeeds(tpl.key);
      expect(seeds.length).toBe(tpl.cardCount);
      const keys = new Set(seeds.map((s) => s.key));
      expect(keys.size).toBe(seeds.length);
      for (const [from, to] of links) {
        expect(keys.has(from)).toBe(true);
        expect(keys.has(to)).toBe(true);
      }
    }
  });
  test("新模板结构对口：UI 三画板、产品主体、MV 歌曲", () => {
    expect(projectTemplateSeeds("ui-app").seeds.filter((s) => s.kind === "ui").length).toBe(3);
    expect(projectTemplateSeeds("product-shot").seeds[0]?.kind).toBe("subject");
    expect(projectTemplateSeeds("music-mv").seeds.some((s) => s.kind === "audio")).toBe(true);
  });
});

function designWith(elements: ReturnType<typeof makeElement>[]): UiDesign {
  const base = parseDesign("");
  return { ...base, elements };
}

describe("UI：组件变体矩阵", () => {
  test("按类型统计变体与手调，未用变体点名", () => {
    const design = designWith([
      makeElement({ type: "button", name: "主按钮", text: "开始", fill: "primary", color: "onPrimary", weight: 600, radius: 999 }),
      makeElement({ type: "button", name: "怪按钮", text: "点我", fill: "#123456", color: "text", weight: 400, radius: 4 }),
    ]);
    const rows = variantMatrix(design);
    const button = rows.find((r) => r.type === "button");
    expect(button?.total).toBe(2);
    expect(button?.cells.find((c) => c.key === "btn-primary")?.count).toBe(1);
    expect(button?.custom).toBe(1);
    expect(button?.unused).toContain("次按钮");
    expect(variantMatrixSummary(design)).toContain("手调样式");
  });
  test("空画板汇总诚实", () => {
    expect(variantMatrix(designWith([]))).toEqual([]);
    expect(variantMatrixSummary(designWith([]))).toContain("还没有");
  });
});

describe("UI：设计评审模式", () => {
  test("评分扣分与结论，报告含问题与清单", () => {
    const design = designWith([
      makeElement({ type: "button", name: "小按钮", text: "🚀 开始赚钱 99.9%", x: 16, y: 100, w: 60, h: 28 }),
    ]);
    const review = uiReview(design);
    expect(review.score).toBeLessThan(100);
    expect(review.findings.length).toBeGreaterThan(0);
    expect(review.verdict).toContain("条规则问题");
    const report = buildReviewReport(design, "青禾健康首页", "2026-12-19");
    expect(report).toContain("# 设计评审报告 · 青禾健康首页");
    expect(report).toContain("走查清单");
    expect(report).toContain(`${review.score} 分`);
  });
  test("空画板不假装可交付", () => {
    const review = uiReview(designWith([]));
    expect(review.checklistDone).toBeLessThan(review.checklistTotal);
  });
});

describe("视频：镜头清单核对", () => {
  const shots = [
    { id: 1, title: "开场", data: { seq: "1", seqLabel: "01", shotChecked: "1" } },
    { id: 2, title: "开场", data: { seq: "2", seqLabel: "02" } },
    { id: 3, title: "", data: { seq: "4", seqLabel: "04" } },
  ];
  test("勾选进度、重名与缺号点名", () => {
    const check = shotCheck(shots);
    expect(check.checkedCount).toBe(1);
    expect(check.percent).toBe(33);
    expect(check.seqIssues.join()).toContain("缺号：3");
    expect(check.rows[0]?.issues).toContain("标题重名");
    expect(check.rows[2]?.issues).toContain("没标题");
    expect(check.verdict).toContain("已核对 1/3");
  });
  test("步长编号不误报缺号，全核对结论", () => {
    const step = shotCheck([
      { id: 1, title: "a", data: { seq: "10", shotChecked: "1" } },
      { id: 2, title: "b", data: { seq: "20", shotChecked: "1" } },
      { id: 3, title: "c", data: { seq: "30", shotChecked: "1" } },
    ]);
    expect(step.seqIssues).toEqual([]);
    expect(step.verdict).toContain("全部核对完");
  });
  test("核对表导出含勾选与问题", () => {
    const sheet = buildShotCheckSheet(
      "小鹿短剧",
      shots.map((s) => ({ ...s, durationSec: 5, dialogue: "你好" })),
      "2026-12-19",
    );
    expect(sheet).toContain("# 镜头清单核对表 · 小鹿短剧");
    expect(sheet).toContain("| ✓ | 01 | 开场 | 5s | 你好 | 标题重名 |");
  });
});

describe("视频：字幕时间轴微调", () => {
  test("偏移钳制与序列化", () => {
    expect(subOffsetOf({ subOffset: "0.5" })).toBe(0.5);
    expect(subOffsetOf({ subOffset: "99" })).toBe(3);
    expect(subOffsetOf({ subOffset: "abc" })).toBe(0);
    expect(serializeSubOffset(0)).toBe("");
    expect(serializeSubOffset(-0.30000004)).toBe("-0.3");
  });
  test("cue 平移不越过 0 且保持时长", () => {
    expect(applySubOffset({ start: 5, end: 9 }, 0.5)).toEqual({ start: 5.5, end: 9.5 });
    expect(applySubOffset({ start: 0.2, end: 3 }, -0.5).start).toBe(0);
    expect(applySubOffset({ start: 5, end: 9 }, 0)).toEqual({ start: 5, end: 9 });
  });
  test("SRT/ASS 共用 cue 带微调，汇总点名", () => {
    const cues = subtitleCuesOf(
      [{ durationSec: 5, data: { dialogue: "你好", subOffset: "0.5" }, audios: [] }],
      [{ start: 0, end: 5 }],
    );
    expect(cues[0]?.start).toBe(0.5);
    expect(cues[0]?.end).toBe(5.5);
    expect(subTimingSummary([{ data: { dialogue: "你好", subOffset: "0.5" } }])).toContain("1 句已微调");
  });
});

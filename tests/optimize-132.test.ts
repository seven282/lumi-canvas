// v1.3.2 round: gantt + card dependencies, prompt translation +
// batch style unification, smart naming + project templates,
// variant matrix + design review, shot check-off + subtitle timing.
import { describe, expect, test } from "bun:test";
import { ganttModel, ganttRangeLabel } from "../client/src/lib/card-gantt";
import { dependsOnOf, dependentsOf, serializeDeps, type DepCard } from "../client/src/lib/card-deps";
import { canTranslate, defaultTranslateTarget, detectPromptLanguage } from "../client/src/lib/prompt-translate";
import { styleUnifyJobs, styleUnifyPresetOf } from "../client/src/lib/style-unify";
import { isGenericTitle, smartNamePlan, smartNameSummary } from "../client/src/lib/smart-name";
import { PROJECT_TEMPLATES } from "../client/src/lib/project-templates";
import { PROJECT_TEMPLATE_KEYS, projectTemplateSeeds } from "../server/src/project-templates";
import { makeElement, type UiDesign } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";
import { variantMatrix, variantMatrixSummary } from "../client/src/lib/ui-variant-matrix";
import { buildReviewReport, uiReview } from "../client/src/lib/ui-review";
import { applySubOffset, subOffsetOf } from "../client/src/lib/subtitle-timing";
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

  test("序列化去重", () => {
    expect(serializeDeps([1, 1, 2, -3])).toBe("1,2");
  });
  test("依赖读取与反向等待", () => {
    expect(dependsOnOf(cards[2]!)).toEqual([2, 99]);
    expect(dependentsOf(cards, 1).map((c) => c.id)).toEqual([2]);
    expect(dependentsOf(cards, 4).map((c) => c.id)).toEqual([5]);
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

describe("视频：字幕时间轴微调", () => {

  test("偏移读取钳制", () => {
    expect(subOffsetOf({ subOffset: "0.5" })).toBe(0.5);
    expect(subOffsetOf({ subOffset: "9" })).toBe(3);
    expect(subOffsetOf({})).toBe(0);
    const cues = subtitleCuesOf([{ durationSec: 3, data: { dialogue: "等我一下。" }, audios: [] }], [{ start: 0, end: 3 }]);
    expect(cues.length).toBeGreaterThan(0);
    expect(cues[0]?.text).toContain("等我一下");
  });
  test("cue 平移不越过 0 且保持时长", () => {
    expect(applySubOffset({ start: 5, end: 9 }, 0.5)).toEqual({ start: 5.5, end: 9.5 });
    expect(applySubOffset({ start: 0.2, end: 3 }, -0.5).start).toBe(0);
    expect(applySubOffset({ start: 5, end: 9 }, 0)).toEqual({ start: 5, end: 9 });
  });

});

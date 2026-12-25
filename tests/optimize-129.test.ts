// v1.2.9 round: card status marks + presentation mode, prompt
// scoring + batch generation sizes, smart cover + project health,
// component state matrix + export preflight, printable shot list
// + dialogue word counts, centralised server validation.
import { describe, expect, test } from "bun:test";
import {
  CARD_STATUSES,
  cardStatusCounts,
  cardStatusOf,
  cardStatusProgress,
  isCardStatusKey,
  nextCardStatus,
} from "../client/src/lib/card-status";
import {
  presentationLabel,
  presentationOrder,
  presentationProgress,
  presentationStep,
} from "../client/src/lib/presentation";
import { scorePrompt } from "../client/src/lib/prompt-score";
import {
  GEN_SIZE_PRESETS,
  genOrientationOf,
  genSizeOf,
  genSizePatches,
} from "../client/src/lib/gen-size";
import {
  projectHealth,
  smartCoverCandidates,
} from "../client/src/lib/project-health";
import {
  exportPreflight,
  preflightVerdict,
  stateMatrix,
  stateMatrixSummary,
} from "../client/src/lib/ui-state-matrix";
import {
  dialogueChars,
  dialogueSeconds,
  dialogueStats,
} from "../client/src/lib/dialogue-stats";
import { buildShotListHtml } from "../client/src/lib/shot-list-print";
import { escapeHtml } from "../client/src/lib/primitives";
import { makeElement } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";
import {
  boardNameSchema,
  cardHeightSchema,
  cardWidthSchema,
  idSchema,
  instructionSchema,
  labelSchema,
  orientationSchema,
} from "../server/src/validation";

describe("画布：卡片状态标记与演示模式", () => {
  const node = (kind: string, status = ""): { kind: string; data: Record<string, string> } => ({
    kind,
    data: status ? { status } : {},
  });
  test("状态解析、未知降级、循环切换", () => {
    expect(cardStatusOf({ status: "doing" })?.label).toBe("进行中");
    expect(cardStatusOf({ status: "乱写" })).toBeNull();
    expect(cardStatusOf({})).toBeNull();
    expect(isCardStatusKey("done")).toBe(true);
    expect(isCardStatusKey("")).toBe(false);
    expect(nextCardStatus({})).toBe("todo");
    expect(nextCardStatus({ status: "todo" })).toBe("doing");
    expect(nextCardStatus({ status: "done" })).toBe("");
    expect(CARD_STATUSES).toHaveLength(4);
  });
  test("状态计数含未标记、框不算，完成率按已标记算", () => {
    const nodes = [
      node("image", "done"),
      node("shot", "done"),
      node("shot", "doing"),
      node("text"),
      node("frame", "done"),
    ];
    const counts = cardStatusCounts(nodes);
    expect(counts.find((c) => c.key === "done")?.count).toBe(2);
    expect(counts.find((c) => c.key === "none")?.count).toBe(1);
    expect(cardStatusProgress(nodes)).toBeCloseTo(2 / 3);
    expect(cardStatusProgress([node("text")])).toBeNull();
    expect(cardStatusProgress([])).toBeNull();
  });
  const pnode = (
    id: number,
    kind: string,
    x: number,
    y: number,
    data: Record<string, string> = {},
  ) => ({ id, kind, x, y, data });
  test("演示顺序：镜头按时间线在前，其余阅读序，隐藏与框不参加", () => {
    const nodes = [
      pnode(1, "image", 300, 0),
      pnode(2, "shot", 0, 500),
      pnode(3, "image", 0, 0),
      pnode(4, "shot", 300, 500),
      pnode(5, "image", 0, 900, { hidden: "1" }),
      pnode(6, "frame", 0, 0),
    ];
    const shots = [nodes[3]!, nodes[1]!];
    expect(presentationOrder(nodes, shots).map((n) => n.id)).toEqual([
      4, 2, 3, 1,
    ]);
    expect(presentationOrder([], [])).toEqual([]);
  });
  test("演示步进环绕、标签与进度", () => {
    expect(presentationStep(0, 1, 3)).toBe(1);
    expect(presentationStep(2, 1, 3)).toBe(0);
    expect(presentationStep(0, -1, 3)).toBe(2);
    expect(presentationStep(0, 1, 0)).toBe(-1);
    expect(presentationLabel(1, 5)).toBe("第 2 / 5 张");
    expect(presentationLabel(0, 0)).toContain("没有");
    expect(presentationProgress(0, 4)).toBe(0.25);
    expect(presentationProgress(9, 4)).toBe(1);
    expect(presentationProgress(0, 0)).toBe(0);
  });
});

describe("生成：提示词评分与批量改尺寸", () => {
  test("完整提示词高分，单薄提示词给出缺项建议", () => {
    const full = scorePrompt(
      "一只圆滚滚的小鹿挥手打招呼，开心微笑，浅色纯背景，暖色柔光，3D毛绒质感，全身居中留白，不要文字保持角色一致",
    );
    expect(full.score).toBeGreaterThanOrEqual(85);
    expect(full.grade).toBe("很完整");
    expect(full.dimensions.every((d) => d.hit)).toBe(true);
    const thin = scorePrompt("小鹿");
    expect(thin.score).toBeLessThan(40);
    expect(thin.suggestions.length).toBeGreaterThan(0);
    expect(scorePrompt("").score).toBe(0);
    expect(scorePrompt("").grade).toBe("还没写");
    const long = scorePrompt("小鹿".repeat(120));
    expect(long.suggestions.some((s) => s.includes("有点长"))).toBe(true);
  });
  test("尺寸预设解析与方向映射", () => {
    expect(GEN_SIZE_PRESETS).toHaveLength(5);
    expect(genSizeOf("9:16")?.orientation).toBe("portrait");
    expect(genSizeOf("乱写")).toBeNull();
    expect(genOrientationOf({ genSize: "16:9" })).toBe("landscape");
    expect(genOrientationOf({})).toBeNull();
  });
  test("批量改尺寸：比例对、面积近似、未知预设不动", () => {
    const targets: { id: number; w: number; h: number; data: Record<string, string> }[] = [
      { id: 1, w: 300, h: 300, data: { tags: "夜景" } },
      { id: 2, w: 200, h: 400, data: {} },
    ];
    const patches = genSizePatches(targets, "16:9");
    expect(patches).toHaveLength(2);
    for (const patch of patches) {
      expect(patch.w / patch.h).toBeCloseTo(16 / 9, 1);
      expect(patch.data.genSize).toBe("16:9");
    }
    expect(patches[0]!.data.tags).toBe("夜景");
    expect(genSizePatches(targets, "不存在")).toEqual([]);
    const tiny = genSizePatches([{ id: 3, w: 40, h: 24, data: {} }], "9:16");
    expect(tiny[0]!.w).toBeGreaterThanOrEqual(40);
    expect(tiny[0]!.h).toBeGreaterThanOrEqual(24);
  });
});

describe("资产：智能封面与项目健康度", () => {
  const node = (
    id: number,
    title: string,
    data: Record<string, string> = {},
    extra: Partial<{ kind: string; imageUrl: string | null; w: number; h: number; updatedAt: string }> = {},
  ) => ({
    id,
    kind: extra.kind ?? "image",
    title,
    data,
    imageUrl: extra.imageUrl ?? null,
    w: extra.w ?? 300,
    h: extra.h ?? 300,
    updatedAt: extra.updatedAt ?? "2026-12-01T00:00:00.000Z",
  });
  const tagsOf = (n: { data: Record<string, string> }) =>
    (n.data.tags ?? "").split(",").filter(Boolean);
  test("健康度：整齐满分附近，问题越多分越低，空项目明说", () => {
    const tidy = [
      node(1, "定稿图", { tags: "定稿", prompt: "x", status: "done" }, { imageUrl: "u" }),
      node(2, "镜头一", { tags: "镜头", scene: "森林", status: "doing" }, { kind: "shot" }),
    ];
    const good = projectHealth(tidy, [{ fromId: 1, toId: 2 }], tagsOf);
    expect(good.score).toBeGreaterThanOrEqual(90);
    expect(good.progress).toBe(0.5);
    const messy = projectHealth(
      [node(1, ""), node(2, ""), node(3, "同名", { hidden: "1" })],
      [],
      tagsOf,
    );
    expect(messy.score).toBeLessThan(good.score);
    expect(messy.issues.length).toBeGreaterThan(0);
    expect(projectHealth([], [], tagsOf).grade).toBe("空项目");
  });
  test("智能封面：收藏+定稿标签优先并说明理由，隐藏与无图不参选", () => {
    const nodes = [
      node(1, "普通图", {}, { imageUrl: "u1" }),
      node(2, "定稿图", { favorite: "1", tags: "定稿", status: "done" }, { imageUrl: "u2" }),
      node(3, "隐藏图", { favorite: "1" }, { imageUrl: "u3" }),
      node(4, "文字卡", { favorite: "1" }, { kind: "text" }),
    ];
    nodes[2]!.data.hidden = "1";
    const covers = smartCoverCandidates(nodes, [{ fromId: 2, toId: 1 }], tagsOf);
    expect(covers[0]!.nodeId).toBe(2);
    expect(covers[0]!.reasons.join()).toContain("已收藏");
    expect(covers.map((c) => c.nodeId)).not.toContain(3);
    expect(covers.map((c) => c.nodeId)).not.toContain(4);
    expect(smartCoverCandidates([], [], tagsOf)).toEqual([]);
  });
});

describe("UI：组件状态矩阵与导出预检", () => {
  test("矩阵按类型统计状态并指出缺项", () => {
    const design = parseDesign("");
    design.elements = [
      makeElement({ type: "button", name: "主按钮", x: 16, y: 100, w: 200, h: 50 }),
      makeElement({ type: "button", name: "主按钮按下", x: 16, y: 170, w: 200, h: 50, state: "pressed" }),
      makeElement({ type: "text", name: "标题", x: 16, y: 240, w: 200, h: 24, text: "你好" }),
      makeElement({ type: "toggle", name: "开关", x: 16, y: 300, w: 52, h: 32, hidden: true }),
    ];
    const rows = stateMatrix(design);
    const button = rows.find((r) => r.type === "button")!;
    expect(button.counts).toEqual({ default: 1, pressed: 1, disabled: 0 });
    expect(button.missing).toEqual(["disabled"]);
    expect(rows.find((r) => r.type === "text")!.missing).toEqual([]);
    expect(rows.find((r) => r.type === "toggle")).toBeUndefined();
    expect(stateMatrixSummary(design)).toContain("按钮缺禁用态");
    const blank = parseDesign("");
    blank.elements = [];
    expect(stateMatrixSummary(blank)).toContain("空的");
  });
  test("预检分错误与建议：超框是错误，空文字/重名/状态缺项是建议", () => {
    const design = parseDesign("");
    design.elements = [
      makeElement({ type: "button", name: "按钮", x: 16, y: 100, w: 200, h: 50, text: "" }),
      makeElement({ type: "button", name: "按钮", x: 300, y: 100, w: 200, h: 50, text: "确定" }),
    ];
    const issues = exportPreflight(design);
    const byKey = Object.fromEntries(issues.map((i) => [i.key, i.severity]));
    expect(byKey["out-of-frame"]).toBe("error");
    expect(byKey["empty-text"]).toBe("warn");
    expect(byKey["duplicate-name"]).toBe("warn");
    expect(byKey["state-gaps"]).toBe("warn");
    expect(preflightVerdict(issues)).toContain("必须修");
    const blankDesign = parseDesign("");
    blankDesign.elements = [];
    const empty = exportPreflight(blankDesign);
    expect(empty[0]!.severity).toBe("error");
    const clean = parseDesign("");
    clean.elements = [
      makeElement({ type: "button", name: "确定", x: 16, y: 100, w: 200, h: 50, text: "确定" }),
      makeElement({ type: "button", name: "确定按下", x: 16, y: 170, w: 200, h: 50, text: "确定", state: "pressed" }),
      makeElement({ type: "button", name: "确定禁用", x: 16, y: 240, w: 200, h: 50, text: "确定", state: "disabled" }),
    ];
    expect(exportPreflight(clean)).toEqual([]);
    expect(preflightVerdict([])).toContain("全部通过");
  });
});

describe("视频：镜头清单打印版与台词字数统计", () => {
  test("字数不含空白，朗读时长按 4.5 字/秒", () => {
    expect(dialogueChars("你好 世界\n呀")).toBe(5);
    expect(dialogueSeconds("一二三四五六七八九")).toBe(2);
    expect(dialogueChars("")).toBe(0);
  });
  test("统计汇总：总字数、超时镜、最长镜", () => {
    const shots: { title: string; data: Record<string, string> }[] = [
      { title: "开场", data: { dialogue: "早上好呀", duration: "3" } },
      { title: "长台词", data: { dialogue: "这是一句很长很长的台词需要说很久很久", duration: "2" } },
      { title: "无台词", data: { duration: "4" } },
    ];
    const stats = dialogueStats(shots, (s) => Number(s.data.duration) || 0);
    expect(stats.totalChars).toBe(4 + 18);
    expect(stats.shotsWithDialogue).toBe(2);
    expect(stats.overCount).toBe(1);
    expect(stats.longestIndex).toBe(1);
    expect(stats.summary).toContain("超过镜头时长");
    expect(dialogueStats([], () => 0).summary).toContain("还没有镜头");
    expect(
      dialogueStats([{ title: "a", data: {} }], () => 3).summary,
    ).toContain("还没有台词");
  });
  test("打印版 HTML 转义用户文字、带打印样式与字数", () => {
    const html = buildShotListHtml(
      "小鹿<lumi>",
      [
        {
          seq: "S01",
          title: "挥手<script>",
          scene: "森林",
          action: "打招呼",
          camera: "中景",
          dialogue: "你好呀",
          sound: "鸟鸣",
          duration: "3s",
          status: "已完成",
          thumbDataUrl: "data:image/png;base64,AAA",
        },
        {
          seq: "S02", title: "", scene: "", action: "", camera: "",
          dialogue: "", sound: "", duration: "", status: "",
        },
      ],
      "2026/12/19",
    );
    expect(html).toContain("@media print");
    expect(html).toContain("小鹿&lt;lumi&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("3 字");
    expect(html).toContain("无图");
    expect(html).toContain("已完成");
    expect(escapeHtml(`a&b<c>"d'`)).toBe("a&amp;b&lt;c&gt;&quot;d&#39;");
    expect(buildShotListHtml("空项目", [], "今天")).toContain("还没有镜头");
  });
});

describe("工程：服务端校验集中", () => {
  test("集中 schema 保持原有限制", () => {
    expect(idSchema.parse(3)).toBe(3);
    expect(() => idSchema.parse(1.5)).toThrow();
    expect(boardNameSchema.parse(" 小鹿 ")).toBe("小鹿");
    expect(() => boardNameSchema.parse("")).toThrow();
    expect(() => boardNameSchema.parse("x".repeat(61))).toThrow();
    expect(labelSchema.parse("视角一")).toBe("视角一");
    expect(instructionSchema.parse(undefined)).toBe("");
    expect(orientationSchema.parse("portrait")).toBe("portrait");
    expect(() => orientationSchema.parse("wide")).toThrow();
    expect(cardWidthSchema.parse(300)).toBe(300);
    expect(() => cardWidthSchema.parse(39)).toThrow();
    expect(() => cardHeightSchema.parse(23)).toThrow();
  });
});

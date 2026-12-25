// v1.2.8 round: batch stacking + canvas background, prompt
// favourites + preset comparison, tag cloud + cleanup
// suggestions, safe-area preview + touch check, emotion curve
// + export naming rules.
import { describe, expect, test } from "bun:test";
import {
  CANVAS_BG_PRESETS,
  batchStackPatches,
  canvasBgOf,
  nextCanvasBg,
} from "../client/src/lib/canvas-appearance";
import {
  isPromptFavorite,
  normalizePromptEntry,
  parsePromptFavorites,
  togglePromptFavorite,
} from "../client/src/lib/prompt-history";
import {
  compareGenPresets,
  type GenPreset,
} from "../client/src/lib/generation-presets";
import {
  cleanupSuggestions,
  tagCloud,
  tagCloudFontSize,
} from "../client/src/lib/asset-insights";
import {
  isInteractiveElement,
  isPhoneFrame,
  safeAreaIntrusions,
  safeAreaZones,
  touchTargetIssues,
} from "../client/src/lib/ui-safe-area";
import {
  emotionCurve,
  emotionLabel,
  emotionPolyline,
  emotionSummary,
  shotEmotionScore,
} from "../client/src/lib/emotion-curve";
import {
  EXPORT_NAMING_RULES,
  buildExportFileName,
  exportBaseName,
  exportNamingOf,
} from "../client/src/lib/export-naming";
import { exportFileName } from "../client/src/lib/save-file";
import { makeElement } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";

describe("画布：批量置顶/置底与背景色", () => {
  const all = [
    { id: 1, z: 1 },
    { id: 2, z: 5 },
    { id: 3, z: 3 },
    { id: 4, z: 9 },
  ];
  test("移到最上保持相对顺序且越过未选卡", () => {
    expect(batchStackPatches(all, [all[0]!, all[2]!], "front")).toEqual([
      { id: 1, z: 10 },
      { id: 3, z: 11 },
    ]);
  });
  test("移到最下保持相对顺序且低于未选卡", () => {
    expect(batchStackPatches(all, [all[3]!, all[1]!], "back")).toEqual([
      { id: 2, z: -1 },
      { id: 4, z: 0 },
    ]);
  });
  test("已在最上/最下不产生补丁，空选也不", () => {
    expect(batchStackPatches(all, [all[3]!], "front")).toEqual([]);
    expect(batchStackPatches(all, [all[0]!], "back")).toEqual([]);
    expect(batchStackPatches(all, [], "front")).toEqual([]);
  });
  test("全选时相对顺序不变、无补丁；z 不越界", () => {
    expect(batchStackPatches(all, all, "front")).toEqual([]);
    const edge = [
      { id: 1, z: 999_999 },
      { id: 2, z: 1_000_000 },
    ];
    expect(batchStackPatches(edge, [edge[0]!], "front")).toEqual([
      { id: 1, z: 1_000_000 },
    ]);
    const low = [
      { id: 1, z: -999_999 },
      { id: 2, z: -1_000_000 },
    ];
    expect(batchStackPatches(low, [low[0]!], "back")).toEqual([
      { id: 1, z: -1_000_000 },
    ]);
  });
  test("背景预设解析、未知降级、循环切换", () => {
    expect(canvasBgOf("paper").label).toBe("纸白");
    expect(canvasBgOf("不存在").key).toBe("default");
    expect(canvasBgOf(null).bg).toBeNull();
    expect(nextCanvasBg("default").key).toBe("ink");
    expect(nextCanvasBg(CANVAS_BG_PRESETS.at(-1)!.key).key).toBe("default");
    expect(nextCanvasBg("不存在").key).toBe("ink");
    for (const preset of CANVAS_BG_PRESETS.slice(1)) {
      expect(preset.bg).toMatch(/^#/);
      expect(preset.dot).toContain("rgba");
    }
  });
});

describe("生成：提示词收藏与参数对比", () => {
  test("收藏切换、去重、大小写不敏感、空句忽略", () => {
    let list = togglePromptFavorite([], "  挥手  打招呼 ");
    expect(list).toEqual(["挥手 打招呼"]);
    expect(isPromptFavorite(list, "挥手 打招呼")).toBe(true);
    list = togglePromptFavorite(list, "挥手 打招呼");
    expect(list).toEqual([]);
    expect(togglePromptFavorite([], "   ")).toEqual([]);
    expect(normalizePromptEntry(" a\n b ")).toBe("a b");
  });
  test("收藏解析防坏数据与重复", () => {
    expect(parsePromptFavorites(null)).toEqual([]);
    expect(parsePromptFavorites("not json")).toEqual([]);
    expect(parsePromptFavorites('{"a":1}')).toEqual([]);
    expect(parsePromptFavorites('["挥手","挥手",1,"","夜景"]')).toEqual([
      "挥手",
      "夜景",
    ]);
  });
  const base: GenPreset = {
    name: "A",
    instruction: "挥手",
    orientation: "portrait",
    seed: "42",
    useReference: true,
    referenceWeight: 80,
  };
  test("参数对比标出差异行，旧预设缺权重按默认", () => {
    const rows = compareGenPresets(base, {
      ...base,
      name: "B",
      orientation: "landscape",
      seed: "",
      useReference: false,
      referenceWeight: undefined,
      styleStrength: 90,
    });
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(byKey.instruction!.differs).toBe(false);
    expect(byKey.orientation).toMatchObject({ a: "竖版", b: "横版", differs: true });
    expect(byKey.seed).toMatchObject({ a: "42", b: "随机", differs: true });
    expect(byKey.reference).toMatchObject({ a: "开", b: "关", differs: true });
    expect(byKey.referenceWeight).toMatchObject({ a: "80", b: "默认 70", differs: true });
    expect(byKey.styleStrength).toMatchObject({ a: "默认 50", b: "90", differs: true });
    expect(compareGenPresets(base, base).every((r) => !r.differs)).toBe(true);
    expect(
      compareGenPresets({ ...base, instruction: "" }, base)[0],
    ).toMatchObject({ a: "（空）", differs: true });
  });
});

describe("资产：标签云与智能清理", () => {
  const node = (
    id: number,
    title: string,
    data: Record<string, string> = {},
    kind = "image",
  ) => ({ id, kind, title, data, imageUrl: null as string | null });
  const tagsOf = (n: { data: Record<string, string> }) =>
    (n.data.tags ?? "").split(",").filter(Boolean);
  test("标签云按卡数排序、权重归一、同卡重复标签只算一次", () => {
    const cloud = tagCloud(
      [
        node(1, "a", { tags: "夜景,定稿,夜景" }),
        node(2, "b", { tags: "夜景" }),
        node(3, "c", { tags: "定稿" }),
        node(4, "d", { tags: "表情" }),
      ],
      tagsOf,
    );
    expect(cloud.map((e) => [e.tag, e.count])).toEqual([
      ["定稿", 2],
      ["夜景", 2],
      ["表情", 1],
    ]);
    expect(cloud[0]!.weight).toBe(1);
    expect(cloud.at(-1)!.weight).toBe(0);
    expect(tagCloud([], tagsOf)).toEqual([]);
    expect(tagCloud([node(1, "a", { tags: "x" })], tagsOf)[0]!.weight).toBe(0.5);
    expect(tagCloudFontSize(0)).toBe(11);
    expect(tagCloudFontSize(1)).toBe(17);
    expect(tagCloudFontSize(9)).toBe(17);
    expect(tagCloudFontSize(-9)).toBe(11);
  });
  test("清理建议分组且只报非空组", () => {
    const nodes = [
      node(1, "", { tags: "夜景" }),
      node(2, "同名", {}),
      node(3, "同名", { hidden: "1", prompt: "x" }),
      node(4, "有内容", { tags: "定稿", scene: "森林" }, "shot"),
      node(5, "框", {}, "frame"),
    ];
    const suggestions = cleanupSuggestions(
      nodes,
      [{ fromId: 4, toId: 1 }],
      tagsOf,
    );
    const byKey = Object.fromEntries(suggestions.map((s) => [s.key, s.nodeIds]));
    expect(byKey.untitled).toEqual([1]);
    expect(byKey.untagged).toEqual([2, 3]);
    expect(byKey.hidden).toEqual([3]);
    expect(byKey.unconnected).toEqual([2, 3]);
    expect(byKey["duplicate-title"]).toEqual([2, 3]);
    expect(byKey.empty).toEqual([1, 2]);
    expect(
      cleanupSuggestions(
        [{ ...node(9, "好卡", { tags: "定稿", prompt: "x" }), imageUrl: "u" }],
        [{ fromId: 9, toId: 9 }],
        tagsOf,
      ),
    ).toEqual([]);
  });
});

describe("UI：安全区预览与触控区检查", () => {
  test("手机画板有上下安全区，桌面画板没有", () => {
    expect(isPhoneFrame({ w: 390 })).toBe(true);
    expect(isPhoneFrame({ w: 1440 })).toBe(false);
    const zones = safeAreaZones({ w: 390, h: 844 });
    expect(zones.map((z) => [z.key, z.y, z.h])).toEqual([
      ["top", 0, 59],
      ["bottom", 810, 34],
    ]);
    expect(safeAreaZones({ w: 1440, h: 900 })).toEqual([]);
  });
  test("侵入安全区与小触控目标被点名，标签栏与隐藏不算", () => {
    const design = parseDesign("");
    design.elements = [
      makeElement({ type: "button", name: "顶部按钮", x: 16, y: 30, w: 120, h: 50 }),
      makeElement({ type: "button", name: "底部按钮", x: 16, y: 730, w: 120, h: 90 }),
      makeElement({ type: "button", name: "标签栏按钮", x: 16, y: 770, w: 60, h: 49 }),
      makeElement({ type: "icon", name: "小图标", x: 16, y: 200, w: 28, h: 28 }),
      makeElement({ type: "text", name: "小文字", x: 16, y: 260, w: 80, h: 20 }),
      makeElement({ type: "button", name: "隐藏按钮", x: 16, y: 10, w: 30, h: 30, hidden: true }),
      makeElement({ type: "button", name: "正常按钮", x: 16, y: 320, w: 200, h: 50 }),
    ];
    // 标签栏按钮 y=770 在标签栏区（844-83=761 以下）不算侵入。
    expect(safeAreaIntrusions(design).map((e) => e.name)).toEqual([
      "顶部按钮",
      "底部按钮",
    ]);
    const issues = touchTargetIssues(design);
    expect(issues.map((i) => i.name)).toEqual(["小图标"]);
    expect(issues[0]!.detail).toContain("28×28");
    expect(isInteractiveElement(design.elements[0]!)).toBe(true);
    expect(isInteractiveElement(design.elements[4]!)).toBe(false);
    const desktop = parseDesign("");
    desktop.frame = { preset: "desktop", w: 1440, h: 900 };
    desktop.elements = design.elements;
    expect(safeAreaIntrusions(desktop)).toEqual([]);
  });
});

describe("视频：情绪曲线与导出命名", () => {
  const shot = (title: string, data: Record<string, string> = {}) => ({
    title,
    data,
  });
  test("情绪分按文案词估算并夹在 ±100", () => {
    expect(shotEmotionScore(shot("开心挥手", { dialogue: "阳光下拥抱" }))).toBeGreaterThan(45);
    expect(shotEmotionScore(shot("雨夜迷路", { scene: "黑暗里怕黑" }))).toBeLessThan(-45);
    expect(shotEmotionScore(shot("普通镜头"))).toBe(0);
    expect(
      shotEmotionScore(shot("开心笑温暖治愈拥抱阳光团聚胜利感动希望微笑")),
    ).toBe(100);
    expect(emotionLabel(60)).toBe("高光");
    expect(emotionLabel(20)).toBe("明亮");
    expect(emotionLabel(0)).toBe("平静");
    expect(emotionLabel(-20)).toBe("低沉");
    expect(emotionLabel(-60)).toBe("紧张");
  });
  test("曲线汇总：高潮位置、偏平、回落", () => {
    const arc = emotionCurve([
      shot("雨夜迷路"),
      shot("普通"),
      shot("开心团聚拥抱"),
    ]);
    const summary = emotionSummary(arc);
    expect(summary.peakIndex).toBe(2);
    expect(summary.valleyIndex).toBe(0);
    expect(summary.verdict).toContain("最后一镜");
    expect(emotionSummary(emotionCurve([shot("a"), shot("b")])).verdict).toContain("偏平");
    expect(
      emotionSummary(
        emotionCurve([shot("开心团聚"), shot("普通"), shot("雨夜迷路怕黑")]),
      ).verdict,
    ).toContain("回落");
    expect(emotionSummary([]).verdict).toContain("还没有");
    expect(emotionSummary(emotionCurve([shot("开心")])).verdict).toContain("只有一镜");
    expect(
      emotionSummary(
        emotionCurve([shot("雨夜"), shot("开心团聚拥抱"), shot("阳光微笑")]),
      ).verdict,
    ).toContain("起伏");
  });
  test("折线坐标映射与单点居中", () => {
    expect(emotionPolyline([], 100, 50)).toBe("");
    const pts = emotionPolyline(
      [
        { index: 0, score: 100, label: "高光" },
        { index: 1, score: -100, label: "紧张" },
      ],
      106,
      56,
      6,
    );
    expect(pts).toBe("6.0,6.0 100.0,50.0");
    expect(
      emotionPolyline([{ index: 0, score: 0, label: "平静" }], 100, 50),
    ).toBe("50.0,25.0");
  });
  test("命名规则五种形状与未知降级", () => {
    const args = {
      project: "小鹿lumi",
      label: "分镜表",
      ext: "csv",
      stamp: "20261219",
    };
    expect(buildExportFileName({ ...args, rule: "project-label-date" })).toBe("小鹿lumi-分镜表-20261219.csv");
    expect(buildExportFileName({ ...args, rule: "label-project-date" })).toBe("分镜表-小鹿lumi-20261219.csv");
    expect(buildExportFileName({ ...args, rule: "date-project-label" })).toBe("20261219-小鹿lumi-分镜表.csv");
    expect(buildExportFileName({ ...args, rule: "project-label" })).toBe("小鹿lumi-分镜表.csv");
    expect(buildExportFileName({ ...args, rule: "label-date" })).toBe("分镜表-20261219.csv");
    expect(exportNamingOf("label-date")).toBe("label-date");
    expect(exportNamingOf("乱写")).toBe("project-label-date");
    expect(exportNamingOf(null)).toBe("project-label-date");
    expect(EXPORT_NAMING_RULES).toHaveLength(5);
    expect(
      exportFileName("小鹿lumi", "分镜表", "csv", "label-date", "20261219"),
    ).toBe("分镜表-20261219.csv");
    expect(
      exportFileName("a/b", "资产包", "zip", "project-label-date", "20261219"),
    ).toBe("a-b-资产包-20261219.zip");
  });
});

describe("exportBaseName (v1.7.10 dedup)", () => {
  test("board name alone, scoped exports append the label", () => {
    expect(exportBaseName({ name: "小鹿lumi" })).toBe("小鹿lumi");
    expect(exportBaseName({ name: "小鹿lumi" }, null)).toBe("小鹿lumi");
    expect(exportBaseName({ name: "小鹿lumi" }, { label: "分镜表" })).toBe("小鹿lumi-分镜表");
  });
});

// v1.2.7 round: custom shortcuts + grid density, generation
// strength sliders, colour filter + format conversion, UI grid
// system + component docs, bilingual subtitles + numbering rules.
import { describe, expect, test } from "bun:test";
import {
  DEFAULT_SHORTCUTS,
  gridDensityOf,
  gridSpacing,
  isDefaultShortcuts,
  nextGridDensity,
  normalizeShortcutKey,
  parseShortcuts,
  rebindShortcut,
  shortcutActionOf,
} from "../client/src/lib/shortcuts";
import {
  DEFAULT_GEN_STRENGTH,
  applyGenStrength,
  parseGenStrength,
  referenceWeightSuffix,
  strengthLabel,
  stripGenStrength,
  styleStrengthSuffix,
} from "../client/src/lib/gen-strength";
import {
  buildSearchIndex,
  matchesAllTerms,
  parseSearchQuery,
  searchColorOf,
  searchIndexQuery,
} from "../client/src/lib/search-index";
import {
  encoderQuality,
  filenameForFormat,
  formatMeta,
  imageFormatOf,
} from "../client/src/lib/image-format";
import {
  gridColumns,
  gridEdges,
  gridPresetOf,
  offGridCount,
  snapDesignToGrid,
  snapElementToGrid,
} from "../client/src/lib/ui-grid";
import { buildComponentDocs } from "../client/src/lib/ui-docs";
import { makeElement } from "../client/src/lib/ui-design";
import { parseDesign } from "../client/src/lib/ui-design-io";
import {
  NUMBERING_PRESETS,
  isDefaultNumbering,
  normalizeNumbering,
  numberingPreview,
  parseNumbering,
  shotLabelAt,
  shotNumberAt,
} from "../client/src/lib/shot-numbering";
import {
  buildAss,
  subtitleCuesOf,
  subtitleStyleOf,
  translationCoverage,
} from "../client/src/lib/timeline-keyframes";
import { buildSrt } from "../client/src/lib/video";
import { parseGenPresets, upsertGenPreset } from "../client/src/lib/generation-presets";

describe("custom shortcuts", () => {
  test("defaults resolve and = counts as +", () => {
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "v")).toBe("select");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "H")).toBe("hand");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "=")).toBe("zoomIn");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "-")).toBe("zoomOut");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "0")).toBe("fit");
    expect(shortcutActionOf(DEFAULT_SHORTCUTS, "x")).toBeNull();
    expect(isDefaultShortcuts(DEFAULT_SHORTCUTS)).toBe(true);
  });
  test("rebind works, conflicts and reserved keys are refused", () => {
    const ok = rebindShortcut(DEFAULT_SHORTCUTS, "hand", "g");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(shortcutActionOf(ok.bindings, "g")).toBe("hand");
      expect(shortcutActionOf(ok.bindings, "h")).toBeNull();
      expect(isDefaultShortcuts(ok.bindings)).toBe(false);
    }
    const conflict = rebindShortcut(DEFAULT_SHORTCUTS, "hand", "v");
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.reason).toContain("选择工具");
    expect(rebindShortcut(DEFAULT_SHORTCUTS, "hand", "?").ok).toBe(false);
    expect(rebindShortcut(DEFAULT_SHORTCUTS, "hand", "ab").ok).toBe(false);
    expect(rebindShortcut(DEFAULT_SHORTCUTS, "hand", " ").ok).toBe(false);
    expect(normalizeShortcutKey("Escape")).toBeNull();
  });
  test("persisted bindings parse defensively", () => {
    expect(parseShortcuts(null)).toEqual(DEFAULT_SHORTCUTS);
    expect(parseShortcuts("not json")).toEqual(DEFAULT_SHORTCUTS);
    expect(parseShortcuts('{"hand":"g","text":"g"}').hand).toBe("g");
    expect(parseShortcuts('{"hand":"g","text":"g"}').text).toBe("t");
    expect(parseShortcuts('{"hand":"??"}').hand).toBe("h");
    expect(parseShortcuts('{"evil":"x"}')).toEqual(DEFAULT_SHORTCUTS);
  });
  test("grid density spacing and cycling", () => {
    expect(gridDensityOf("dense")).toBe("dense");
    expect(gridDensityOf("bogus")).toBe("standard");
    expect(gridDensityOf(null)).toBe("standard");
    expect(gridSpacing("standard")).toBe(26);
    expect(gridSpacing("off")).toBe(0);
    expect(nextGridDensity("standard")).toBe("dense");
    expect(nextGridDensity("off")).toBe("standard");
  });
});

describe("generation strength", () => {
  test("defaults compose nothing", () => {
    expect(applyGenStrength("小鹿微笑", DEFAULT_GEN_STRENGTH, true)).toBe("小鹿微笑");
    expect(referenceWeightSuffix(70, true)).toBe("");
    expect(styleStrengthSuffix(50)).toBe("");
    expect(referenceWeightSuffix(100, false)).toBe("");
  });
  test("bands compose distinct prompt language", () => {
    expect(referenceWeightSuffix(0, true)).toContain("loose inspiration");
    expect(referenceWeightSuffix(100, true)).toContain("exactly");
    expect(styleStrengthSuffix(0)).toContain("subtle");
    expect(styleStrengthSuffix(100)).toContain("extreme");
    expect(strengthLabel(0)).toBe("很弱");
    expect(strengthLabel(50)).toBe("适中");
    expect(strengthLabel(100)).toBe("很强");
  });
  test("apply is idempotent and strip removes phrases", () => {
    const once = applyGenStrength("小鹿", { referenceWeight: 100, styleStrength: 90, styleRefWeight: 50 }, true);
    const twice = applyGenStrength(once, { referenceWeight: 100, styleStrength: 90, styleRefWeight: 50 }, true);
    expect(twice).toBe(once);
    expect(stripGenStrength(once)).toBe("小鹿");
    const changed = applyGenStrength(once, { referenceWeight: 10, styleStrength: 50, styleRefWeight: 50 }, true);
    expect(changed).toContain("loose inspiration");
    expect(changed).not.toContain("exactly");
  });
  test("parse clamps and defaults", () => {
    expect(parseGenStrength(null)).toEqual(DEFAULT_GEN_STRENGTH);
    expect(parseGenStrength('{"referenceWeight":999,"styleStrength":-5}'))
      .toEqual({ referenceWeight: 100, styleStrength: 0, styleRefWeight: 50 }); // v1.4.4 风格参考权重默认 50
    expect(parseGenStrength("junk")).toEqual(DEFAULT_GEN_STRENGTH);
  });
  test("presets carry strength and old presets still load", () => {
    const saved = upsertGenPreset([], {
      name: "强参考", instruction: "小鹿", orientation: "portrait",
      seed: "", useReference: true, referenceWeight: 95, styleStrength: 20,
    });
    expect(saved[0]?.referenceWeight).toBe(95);
    const round = parseGenPresets(JSON.stringify(saved));
    expect(round[0]?.styleStrength).toBe(20);
    const old = parseGenPresets('[{"name":"旧","instruction":"x","orientation":"square","seed":"","useReference":true}]');
    expect(old[0]?.referenceWeight).toBeUndefined();
  });
});

describe("colour filter", () => {
  const index = buildSearchIndex([
    { id: 1, title: "小鹿定稿", tags: "定稿", kind: "subject", color: "rose", kindLabel: "主体", fieldValues: [] },
    { id: 2, title: "雨夜镜头", tags: "夜景", kind: "shot", color: "blue", kindLabel: "镜头", fieldValues: [] },
    { id: 3, title: "森林镜头", tags: "", kind: "shot", color: "rose", kindLabel: "镜头", fieldValues: [] },
  ]);
  test("chinese and english colour filters resolve", () => {
    expect(parseSearchQuery("颜色:玫红").colors).toEqual(["rose"]);
    expect(parseSearchQuery("color:蓝").colors).toEqual(["blue"]);
    expect(parseSearchQuery("颜色：红").colors).toEqual(["rose"]);
    expect(searchColorOf("VIOLET")).toBe("violet");
    expect(searchColorOf("不存在")).toBeNull();
  });
  test("filter narrows and combines with type and tags", () => {
    expect(searchIndexQuery(index, "颜色:玫红").map((h) => h.id)).toEqual([1, 3]);
    expect(searchIndexQuery(index, "类型:镜头 颜色:玫红").map((h) => h.id)).toEqual([3]);
    expect(searchIndexQuery(index, "颜色:玫红 #定稿").map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(index, "颜色:蓝 颜色:玫红").map((h) => h.id).sort()).toEqual([1, 2, 3]);
  });
  test("unknown colour degrades to keyword, empty is ignored", () => {
    expect(parseSearchQuery("颜色:不存在").colors).toEqual([]);
    expect(parseSearchQuery("颜色:不存在").include).toEqual(["颜色:不存在"]);
    expect(parseSearchQuery("颜色:").colors).toEqual([]);
    expect(matchesAllTerms("小鹿", "颜色:玫红", "", "subject", "rose")).toBe(true);
    expect(matchesAllTerms("小鹿", "颜色:玫红", "", "subject", "blue")).toBe(false);
    expect(matchesAllTerms("小鹿", "颜色:玫红", "")).toBe(false);
  });
});

describe("format conversion table", () => {
  test("formats, filenames and quality clamp", () => {
    expect(imageFormatOf("webp")).toBe("webp");
    expect(imageFormatOf("gif")).toBe("png");
    expect(formatMeta("jpeg").alpha).toBe(false);
    expect(formatMeta("webp").alpha).toBe(true);
    expect(filenameForFormat("小鹿-透明.png", "jpeg")).toBe("小鹿-透明.jpg");
    expect(filenameForFormat("小鹿", "webp")).toBe("小鹿.webp");
    expect(encoderQuality(90)).toBe(0.9);
    expect(encoderQuality(999)).toBe(1);
    expect(encoderQuality(0)).toBe(0.1);
  });
});

describe("ui grid system", () => {
  const spec = gridPresetOf("4");
  test("columns fill the frame inside margins", () => {
    const cols = gridColumns(390, spec);
    expect(cols.length).toBe(4);
    expect(cols[0]?.x).toBe(16);
    const last = cols[3];
    expect(Math.round((last?.x ?? 0) + (last?.w ?? 0))).toBe(374);
    expect(gridColumns(390, gridPresetOf("off"))).toEqual([]);
    expect(gridEdges(390, spec)).toContain(16);
  });
  test("snap moves edges onto columns, locked stay put", () => {
    const el = makeElement({ type: "button", x: 20, y: 100, w: 150, h: 50 });
    const snapped = snapElementToGrid(el, 390, spec);
    expect(gridEdges(390, spec)).toContain(snapped.x);
    expect(gridEdges(390, spec)).toContain(snapped.x + snapped.w);
    const design = parseDesign("");
    design.frame = { preset: "phone", w: 390, h: 844 };
    design.elements = [
      el,
      makeElement({ type: "text", x: 33, y: 200, w: 100, h: 28, locked: true }),
    ];
    expect(offGridCount(design, spec)).toBe(1);
    const done = snapDesignToGrid(design, spec);
    expect(done.elements[1]?.x).toBe(33);
    expect(offGridCount(done, spec)).toBe(0);
  });
  test("component docs cover tokens, groups and notes", () => {
    const design = parseDesign("");
    design.name = "小鹿首页";
    design.elements = [
      makeElement({ type: "button", name: "开始", text: "开始使用", note: "主按钮，整行宽" }),
      makeElement({ type: "text", name: "标题", text: "你好" }),
    ];
    const docs = buildComponentDocs(design);
    expect(docs).toContain("# 小鹿首页 · 组件文档");
    expect(docs).toContain("主题令牌");
    expect(docs).toContain("### 按钮（1）");
    expect(docs).toContain("主按钮，整行宽");
    expect(docs).toContain("带注释的组件 1/2");
    const blank = parseDesign("");
    blank.elements = [];
    const empty = buildComponentDocs(blank);
    expect(empty).toContain("画板还是空的");
  });
});

describe("shot numbering rules", () => {
  test("presets format as labelled", () => {
    const byKey = Object.fromEntries(NUMBERING_PRESETS.map((p) => [p.key, p.rule]));
    expect(shotLabelAt(byKey.plain!, 0)).toBe("1");
    expect(shotLabelAt(byKey.pad2!, 0)).toBe("01");
    expect(shotLabelAt(byKey["s-pad"]!, 1)).toBe("S02");
    expect(shotLabelAt(byKey.step10!, 2)).toBe("30");
    expect(shotLabelAt(byKey["sc-step"]!, 1)).toBe("SC020");
    expect(shotNumberAt(byKey.step10!, 0)).toBe(10);
    expect(numberingPreview(byKey["s-pad"]!)).toBe("S01、S02、S03…");
  });
  test("normalize and parse are defensive", () => {
    expect(normalizeNumbering({ prefix: "s-1!", pad: 99, start: -3, step: 0 }))
      .toEqual({ prefix: "S1", pad: 4, start: 0, step: 1 });
    expect(parseNumbering(null)).toEqual({ prefix: "", pad: 1, start: 1, step: 1 });
    expect(parseNumbering("junk")).toEqual({ prefix: "", pad: 1, start: 1, step: 1 });
    expect(isDefaultNumbering(parseNumbering(null))).toBe(true);
  });
});

describe("bilingual subtitles", () => {
  const shots: { durationSec: number; data: Record<string, string>; audios: { data: Record<string, string> }[] }[] = [
    { durationSec: 3, data: { dialogue: "你好，小鹿", dialogueEn: "Hello, Lumi" }, audios: [] },
    { durationSec: 3, data: { dialogue: "走吧" }, audios: [] },
    { durationSec: 3, data: {}, audios: [] },
  ];
  const ranges = [
    { start: 0, end: 3 },
    { start: 3, end: 6 },
    { start: 6, end: 9 },
  ];
  test("cues carry translation only when filled", () => {
    const cues = subtitleCuesOf(shots, ranges);
    expect(cues.length).toBe(2);
    expect(cues[0]?.translation).toBe("Hello, Lumi");
    expect(cues[1]?.translation).toBeUndefined();
    expect(translationCoverage(shots)).toEqual({ translated: 1, total: 2 });
  });
  test("srt and ass put English on the second line", () => {
    const cues = subtitleCuesOf(shots, ranges);
    const srt = buildSrt(cues);
    expect(srt).toContain("你好，小鹿\nHello, Lumi");
    expect(srt.trimEnd().endsWith("走吧")).toBe(true);
    const ass = buildAss(cues, subtitleStyleOf(undefined));
    expect(ass).toContain("你好，小鹿\\NHello, Lumi");
  });
});

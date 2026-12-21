// v1.2.5 optimization round: batch rename/color/resize, prompt
// template variables + composition presets, watermark geometry,
// UI checklist + component notes, music suggestion + storyboard
// pack manifest.
import { describe, expect, test } from "bun:test";
import {
  batchRenameTitles,
  batchResizePatches,
  colorMarkLabel,
  colorMarkPatches,
  isColorMark,
} from "../client/src/lib/batch-edit";
import {
  applyCompositionPreset,
  activeCompositionPreset,
  COMPOSITION_PRESETS,
  fillTemplate,
  missingTemplateVars,
  templateVarsOf,
} from "../client/src/lib/prompt-template";
import {
  drawWatermark,
  normalizeWatermark,
  watermarkAnchor,
  watermarkFontPx,
} from "../client/src/lib/watermark";
import {
  checklistProgress,
  designChecklist,
  toggleChecklistItem,
} from "../client/src/lib/ui-checklist";
import { suggestMusic, storyboardPackManifest } from "../client/src/lib/music-suggest";
import { defaultDesign, makeElement } from "../client/src/lib/ui-design";
import { parseDesign, serializeDesign, toSkillDesignJson } from "../client/src/lib/ui-design-io";
import { exportHtml, exportReact } from "../client/src/lib/ui-design-export";

describe("batch rename v2", () => {
  test("suffix, step and pad", () => {
    expect(
      batchRenameTitles(["a", "b", "c"], {
        prefix: "小鹿", start: 0, find: "", replace: "",
        suffix: "定稿", step: 5, pad: 3,
      }),
    ).toEqual(["小鹿 000 定稿", "小鹿 005 定稿", "小鹿 010 定稿"]);
  });
  test("append mode keeps original names", () => {
    expect(
      batchRenameTitles(["开心", "难过"], {
        prefix: "", start: 1, find: "", replace: "", mode: "append",
      }),
    ).toEqual(["开心 01", "难过 02"]);
  });
  test("find/replace still wins; pad/step clamp", () => {
    expect(
      batchRenameTitles(["小鹿-开心"], {
        prefix: "x", start: 1, find: "小鹿", replace: "lumi", pad: 99, step: 0,
      }),
    ).toEqual(["lumi-开心"]);
    expect(
      batchRenameTitles(["a"], { prefix: "p", start: 1, find: "", replace: "", pad: 99 }),
    ).toEqual(["p 000001"]);
  });
});

describe("color marks + batch resize", () => {
  test("color patches validate the key", () => {
    expect(isColorMark("rose")).toBe(true);
    expect(isColorMark("pink")).toBe(false);
    expect(colorMarkLabel("teal")).toBe("青");
    expect(colorMarkPatches([{ id: 1 }, { id: 2 }], "blue")).toEqual([
      { id: 1, color: "blue" },
      { id: 2, color: "blue" },
    ]);
    expect(colorMarkPatches([{ id: 1 }], "nope")[0]?.color).toBe("orange");
  });
  test("resize modes keep ratios and clamp to server limits", () => {
    const targets = [
      { id: 1, w: 200, h: 100 },
      { id: 2, w: 100, h: 300 },
    ];
    expect(batchResizePatches(targets, { mode: "scale", value: 150 })).toEqual([
      { id: 1, w: 300, h: 150 },
      { id: 2, w: 150, h: 450 },
    ]);
    expect(batchResizePatches(targets, { mode: "width", value: 400 })[0])
      .toEqual({ id: 1, w: 400, h: 200 });
    expect(batchResizePatches(targets, { mode: "height", value: 600 })[1])
      .toEqual({ id: 2, w: 200, h: 600 });
    expect(batchResizePatches(targets, { mode: "same", value: 0 })[1])
      .toEqual({ id: 2, w: 200, h: 100 });
    expect(batchResizePatches([{ id: 3, w: 40, h: 24 }], { mode: "scale", value: 10 })[0])
      .toEqual({ id: 3, w: 40, h: 24 });
  });
});

describe("prompt template variables", () => {
  test("parse vars with defaults, dedupe in order", () => {
    expect(templateVarsOf("{{表情:挥手}}，{{背景}}，{{表情:哭}}")).toEqual([
      { name: "表情", defaultValue: "挥手" },
      { name: "背景", defaultValue: "" },
    ]);
    expect(templateVarsOf("没有变量")).toEqual([]);
  });
  test("fill uses values then defaults, keeps missing visible", () => {
    const t = "{{表情:挥手}}，{{背景}}";
    expect(fillTemplate(t, { 背景: "雪地" })).toBe("挥手，雪地");
    expect(fillTemplate(t, { 表情: "大笑", 背景: "海边" })).toBe("大笑，海边");
    expect(fillTemplate(t, {})).toBe("挥手，{{背景}}");
    expect(missingTemplateVars(t, {})).toEqual(["背景"]);
    expect(missingTemplateVars(t, { 背景: "雪地" })).toEqual([]);
  });
  test("composition presets apply, swap and toggle off", () => {
    const closeup = COMPOSITION_PRESETS[0] as (typeof COMPOSITION_PRESETS)[number];
    const wide = COMPOSITION_PRESETS[7] as (typeof COMPOSITION_PRESETS)[number];
    const once = applyCompositionPreset("小鹿", closeup);
    expect(activeCompositionPreset(once)?.key).toBe("closeup");
    const swapped = applyCompositionPreset(once, wide);
    expect(swapped).toContain(wide.suffix);
    expect(swapped).not.toContain(closeup.suffix);
    expect(applyCompositionPreset(swapped, wide)).toBe("小鹿");
  });
});

describe("watermark geometry", () => {
  test("normalize clamps opacity and position", () => {
    expect(normalizeWatermark({ text: "  lumi ", opacity: 500 }))
      .toEqual({ text: "lumi", position: "bottom-right", opacity: 90 });
    expect(normalizeWatermark({ position: "tile", opacity: 1 }).opacity).toBe(10);
  });
  test("font and anchors scale with the canvas", () => {
    expect(watermarkFontPx(1000, 800)).toBe(36);
    expect(watermarkFontPx(100, 100)).toBe(14);
    const a = watermarkAnchor("bottom-right", 1000, 800, 36);
    expect(a.x).toBeLessThan(1000);
    expect(a.y).toBeLessThan(800);
    expect(watermarkAnchor("center", 1000, 800, 36)).toEqual({ x: 500, y: 400 });
    expect(watermarkAnchor("bottom-left", 1000, 800, 36).x).toBeLessThan(500);
    expect(watermarkAnchor("top-right", 1000, 800, 36).y).toBeLessThan(400);
    expect(watermarkAnchor("tile", 1000, 800, 36)).toEqual({ x: 500, y: 400 });
  });
  test("drawWatermark burns single + tile marks, empty is a no-op", () => {
    const calls: string[] = [];
    const ctx = {
      save: () => calls.push("save"), restore: () => calls.push("restore"),
      translate: () => calls.push("translate"), rotate: () => calls.push("rotate"),
      fillText: (t: string) => calls.push(`text:${t}`),
    } as unknown as CanvasRenderingContext2D;
    drawWatermark(ctx, 1000, 800, { text: "lumi", position: "bottom-right", opacity: 45 });
    expect(calls).toEqual(["save", "text:lumi", "restore"]);
    calls.length = 0;
    drawWatermark(ctx, 1000, 800, { text: "lumi", position: "tile", opacity: 45 });
    expect(calls[0]).toBe("save");
    expect(calls).toContain("translate");
    expect(calls.filter((c) => c === "text:lumi").length).toBeGreaterThan(1);
    expect(calls[calls.length - 1]).toBe("restore");
    calls.length = 0;
    drawWatermark(ctx, 1000, 800, { text: "  ", position: "center", opacity: 45 });
    drawWatermark(ctx, 0, 800, { text: "lumi", position: "center", opacity: 45 });
    expect(calls).toEqual([]);
  });
});

describe("component notes + design checklist", () => {
  test("note survives parse/serialize and exports as comment", () => {
    const design = defaultDesign();
    const el = design.elements[0] as (typeof design.elements)[number];
    el.note = "点击进详情，禁用态待确认";
    const again = parseDesign(serializeDesign(design));
    expect(again.elements[0]?.note).toBe("点击进详情，禁用态待确认");
    expect(exportHtml(design)).toContain("点击进详情");
    expect(exportReact(design)).toContain("点击进详情");
    expect(toSkillDesignJson(design)).toContain('"note": "点击进详情，禁用态待确认"');
  });
  test("checklist ticks persist and junk keys drop", () => {
    const design = defaultDesign();
    design.checklist = { hierarchy: true };
    const again = parseDesign(serializeDesign(design));
    expect(again.checklist).toEqual({ hierarchy: true });
    const crafted = parseDesign(JSON.stringify({
      ...design,
      checklist: { hierarchy: true, "BAD KEY!": true, spacing: "yes" },
    }));
    expect(crafted.checklist).toEqual({ hierarchy: true });
  });
  test("auto items flag small targets and empty text; manual toggles", () => {
    const design = defaultDesign();
    design.elements = [
      makeElement({ type: "button", name: "小按钮", w: 60, h: 30, text: "" }),
    ];
    const items = designChecklist(design, {});
    expect(items.find((i) => i.key === "touch-target")?.pass).toBe(false);
    expect(items.find((i) => i.key === "empty-text")?.pass).toBe(false);
    expect(items.find((i) => i.key === "hierarchy")?.pass).toBe(false);
    const ticked = toggleChecklistItem({}, "hierarchy");
    expect(designChecklist(design, ticked).find((i) => i.key === "hierarchy")?.pass)
      .toBe(true);
    expect(toggleChecklistItem(ticked, "hierarchy")).toEqual({});
    const progress = checklistProgress(items);
    expect(progress.total).toBe(items.length);
    expect(progress.done).toBeLessThan(progress.total);
  });
});

describe("music suggestion + storyboard pack", () => {
  test("mood words and cutting pace drive the suggestion", () => {
    const warm = suggestMusic(
      [{ title: "小鹿送伞", data: { dialogue: "星星一直陪着你，温暖回家" } }],
      [6],
    );
    expect(warm.mood).toBe("治愈温暖");
    expect(warm.bpm).toBe("65–85");
    expect(warm.soundLine).toContain("-18dB");
    const fast = suggestMusic([{ title: "追逐", data: {} }], [2, 2, 2]);
    expect(fast.bpm).toBe("115–130");
  });
  test("manifest packs text always, images only when present", () => {
    const manifest = storyboardPackManifest([
      { title: "开场", hasImage: true },
      { title: "雨夜/送伞", hasImage: false },
      { title: "", hasImage: true },
    ]);
    expect(manifest.map((m) => m.name)).toEqual([
      "分镜说明.md",
      "分镜表.csv",
      "逐镜提示词包.txt",
      "分镜图/01-开场.png",
      "分镜图/03-镜头3.png",
    ]);
  });
});

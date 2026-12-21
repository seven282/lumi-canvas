// Round "完整方案": reference generation, multi-angle, layer
// effects (blend/shadow/font/curve), batch rename/tags, command
// palette, contrast — pure logic + action-boundary schemas.
import { describe, expect, test } from "bun:test";
import { batchRenameTitles } from "../client/src/lib/batch-edit";
import { blendCanvas, blendCss, blendModeOf, cardLayersOf, curvedTextLayout, fontPresetOf, newOverlayLayer, parseOverlayLayers, serializeOverlayLayers } from "../client/src/lib/card-layers";
import { ANGLE_DEFS } from "../client/src/lib/generation-presets";
import { batchTags } from "../client/src/lib/batch-edit";
import { commandMatches } from "../client/src/lib/search-hits";
import { contrastRatio } from "../client/src/lib/primitives";
import {
  batchTitleSchema,
  referenceImageSchema,
  withReferenceDescription,
} from "../server/src/core";

describe("layer effects round-trip", () => {
  test("blend/shadow/font/curve/stroke survive serialize+parse", () => {
    const layer = {
      ...newOverlayLayer("text", 0),
      blend: "multiply",
      shadow: 12,
      shadowColor: "#112233",
      font: "kai",
      curve: 60,
      strokeTextColor: "#000000",
      strokeTextWidth: 3,
    };
    const parsed = parseOverlayLayers({ layers: serializeOverlayLayers([layer]) });
    expect(parsed[0]?.blend).toBe("multiply");
    expect(parsed[0]?.shadow).toBe(12);
    expect(parsed[0]?.font).toBe("kai");
    expect(parsed[0]?.curve).toBe(60);
    expect(parsed[0]?.strokeTextWidth).toBe(3);
  });
  test("crafted blend/font/curve values are sanitised", () => {
    const parsed = parseOverlayLayers({
      layers: JSON.stringify([
        { id: "x", type: "text", blend: "evil;position:fixed", font: "nope", curve: 9999, shadow: -5 },
      ]),
    });
    expect(parsed[0]?.blend).toBe("normal");
    expect(parsed[0]?.font).toBe("sans");
    expect(parsed[0]?.curve).toBe(100);
    expect(parsed[0]?.shadow).toBe(0);
  });
  test("builtin layer blend/shadow surface in cardLayersOf", () => {
    const layers = cardLayersOf({
      kind: "image",
      imageUrl: "x",
      data: { layerState: JSON.stringify({ image: { blend: "screen", shadow: 8 } }) },
    });
    const image = layers.find((l) => l.id === "image");
    expect(image?.blend).toBe("screen");
    expect(image?.shadow).toBe(8);
  });
  test("blend mapping css/canvas, unknown falls back", () => {
    expect(blendModeOf("overlay")).toBe("overlay");
    expect(blendCss("multiply")).toBe("multiply");
    expect(blendCanvas("normal")).toBe("source-over");
    expect(blendCanvas("bogus")).toBe("source-over");
    expect(fontPresetOf("serif").label).toBe("宋体");
    expect(fontPresetOf(undefined).key).toBe("sans");
  });
});

describe("curved text layout", () => {
  test("straight text is centred with no rotation", () => {
    const out = curvedTextLayout([10, 10, 10], 0);
    expect(out.map((p) => p.x)).toEqual([-10, 0, 10]);
    expect(out.every((p) => p.y === 0 && p.angle === 0)).toBe(true);
  });
  test("positive bend arcs up: ends drop, centre stays", () => {
    const out = curvedTextLayout([10, 10, 10, 10, 10], 80);
    expect(out[2]?.y).toBe(0);
    expect(out[0]?.y).toBeGreaterThan(0);
    expect(out[4]?.y).toBeGreaterThan(0);
    expect(out[0]?.angle).toBeLessThan(0);
    expect(out[4]?.angle).toBeGreaterThan(0);
  });
  test("negative bend arcs down", () => {
    const out = curvedTextLayout([10, 10, 10], -80);
    expect(out[0]?.y).toBeLessThan(0);
  });
});

describe("multi-angle definitions", () => {
  test("front/side/back/expressions map to slots, top has none", () => {
    const byKey = Object.fromEntries(ANGLE_DEFS.map((d) => [d.key, d]));
    expect(byKey.front?.slot).toBe("slotFront");
    expect(byKey.side?.slot).toBe("slotSide");
    expect(byKey.back?.slot).toBe("slotBack");
    expect(byKey.expressions?.slot).toBe("slotExpressions");
    expect(byKey.top?.slot).toBe("");
    for (const d of ANGLE_DEFS) expect(d.instruction.length).toBeGreaterThan(20);
  });
});

describe("batch rename / tags", () => {
  test("prefix + zero-padded numbering from start", () => {
    expect(
      batchRenameTitles(["a", "b", "c"], { prefix: "小鹿表情", start: 1, find: "", replace: "" }),
    ).toEqual(["小鹿表情 01", "小鹿表情 02", "小鹿表情 03"]);
  });
  test("find/replace wins over prefix, empty result keeps title", () => {
    expect(
      batchRenameTitles(["小鹿-开心", "小鹿"], { prefix: "x", start: 1, find: "小鹿", replace: "lumi" }),
    ).toEqual(["lumi-开心", "lumi"]);
    expect(
      batchRenameTitles(["abc"], { prefix: "", start: 1, find: "abc", replace: "" }),
    ).toEqual(["abc"]);
  });
  test("tags add dedupes, remove drops, cap 12", () => {
    expect(batchTags(["定稿"], ["定稿", "表情包"], [])).toEqual(["定稿", "表情包"]);
    expect(batchTags(["定稿", "旧"], [], ["旧"])).toEqual(["定稿"]);
    expect(batchTags([], Array.from({ length: 20 }, (_, i) => `t${i}`), []).length).toBe(12);
  });
});

describe("command palette matching", () => {
  test("label, keywords, pinyin and > prefix", () => {
    expect(commandMatches("图层", "打开图层面板", "layers tuceng")).toBe(true);
    expect(commandMatches("tuceng", "打开图层面板", "layers tuceng")).toBe(true);
    expect(commandMatches("> 主题", "切换深色主题", "theme")).toBe(true);
    expect(commandMatches("导出", "打开图层面板", "layers")).toBe(false);
    expect(commandMatches("", "任意命令", "")).toBe(true);
  });
});

describe("contrast (WCAG)", () => {
  test("black on white is 21, same colour is 1", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#f96302", "#f96302")).toBeCloseTo(1, 5);
  });
  test("shipped light tokens pass AA for body text", () => {
    expect(contrastRatio("#5f5f69", "#ececee")).toBeGreaterThan(4.5);
    expect(contrastRatio("#ffffff", "#cc4e02")).toBeGreaterThan(4.5);
  });
});

describe("reference generation (server boundary)", () => {
  test("description merges into prompt with identity lock", () => {
    const out = withReferenceDescription("a deer waving", "tiny  plush deer,\ncream fur", "小鹿lumi");
    expect(out).toContain("a deer waving");
    expect(out).toContain("exact same character");
    expect(out).toContain("tiny plush deer, cream fur");
    expect(out).toContain("do not redesign");
  });
  test("empty description leaves prompt untouched; long desc capped", () => {
    expect(withReferenceDescription("p", "  ", "")).toBe("p");
    expect(withReferenceDescription("p", "x".repeat(5000), "").length).toBeLessThan(1200);
  });
  test("reference payload schema bounds mime and size", () => {
    const ok = referenceImageSchema.safeParse({
      dataBase64: "a".repeat(200),
      mimeType: "image/jpeg",
      title: "小鹿",
    });
    expect(ok.success).toBe(true);
    expect(
      referenceImageSchema.safeParse({ dataBase64: "a".repeat(200), mimeType: "image/gif" }).success,
    ).toBe(false);
    expect(
      referenceImageSchema.safeParse({ dataBase64: "a".repeat(3_000_000), mimeType: "image/png" }).success,
    ).toBe(false);
    expect(batchTitleSchema.safeParse("").success).toBe(false);
    expect(batchTitleSchema.safeParse("小鹿表情 01").success).toBe(true);
  });
});

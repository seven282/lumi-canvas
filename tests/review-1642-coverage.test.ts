// Review 144: behaviour coverage for previously low-covered
// pure lib modules (text-style, tooltip prefs, motion, node
// utils) — real assertions, no source-text checks.
import { describe, expect, test } from "bun:test";
import {
  hexToRgba, strokeColorFor, textBgAlpha, textStrokeShadow,
  textStyleData, textStyleOf,
} from "../client/src/lib/text-style";
import {
  readTooltipPref, setTooltipsEnabled, shouldShowHoverTooltip,
  tooltipsEnabled, writeTooltipPref,
} from "../client/src/lib/tooltip";
import { cubicBezier, easeStandard, prefersReducedMotion } from "../client/src/lib/motion";
import {
  audioDurationOf, audioLabel, colorOf, edgeDisplayLabel, formatDuration,
  isFavorite, isHidden, isLayerLocked, isLocked, isPinned, linkedOfKind,
  primaryTextFieldOf, rotationOf, shotSeqLabel, sortedShots, summaryLines,
  tagsOf, waveformPeaks,
} from "../client/src/lib/node-utils";
import type { CanvasNode } from "../client/src/lib/types";

const node = (over: Partial<CanvasNode>): CanvasNode => ({
  id: 1, boardId: 1, kind: "note", title: "卡", x: 0, y: 0, w: 260, h: 200,
  z: 1, color: "orange", data: {}, imageUrl: null, thumbUrl: null,
  imageBlobKey: null, thumbBlobKey: null, updatedAt: "", ...over,
} as CanvasNode);

describe("text-style", () => {
  test("style round-trip with clamps and defaults", () => {
    expect(textStyleOf({}).fontSize).toBe(28);
    expect(textStyleOf({ fontSize: "200" }).fontSize).toBe(96);
    expect(textStyleOf({ fontSize: "4" }).fontSize).toBe(12);
    expect(textStyleOf({ align: "bogus" }).align).toBe("left");
    const style = textStyleOf({
      fontSize: "32", bold: "1", color: "#ffffff", align: "center",
      bg: "#000000", stroke: "1", preset: "annotation",
    });
    expect(textStyleOf(textStyleData(style))).toEqual(style);
    expect(textBgAlpha(style)).toBe(0.92);
    expect(textBgAlpha({ ...style, preset: "" })).toBe(0.55);
  });
  test("colour helpers", () => {
    expect(hexToRgba("#ff8000", 0.5)).toBe("rgba(255, 128, 0, 0.5)");
    expect(hexToRgba("red", 0.5)).toBe("red");
    expect(strokeColorFor("#ffffff")).not.toBe(strokeColorFor("#000000"));
    expect(strokeColorFor("bogus")).toBe(strokeColorFor("#ffffff"));
    const shadow = textStrokeShadow("#ffffff", 36);
    expect(shadow.split(",").length).toBe(9);
    expect(textStrokeShadow("#000000", 12)).toContain("1px");
  });
});

describe("tooltip prefs", () => {
  test("read/write/should-show", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    };
    expect(readTooltipPref(storage)).toBe(true);
    writeTooltipPref(storage, false);
    expect(readTooltipPref(storage)).toBe(false);
    writeTooltipPref(storage, true);
    expect(readTooltipPref(storage)).toBe(true);
    expect(readTooltipPref(null)).toBe(true);
    expect(readTooltipPref({ getItem: () => { throw new Error("x"); } })).toBe(true);
    writeTooltipPref({ setItem: () => { throw new Error("x"); } }, false);
    expect(shouldShowHoverTooltip({ enabled: true, pointerType: "mouse" })).toBe(true);
    expect(shouldShowHoverTooltip({ enabled: true, pointerType: "touch" })).toBe(false);
    expect(shouldShowHoverTooltip({ enabled: false, pointerType: "mouse" })).toBe(false);
    setTooltipsEnabled(false);
    expect(tooltipsEnabled()).toBe(false);
    setTooltipsEnabled(true);
    expect(tooltipsEnabled()).toBe(true);
  });
});

describe("motion", () => {
  test("cubic bezier endpoints, monotonicity, reduced motion fallback", () => {
    const ease = cubicBezier(0.2, 0, 0, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
    let prev = 0;
    for (let x = 0.1; x < 1; x += 0.1) {
      const y = ease(x);
      expect(y).toBeGreaterThan(prev);
      prev = y;
    }
    expect(easeStandard(0.5)).toBeGreaterThan(0.5);
    expect(typeof prefersReducedMotion()).toBe("boolean");
  });
});

describe("node-utils", () => {
  test("flags, tags, colour, rotation", () => {
    const n = node({ kind: "character", data: { favorite: "1", pinned: "1", hidden: "1", locked: "1", layerLocked: "1", tags: "小鹿, 表情 ,", rotation: "45" } });
    expect(isFavorite(n)).toBe(true);
    expect(isPinned(n)).toBe(true);
    expect(isHidden(n)).toBe(true);
    expect(isLocked(n)).toBe(true);
    expect(isLayerLocked(n)).toBe(true);
    expect(tagsOf(n)).toEqual(["小鹿", "表情"]);
    expect(rotationOf(n)).toBe(45);
    expect(rotationOf(node({ data: { rotation: "bogus" } }))).toBe(0);
    expect(colorOf(n)).toBeTruthy();
    expect(primaryTextFieldOf("shot").key).toBeTruthy();
    expect(primaryTextFieldOf("note").key).toBeTruthy();
  });
  test("duration, waveform, audio label", () => {
    expect(formatDuration(65)).toContain("1");
    expect(formatDuration(0)).toBeTruthy();
    const audio = node({ kind: "audio", title: "配音", data: { durationSec: "12.5", waveform: "0.1,0.5,1,bogus,2" } });
    expect(audioDurationOf(audio)).toBe(12.5);
    expect(waveformPeaks(audio).length).toBeGreaterThan(0);
    expect(audioLabel(audio)).toContain("配音");
    expect(audioDurationOf(node({}))).toBe(0);
  });
  test("shots sorting, labels, summary, linked, edge label", () => {
    const s1 = node({ id: 2, kind: "shot", title: "二", data: { seq: "2", scene: "公园" } });
    const s2 = node({ id: 3, kind: "shot", title: "一", data: { seq: "1" } });
    const other = node({ id: 4, kind: "character", title: "小鹿" });
    expect(sortedShots([s1, other, s2]).map((n) => n.id)).toEqual([3, 2]);
    expect(shotSeqLabel(s2, 0)).toBeTruthy();
    expect(summaryLines(s1).join(" ")).toContain("公园");
    const edges = [{ id: 1, fromId: 4, toId: 2, label: "出场" }];
    expect(linkedOfKind([s1, other], edges, 2, ["character"]).map((n) => n.id)).toEqual([4]);
    expect(edgeDisplayLabel(edges[0] as never, other, s1)).toBeTruthy();
  });
});

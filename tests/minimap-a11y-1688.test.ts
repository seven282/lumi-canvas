// v1.6.88 minimap accessibility: Shift = full-viewport arrow
// step, +/- zoom, Esc / Alt+M close returns focus to the toggle
// (canvas on phone, where the toggle is hidden).
import { describe, expect, test } from "bun:test";
import {
  minimapFocusReturn,
  minimapKeyJump,
  minimapLayout,
  minimapZoomFactor,
} from "../client/src/lib/minimap";
import { t } from "../client/src/lib/i18n";

const layout = minimapLayout({
  width: 116, height: 76,
  viewport: { x: 0, y: 0, k: 1 },
  canvasW: 800, canvasH: 600,
  nodes: [{ x: 0, y: 0, w: 200, h: 200 }],
});

describe("minimap keyboard (v1.6.88)", () => {
  test("arrows step half a viewport, Shift a full one", () => {
    expect(minimapKeyJump(layout, "ArrowRight")).toEqual({ x: 800, y: 300 });
    expect(minimapKeyJump(layout, "ArrowRight", true)).toEqual({ x: 1200, y: 300 });
    expect(minimapKeyJump(layout, "ArrowUp", true)).toEqual({ x: 400, y: -300 });
    expect(minimapKeyJump(layout, "ArrowDown")).toEqual({ x: 400, y: 600 });
    expect(minimapKeyJump(layout, "Enter", true)).toBeNull();
  });

  test("+/- zoom at the global 1.25 step, unshifted keycaps too", () => {
    expect(minimapZoomFactor("+")).toBe(1.25);
    expect(minimapZoomFactor("=")).toBe(1.25);
    expect(minimapZoomFactor("-")).toBeCloseTo(0.8);
    expect(minimapZoomFactor("_")).toBeCloseTo(0.8);
    expect(minimapZoomFactor("0")).toBeNull();
    expect(minimapZoomFactor("ArrowLeft")).toBeNull();
  });

  test("focus returns to the toggle, else canvas, else nowhere", () => {
    expect(minimapFocusReturn(true, true)).toBe("toggle");
    expect(minimapFocusReturn(true, false)).toBe("toggle");
    expect(minimapFocusReturn(false, true)).toBe("canvas");
    expect(minimapFocusReturn(false, false)).toBeNull();
  });

  test("label + hint are born bilingual in the catalog", () => {
    expect(t("minimapLabel", "zh")).toContain("小地图");
    expect(t("minimapLabel", "en")).toContain("Minimap");
    expect(t("minimapHint", "zh")).toContain("Esc");
    expect(t("minimapHint", "en")).toContain("arrow keys");
  });
});

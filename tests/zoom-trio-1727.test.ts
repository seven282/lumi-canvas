// v1.7.27: Figma zoom trio (Shift+1/2/0) + zoom anchor single
// source. Audit: Ctrl+K palette, Esc layering, Lottie reduced-
// motion/offscreen pause and export busy/cancel already existed;
// the gap was Shift+1 fit-all and Shift+0 actual size.
import { describe, expect, test } from "bun:test";
import { zoomShortcutOf } from "../client/src/lib/shortcuts";
import {
  ZOOM_MAX_K,
  ZOOM_MIN_K,
  zoomViewportAt,
} from "../client/src/lib/zoom-selection";

const base = {
  altKey: false, ctrlKey: false, metaKey: false,
  shiftKey: true, code: "Digit1",
};

describe("v1.7.27 缩放三件套判定", () => {
  test("Shift+1/2/0 分别是 fit/selection/actual", () => {
    expect(zoomShortcutOf(base)).toBe("fit");
    expect(zoomShortcutOf({ ...base, code: "Digit2" })).toBe("selection");
    expect(zoomShortcutOf({ ...base, code: "Digit0" })).toBe("actual");
  });

  test("无 Shift、多余修饰键、输入法组字都不触发", () => {
    expect(zoomShortcutOf({ ...base, shiftKey: false })).toBeNull();
    expect(zoomShortcutOf({ ...base, ctrlKey: true })).toBeNull();
    expect(zoomShortcutOf({ ...base, metaKey: true })).toBeNull();
    expect(zoomShortcutOf({ ...base, altKey: true })).toBeNull();
    expect(zoomShortcutOf({ ...base, isComposing: true })).toBeNull();
    expect(zoomShortcutOf({ ...base, code: "Digit3" })).toBeNull();
    expect(zoomShortcutOf({ ...base, code: "Numpad1" })).toBeNull();
  });

});

describe("v1.7.27 zoomViewportAt 单源", () => {
  const v = { k: 0.5, x: 120, y: -40 };

  test("锚点下世界坐标不变（滚轮/按钮等价）", () => {
    for (const factor of [0.5, 1.25, 2, 4]) {
      const z = zoomViewportAt(v, 400, 300, factor);
      expect((400 - z.x) / z.k).toBeCloseTo((400 - v.x) / v.k, 10);
      expect((300 - z.y) / z.k).toBeCloseTo((300 - v.y) / v.k, 10);
    }
  });

  test("钳制在 [ZOOM_MIN_K, ZOOM_MAX_K]，100% 因子精确落 1", () => {
    expect(zoomViewportAt(v, 0, 0, 100).k).toBe(ZOOM_MAX_K);
    expect(zoomViewportAt(v, 0, 0, 0.001).k).toBe(ZOOM_MIN_K);
    expect(zoomViewportAt(v, 400, 300, 1 / v.k).k).toBe(1);
    expect(zoomViewportAt({ k: 2, x: 0, y: 0 }, 10, 10, 0.5).k).toBe(1);
  });

  test("捏合等价：旧公式 = zoomViewportAt + 中点位移", () => {
    const start = { k: 0.8, x: 50, y: 60 };
    const startMid = { x: 300, y: 200 };
    const mid = { x: 340, y: 230 };
    const ratio = 1.6;
    // Pre-1.7.27 inline pinch formula.
    const k = Math.min(ZOOM_MAX_K, Math.max(ZOOM_MIN_K, start.k * ratio));
    const legacy = {
      k,
      x: mid.x - ((startMid.x - start.x) / start.k) * k,
      y: mid.y - ((startMid.y - start.y) / start.k) * k,
    };
    const z = zoomViewportAt(start, startMid.x, startMid.y, ratio);
    const next = { ...z, x: z.x + mid.x - startMid.x, y: z.y + mid.y - startMid.y };
    expect(next.k).toBeCloseTo(legacy.k, 12);
    expect(next.x).toBeCloseTo(legacy.x, 10);
    expect(next.y).toBeCloseTo(legacy.y, 10);
  });

});

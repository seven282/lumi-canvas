// v1.6.0 缩放至选区 (zoom to selection, Figma Shift+2 idea, own
// code): frame the selected cards' bounding box inside the chrome
// insets. Locked cards are ordinary rects here — the hook passes
// every selected card, this only looks, never moves. Empty
// selection plans nothing (hook falls back to fit-all).
import { describe, expect, test } from "bun:test";
import {
  FIT_ALL_MAX_K,
  ZOOM_MAX_K,
  ZOOM_MIN_K,
  chromeInsets,
  selectionBounds,
  viewportForBounds,
  zoomToSelectionViewport,
} from "../client/src/lib/zoom-selection";

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 700 };

/** Screen-space edges of a world rect under a viewport. */
function screenEdges(
  rect: { x: number; y: number; w: number; h: number },
  v: { x: number; y: number; k: number },
) {
  return {
    left: rect.x * v.k + v.x,
    top: rect.y * v.k + v.y,
    right: (rect.x + rect.w) * v.k + v.x,
    bottom: (rect.y + rect.h) * v.k + v.y,
  };
}

describe("缩放至选区 zoom to selection", () => {
  test("单卡：框住并居中，边距不小于 chrome 内边距", () => {
    const card = { x: 1000, y: 500, w: 272, h: 320 };
    const v = zoomToSelectionViewport([card], DESKTOP);
    expect(v).not.toBeNull();
    if (!v) return;
    const insets = chromeInsets(DESKTOP.width);
    const e = screenEdges(card, v);
    expect(e.left).toBeGreaterThanOrEqual(insets.side - 0.001);
    expect(e.right).toBeLessThanOrEqual(DESKTOP.width - insets.side + 0.001);
    expect(e.top).toBeGreaterThanOrEqual(insets.top - 0.001);
    expect(e.bottom).toBeLessThanOrEqual(
      DESKTOP.height - insets.bottom + 0.001,
    );
    // centred horizontally, and in the inset band vertically
    expect((e.left + e.right) / 2).toBeCloseTo(DESKTOP.width / 2, 6);
    expect((e.top + e.bottom) / 2).toBeCloseTo(
      insets.top + (DESKTOP.height - insets.top - insets.bottom) / 2,
      6,
    );
    // height is the limiting axis on desktop: fills the band
    expect(e.bottom - e.top).toBeCloseTo(
      DESKTOP.height - insets.top - insets.bottom,
      6,
    );
  });

  test("多卡：包围盒取所有选中卡（含锁定卡的位置）", () => {
    const cards = [
      { x: 0, y: 10, w: 100, h: 50 },
      { x: 300, y: 80, w: 200, h: 50 },
      { x: 700, y: 40, w: 100, h: 100 },
    ];
    expect(selectionBounds(cards)).toEqual({
      minX: 0,
      minY: 10,
      maxX: 800,
      maxY: 140,
    });
    const v = zoomToSelectionViewport(cards, DESKTOP);
    expect(v).not.toBeNull();
    if (!v) return;
    for (const card of cards) {
      const e = screenEdges(card, v);
      expect(e.left).toBeGreaterThanOrEqual(chromeInsets(1440).side - 0.001);
      expect(e.right).toBeLessThanOrEqual(1440 - chromeInsets(1440).side + 0.001);
      expect(e.top).toBeGreaterThanOrEqual(chromeInsets(1440).top - 0.001);
      expect(e.bottom).toBeLessThanOrEqual(900 - chromeInsets(1440).bottom + 0.001);
    }
  });

  test("极小选区钳制到画布缩放上限 2.5，不无限放大", () => {
    const v = zoomToSelectionViewport(
      [{ x: 10, y: 10, w: 20, h: 12 }],
      DESKTOP,
    );
    expect(v?.k).toBe(ZOOM_MAX_K);
    expect(ZOOM_MAX_K).toBe(2.5);
  });

  test("极大选区钳制到画布缩放下限 0.12", () => {
    const v = zoomToSelectionViewport(
      [
        { x: -10000, y: -5000, w: 200, h: 200 },
        { x: 10000, y: 5000, w: 200, h: 200 },
      ],
      DESKTOP,
    );
    expect(v?.k).toBe(ZOOM_MIN_K);
    expect(ZOOM_MIN_K).toBe(0.12);
  });

  test("空选区不触发（null，调用方回退适应全部）", () => {
    expect(selectionBounds([])).toBeNull();
    expect(zoomToSelectionViewport([], DESKTOP)).toBeNull();
  });

  test("手机窄屏用窄内边距，选区仍完整框住", () => {
    expect(chromeInsets(PHONE.width)).toEqual({
      side: 76,
      top: 84,
      bottom: 96,
    });
    const card = { x: 200, y: 300, w: 272, h: 320 };
    const v = zoomToSelectionViewport([card], PHONE);
    expect(v).not.toBeNull();
    if (!v) return;
    const e = screenEdges(card, v);
    expect(e.left).toBeGreaterThanOrEqual(76 - 0.001);
    expect(e.right).toBeLessThanOrEqual(PHONE.width - 76 + 0.001);
    expect(e.top).toBeGreaterThanOrEqual(84 - 0.001);
    expect(e.bottom).toBeLessThanOrEqual(PHONE.height - 96 + 0.001);
  });

  test("适应全部上限 1.4 与选区上限 2.5 分开（共用同一套边距数学）", () => {
    const bounds = { minX: 0, minY: 0, maxX: 272, maxY: 320 };
    expect(viewportForBounds(bounds, DESKTOP, FIT_ALL_MAX_K)?.k).toBe(1.4);
    const sel = zoomToSelectionViewport(
      [{ x: 0, y: 0, w: 272, h: 320 }],
      DESKTOP,
    );
    expect(sel?.k).toBeGreaterThan(1.4);
    expect(sel?.k).toBeLessThanOrEqual(ZOOM_MAX_K);
  });

  test("退化与脏数据：零尺寸居中放大、非有限值跳过、负宽高归一", () => {
    const point = zoomToSelectionViewport(
      [{ x: 100, y: 100, w: 0, h: 0 }],
      DESKTOP,
    );
    expect(point?.k).toBe(ZOOM_MAX_K);
    expect(point && 100 * point.k + point.x).toBeCloseTo(720, 6);

    expect(
      selectionBounds([
        { x: Number.NaN, y: 0, w: 10, h: 10 },
        { x: 5, y: 6, w: 10, h: 10 },
      ]),
    ).toEqual({ minX: 5, minY: 6, maxX: 15, maxY: 16 });
    expect(
      zoomToSelectionViewport(
        [{ x: Number.POSITIVE_INFINITY, y: 0, w: 10, h: 10 }],
        DESKTOP,
      ),
    ).toBeNull();

    expect(selectionBounds([{ x: 100, y: 100, w: -40, h: -30 }])).toEqual({
      minX: 60,
      minY: 70,
      maxX: 100,
      maxY: 100,
    });
  });

  test("视图太小不框（与适应全部同一 80px 下限）", () => {
    expect(
      zoomToSelectionViewport([{ x: 0, y: 0, w: 100, h: 100 }], {
        width: 60,
        height: 900,
      }),
    ).toBeNull();
    expect(
      viewportForBounds(
        { minX: 0, minY: 0, maxX: 100, maxY: 100 },
        { width: 1440, height: 79 },
        ZOOM_MAX_K,
      ),
    ).toBeNull();
  });
});

// v1.7.26: edge corridor single source (canvas + PNG export).
// Tooltip display preference already existed (TopBarMoreMenu toggle
// + persisted pref), so this round dedupes the hand-copied anchor
// corridor instead. Equivalence: edgeCorridor must match the old
// inline formula byte-for-byte in result for every geometry.
import { describe, expect, test } from "bun:test";
import {
  centreXOrder,
  corridorObstacles,
  edgeCorridor,
  routeEdge,
} from "../client/src/lib/edge-routing";
import { corridorObstacles as reExported } from "../client/src/lib/canvas-png-scale";
import { readTooltipPref, writeTooltipPref } from "../client/src/lib/tooltip";

type Card = { id: number; x: number; y: number; w: number; h: number };
const card = (id: number, x: number, y = 0, w = 200, h = 160): Card =>
  ({ id, x, y, w, h });

/** The pre-1.7.26 inline formula, copied from both call sites. */
function legacyCorridor(a: Card, b: Card, sorted: Card[]): Card[] {
  const forward = b.x + b.w / 2 >= a.x + a.w / 2;
  const anchorX1 = forward ? a.x + a.w : a.x;
  const anchorX2 = forward ? b.x : b.x + b.w;
  return corridorObstacles(
    sorted, Math.min(anchorX1, anchorX2), Math.max(anchorX1, anchorX2),
  ).filter((n) => n.id !== a.id && n.id !== b.id);
}

const board: Card[] = [
  card(1, 0), card(2, 300), card(3, 620, 40), card(4, 940),
  card(5, -420, 200), card(6, 1300, -80, 320), card(7, 480, 500, 120),
];
const sorted = [...board].sort(centreXOrder);

describe("v1.7.26 连线走廊单源", () => {
  test("edgeCorridor 与旧内联公式等价（正/反/重叠/同心）", () => {
    const pairs: [Card, Card][] = [
      [card(1, 0), card(4, 940)],
      [card(4, 940), card(1, 0)],
      [card(2, 300), card(3, 620, 40)],
      [card(5, -420, 200), card(6, 1300, -80, 320)],
      [card(8, 400), card(9, 420)],
      [card(8, 400), card(9, 400)],
      [card(1, 0), card(2, 300)],
    ];
    for (const [a, b] of pairs) {
      expect(edgeCorridor(a, b, sorted).map((n) => n.id))
        .toEqual(legacyCorridor(a, b, sorted).map((n) => n.id));
    }
  });

  test("端点永不进走廊，中间卡保留", () => {
    const ids = edgeCorridor(card(1, 0), card(4, 940), sorted)
      .map((n) => n.id);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(4);
    expect(ids).toContain(2);
    expect(ids).toContain(3);
  });

  test("centreXOrder 与走廊二分假设一致（中心 x 升序）", () => {
    const centres = sorted.map((n) => n.x + n.w / 2);
    expect(centres).toEqual([...centres].sort((p, q) => p - q));
    expect(centreXOrder(card(1, 0), card(2, 300))).toBeLessThan(0);
    expect(centreXOrder(card(2, 300), card(1, 0))).toBeGreaterThan(0);
  });

  test("canvas-png-scale 转出同一 corridorObstacles 引用", () => {
    expect(reExported).toBe(corridorObstacles);
  });

  test("routeEdge 经 edgeCorridor 绕障结果不变", () => {
    const a = card(1, 0, 100);
    const b = card(4, 940, 100);
    const viaHelper = routeEdge(a, b, edgeCorridor(a, b, sorted));
    const viaLegacy = routeEdge(a, b, legacyCorridor(a, b, sorted));
    expect(viaHelper).toEqual(viaLegacy);
  });

  test("tooltip 显示偏好已存在且可持久化（本轮不重建）", () => {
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
  });
});

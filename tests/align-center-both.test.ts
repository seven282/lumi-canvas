// v1.5.9 双轴居中 (align center both axes, tldraw idea, own code):
// one step to the selection bounding-box centre; locked cards never
// move; single/empty selections plan nothing.
import { describe, expect, test } from "bun:test";
import { alignCards, planAlign } from "../client/src/lib/layout-smart";

const cards = [
  { id: 1, x: 0, y: 10, w: 100, h: 50 },
  { id: 2, x: 300, y: 80, w: 200, h: 50 },
  { id: 3, x: 700, y: 40, w: 100, h: 100 },
];

describe("双轴居中 center-both", () => {
  test("一次同时水平+垂直居中到选区包围盒中心", () => {
    // bbox x 0..800 (centre 400), y 10..140 (centre 75)
    expect(alignCards(cards, "center-both")).toEqual([
      { id: 1, x: 350, y: 50 },
      { id: 2, x: 300, y: 50 },
      { id: 3, x: 350, y: 25 },
    ]);
  });

  test("与单轴居中结果一致（x 同 center-x，y 同 middle-y）", () => {
    const sets = [
      cards,
      [
        { id: 1, x: -120, y: 33, w: 90, h: 41 },
        { id: 2, x: 55, y: -80, w: 130, h: 200 },
      ],
      [
        { id: 1, x: 10, y: 10, w: 101, h: 51 },
        { id: 2, x: 400, y: 300, w: 77, h: 33 },
        { id: 3, x: 200, y: 90, w: 250, h: 120 },
        { id: 4, x: -50, y: 500, w: 60, h: 60 },
      ],
    ];
    for (const set of sets) {
      const both = alignCards(set, "center-both");
      const cx = alignCards(set, "center-x");
      const my = alignCards(set, "middle-y");
      expect(both.map((u) => u.x)).toEqual(cx.map((u) => u.x));
      expect(both.map((u) => u.y)).toEqual(my.map((u) => u.y));
      // every card centre lands on the same point
      const centres = both.map((u, i) => {
        const c = set[i];
        return c ? [u.x + c.w / 2, u.y + c.h / 2] : [0, 0];
      });
      for (const centre of centres) {
        expect(Math.abs((centre[0] ?? 0) - (centres[0]?.[0] ?? 0))).toBeLessThanOrEqual(1);
        expect(Math.abs((centre[1] ?? 0) - (centres[0]?.[1] ?? 0))).toBeLessThanOrEqual(1);
      }
    }
  });

  test("锁定卡不移动、也不进参考包围盒", () => {
    const plan = planAlign(
      [...cards, { id: 9, x: 2000, y: 2000, w: 100, h: 100, locked: true }],
      "center-both",
    );
    expect(plan.movable).toBe(3);
    expect(plan.skippedLocked).toBe(1);
    expect(plan.updates).toEqual(alignCards(cards, "center-both"));
    expect(plan.updates.some((u) => u.id === 9)).toBe(false);
  });

  test("单卡 / 空选 / 只剩一张未锁定：不触发", () => {
    expect(planAlign([], "center-both")).toEqual({
      updates: [],
      movable: 0,
      skippedLocked: 0,
    });
    expect(planAlign(cards.slice(0, 1), "center-both").updates).toEqual([]);
    const oneFree = planAlign(
      cards.map((c, i) => (i === 1 ? { ...c, locked: true } : c)).slice(0, 2),
      "center-both",
    );
    expect(oneFree.updates).toEqual([]);
    expect(oneFree.movable).toBe(1);
    expect(oneFree.skippedLocked).toBe(1);
    // alignCards itself stays identity below two cards
    expect(alignCards(cards.slice(0, 1), "center-both")).toEqual([
      { id: 1, x: 0, y: 10 },
    ]);
    expect(alignCards([], "center-both")).toEqual([]);
  });

  test("planAlign 对既有模式行为不变", () => {
    expect(planAlign(cards, "left").updates.map((u) => u.x)).toEqual([0, 0, 0]);
    expect(planAlign(cards, "row-gap", 24).updates).toEqual(
      alignCards(cards, "row-gap", 24),
    );
  });
});

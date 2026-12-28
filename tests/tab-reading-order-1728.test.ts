// v1.7.28: Tab/Shift+Tab cycles cards in reading order (row
// grouping, left-to-right) with a bilingual aria-live selection
// announcement (kind + title + n/total). Audit found Tab existed
// but walked stacking (z) order with a Chinese-only notice and
// no empty-board feedback; this locks the completed behaviour.
import { describe, expect, test } from "bun:test";
import {
  cycleReadingSelection,
  orderSearchHits,
} from "../client/src/lib/search-hits";
import { selectionAnnounce, setResolvedLocale } from "../client/src/lib/i18n";

// Two rows: row 1 has cards at slightly different y (overlap),
// row 2 below. Stacking order deliberately disagrees.
const cards = [
  { id: 1, x: 600, y: 10, h: 200, z: 1 },
  { id: 2, x: 0, y: 40, h: 200, z: 9 },
  { id: 3, x: 300, y: 0, h: 200, z: 5 },
  { id: 4, x: 100, y: 400, h: 200, z: 2 },
  { id: 5, x: 0, y: 430, h: 200, z: 8 },
];

describe("Tab reading-order cycling v1.7.28", () => {
  test("rows group by vertical overlap, left-to-right inside", () => {
    expect(orderSearchHits(cards).map((c) => c.id)).toEqual([2, 3, 1, 5, 4]);
    expect(cards.map((c) => c.id)).toEqual([1, 2, 3, 4, 5]);
  });

  test("cycle wraps both ends and reports index/total", () => {
    expect(cycleReadingSelection(cards, null, 1)).toMatchObject({
      item: { id: 2 }, index: 0, total: 5,
    });
    expect(cycleReadingSelection(cards, null, -1)).toMatchObject({
      item: { id: 4 }, index: 4, total: 5,
    });
    expect(cycleReadingSelection(cards, 4, 1)?.item.id).toBe(2);
    expect(cycleReadingSelection(cards, 2, -1)?.item.id).toBe(4);
    expect(cycleReadingSelection(cards, 3, 1)?.item.id).toBe(1);
  });

  test("empty board is null (caller announces), single card cycles to itself", () => {
    expect(cycleReadingSelection([], null, 1)).toBeNull();
    expect(cycleReadingSelection([], 7, -1)).toBeNull();
    const one = [{ id: 9, x: 0, y: 0, h: 100 }];
    expect(cycleReadingSelection(one, 9, 1)).toMatchObject({
      item: { id: 9 }, index: 0, total: 1,
    });
    expect(cycleReadingSelection(one, 9, -1)?.item.id).toBe(9);
  });

  test("stale selection restarts from the nearest end", () => {
    expect(cycleReadingSelection(cards, 999, 1)?.item.id).toBe(2);
    expect(cycleReadingSelection(cards, 999, -1)?.item.id).toBe(4);
  });

  test("announcement: kind + title + n/total, bilingual, empty feedback", () => {
    setResolvedLocale("zh");
    expect(selectionAnnounce("character", "人物", "小鹿", 1, 5)).toBe(
      "已选人物「小鹿」（2/5），回车打开属性，方向键移动",
    );
    expect(selectionAnnounce("character", "人物", "", 0, 1)).toContain("「人物」（1/1）");
    expect(selectionAnnounce("", "", "", 0, 0)).toBe("画布上还没有卡片");
    expect(selectionAnnounce("character", "人物", "小鹿", 0, 3, "readOnly")).toContain("只读预览");
    expect(selectionAnnounce("character", "人物", "小鹿", 0, 3, "locked")).toContain("已锁定");
    setResolvedLocale("en");
    try {
      const en = selectionAnnounce("character", "人物", "lumi", 1, 5);
      expect(en).toContain("Selected Character “lumi” (2/5)");
      expect(selectionAnnounce("", "", "", 0, 0)).toBe(
        "No cards on this canvas yet",
      );
    } finally {
      setResolvedLocale("zh");
    }
  });

});

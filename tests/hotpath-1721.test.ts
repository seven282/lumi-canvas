// v1.7.21 component-layer dedup equivalence: the multi-select
// bar and generation queue used to re-scan their lists several
// times per render; the single-pass versions must keep the
// exact bounds, counts and gates of the multi-scan originals.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { selectionStats } from "../client/src/lib/selection-stats";
import { queueItemCounts } from "../client/src/lib/generation-queue";
import { hasCardImage } from "../client/src/lib/card-layers";

const node = (
  kind: string, x: number, y: number, w: number, h: number,
  imageUrl: string | null = null,
) => ({ kind, x, y, w, h, imageUrl, data: {} as Record<string, string> });

describe("v1.7.21 组件层单次遍历等价", () => {
  test("selectionStats 包围盒与四趟 spread-map 一致", () => {
    const sets = [
      [node("shot", 0, 10, 100, 50), node("image", 300, 80, 200, 50),
        node("note", 700, 40, 100, 100)],
      [node("shot", -120.5, 33, 90, 41), node("shot", 55, -80, 130, 200)],
      [node("text", 5, 5, 10, 10)],
    ];
    for (const nodes of sets) {
      const stats = selectionStats(nodes);
      expect(stats.minX).toBe(Math.min(...nodes.map((n) => n.x)));
      expect(stats.minY).toBe(Math.min(...nodes.map((n) => n.y)));
      expect(stats.maxX).toBe(Math.max(...nodes.map((n) => n.x + n.w)));
      expect(stats.maxY).toBe(Math.max(...nodes.map((n) => n.y + n.h)));
    }
    const empty = selectionStats([]);
    expect([empty.minX, empty.minY, empty.maxX, empty.maxY])
      .toEqual([0, 0, 0, 0]);
  });

  test("withImage>0 与 some(hasCardImage) 门控一致", () => {
    const sets = [
      [node("shot", 0, 0, 10, 10), node("note", 0, 0, 10, 10)],
      [node("audio", 0, 0, 10, 10, "u"), node("lottie", 0, 0, 10, 10, "u")],
      [node("audio", 0, 0, 10, 10, "u"), node("image", 0, 0, 10, 10, "u")],
      [],
    ];
    for (const nodes of sets)
      expect(selectionStats(nodes).withImage > 0)
        .toBe(nodes.some((n) => hasCardImage(n)));
  });

  test("queueItemCounts 与三趟 filter 一致", () => {
    const items = ["done", "failed", "waiting", "done", "running",
      "cancelled", "failed"].map((status, i) => ({ status, key: i }));
    const counts = queueItemCounts(items);
    expect(counts.done)
      .toBe(items.filter((i) => i.status === "done").length);
    expect(counts.finished).toBe(
      items.filter((i) => i.status === "done" || i.status === "failed")
        .length);
    expect(counts.failedItems)
      .toEqual(items.filter((i) => i.status === "failed"));
    expect(queueItemCounts([]))
      .toEqual({ done: 0, finished: 0, failedItems: [] });
  });

  test("组件不再重复扫描（源码守卫）", () => {
    const bar = read("client/src/components/chrome/MultiSelectBar.tsx");
    expect(bar).not.toContain("Math.min(...selectedNodes");
    expect(bar).not.toContain("some((n) => hasCardImage(n))");
    expect(bar.match(/selectionStats\(selectedNodes\)/g)).toHaveLength(1);
    const queue = read("client/src/components/chrome/GenerationQueue.tsx");
    expect(queue).not.toContain("items.filter((i) => i.status");
    expect(queue).toContain("queueItemCounts(batchGen.items)");
  });
});

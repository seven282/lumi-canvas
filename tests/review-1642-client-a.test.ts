// Review batch client-A behaviour tests (147/148/153/154/155/156/
// 167/168): pure logic only, no source-text assertions.
import { describe, expect, test } from "bun:test";
import { nextFocusZone } from "../client/src/lib/keyboard-yield";
import {
  firstMenuItemIndex,
  shouldAutoFocusMenu,
} from "../client/src/lib/menu-nav";
import { shouldLoadOfflineCache } from "../client/src/lib/offline-cache";
import { parseOfflineCache } from "../client/src/lib/prefs-payloads";
import { SYNC_POLL_MS } from "../client/src/hooks/useWorkspaceData";
import {
  corridorObstacles,
  mapWithConcurrency,
  pngExportScale,
  PNG_MAX_AREA,
  PNG_MAX_SIDE,
} from "../client/src/lib/canvas-png-scale";
import {
  depCandidates,
  depStateOf,
  dependentsOf,
  type DepCard,
} from "../client/src/lib/card-deps";
import { depIndexOf } from "../client/src/lib/card-deps-index";
import { groupShownByFrame } from "../client/src/lib/node-utils";
import {
  boardStateKey,
  boardStateKeyCacheStats,
  resetBoardStateKeyCacheStats,
} from "../client/src/lib/app-shared";
import {
  pushHistorySnapshot,
  snapshotBytes,
} from "../client/src/hooks/useHistory";
import type { CanvasNode } from "../client/src/lib/types";

function node(patch: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "image", title: "卡", x: 0, y: 0,
    w: 200, h: 200, z: 1, color: "orange", data: {},
    imageUrl: null, thumbUrl: null, imageBlobKey: null,
    thumbBlobKey: null, updatedAt: "2026-12-20T00:00:00.000Z",
    ...patch,
  } as CanvasNode;
}

describe("147 F6 焦点区轮换", () => {
  const all = ["topbar", "rail", "canvas"] as const;
  test("画布 -> 顶栏 -> 左栏 -> 画布，Shift 反向", () => {
    expect(nextFocusZone(all, "canvas", false)).toBe("topbar");
    expect(nextFocusZone(all, "topbar", false)).toBe("rail");
    expect(nextFocusZone(all, "rail", false)).toBe("canvas");
    expect(nextFocusZone(all, "canvas", true)).toBe("rail");
    expect(nextFocusZone(all, "topbar", true)).toBe("canvas");
  });
  test("无焦点按画布算；左栏未挂载（只读）时跳过", () => {
    expect(nextFocusZone(all, null, false)).toBe("topbar");
    expect(nextFocusZone(["topbar", "canvas"], "topbar", false)).toBe("canvas");
    expect(nextFocusZone(["topbar", "canvas"], "canvas", true)).toBe("topbar");
    expect(nextFocusZone([], null, false)).toBeNull();
  });
});

describe("148 菜单焦点策略", () => {
  test("仅键盘打开时自动聚焦首项", () => {
    expect(shouldAutoFocusMenu(true)).toBe(true);
    expect(shouldAutoFocusMenu(false)).toBe(false);
  });
  test("首个可用项跳过禁用项", () => {
    expect(firstMenuItemIndex([true, false, false])).toBe(1);
    expect(firstMenuItemIndex([false])).toBe(0);
    expect(firstMenuItemIndex([true, true])).toBe(-1);
    expect(firstMenuItemIndex([])).toBe(-1);
  });
});

describe("153 离线缓存惰性解析 / 168 轮询间隔", () => {
  test("在线健康打开不解析，离线或报错才解析", () => {
    expect(shouldLoadOfflineCache({
      isOnline: true, workspaceError: false, boardError: false,
    })).toBe(false);
    expect(shouldLoadOfflineCache({
      isOnline: false, workspaceError: false, boardError: false,
    })).toBe(true);
    expect(shouldLoadOfflineCache({
      isOnline: true, workspaceError: true, boardError: false,
    })).toBe(true);
    expect(shouldLoadOfflineCache({
      isOnline: true, workspaceError: false, boardError: true,
    })).toBe(true);
  });
  test("缓存 payload 解析与损坏回落", () => {
    const raw = JSON.stringify({
      boards: [{ id: 1 }], boardId: 1,
      boardData: { nodes: [], edges: [] }, savedAt: 42,
    });
    expect(parseOfflineCache(raw)?.savedAt).toBe(42);
    expect(parseOfflineCache(null)).toBeNull();
    expect(parseOfflineCache("{坏了")).toBeNull();
    expect(parseOfflineCache(JSON.stringify({ boards: [] }))).toBeNull();
  });
  test("同步轮询为 60 秒", () => {
    expect(SYNC_POLL_MS).toBe(60_000);
  });
});

describe("154 整板 PNG 导出上限与并发", () => {
  test("面积封顶：方形大板不再 4096²", () => {
    const r = pngExportScale(4096, 4096);
    expect(r.width * r.height).toBeLessThanOrEqual(PNG_MAX_AREA + 4096);
    expect(r.width).toBeLessThanOrEqual(PNG_MAX_SIDE);
    expect(r.capped).toBe(true);
  });
  test("小板保持 2x 不误报缩小", () => {
    const r = pngExportScale(800, 600);
    expect(r.scale).toBe(2);
    expect(r.capped).toBe(false);
    expect(r.width).toBe(1600);
  });
  test("超宽板按边长封顶且不算面积缩小", () => {
    const r = pngExportScale(20000, 500);
    expect(r.width).toBeLessThanOrEqual(PNG_MAX_SIDE);
    expect(r.capped).toBe(false);
  });
  test("图片加载并发不超过上限且保序", async () => {
    let inFlight = 0;
    let peak = 0;
    const out = await mapWithConcurrency(
      Array.from({ length: 20 }, (_, i) => i),
      5,
      async (i) => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 2));
        inFlight -= 1;
        return i * 2;
      },
    );
    expect(peak).toBeLessThanOrEqual(5);
    expect(out).toEqual(Array.from({ length: 20 }, (_, i) => i * 2));
  });
  test("走廊索引只返回锚点之间的卡", () => {
    const cards = [0, 100, 200, 300, 1000].map((x, i) =>
      node({ id: i + 1, x, w: 40 }));
    const sorted = [...cards].sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
    const hit = corridorObstacles(sorted, 40, 300).map((n) => n.id);
    expect(hit).toEqual([2, 3]);
    expect(corridorObstacles(sorted, 2000, 3000)).toEqual([]);
  });
});

describe("155 甘特依赖索引与旧实现等价", () => {
  const cards: DepCard[] = [
    { id: 1, kind: "shot", title: "一", data: { status: "done" } },
    { id: 2, kind: "shot", title: "二", data: { dependsOn: "1,3" } },
    { id: 3, kind: "shot", title: "三", data: { dependsOn: "2" } },
    { id: 4, kind: "frame", title: "框", data: {} },
    { id: 5, kind: "shot", title: "五", data: { dependsOn: "99" } },
  ];
  const index = depIndexOf(cards);
  test("stateOf / dependentsOf 一致（含缺失前置）", () => {
    for (const card of cards) {
      expect(index.stateOf(card)).toEqual(depStateOf(cards, card));
      expect(index.dependentsOf(card.id)).toEqual(dependentsOf(cards, card.id));
    }
  });
  test("candidatesFor 一致（含成环排除：2 与 3 互为前置链）", () => {
    for (const card of cards) {
      expect(index.candidatesFor(card).map((c) => c.id)).toEqual(
        depCandidates(cards, card).map((c) => c.id),
      );
    }
    // 3 已依赖 2，给 2 加 3 会成环且 3 已是现依赖，两路都排除。
    expect(index.candidatesFor(cards[1] as DepCard).map((c) => c.id))
      .not.toContain(3);
  });
});

describe("156 资产列表分组单遍索引", () => {
  test("成员按 shown 顺序、未分组正确、未显示的框不分组", () => {
    const frame = node({ id: 10, kind: "frame", x: 0, y: 0, w: 500, h: 500 });
    const inside1 = node({ id: 11, x: 10, y: 10, w: 100, h: 100 });
    const inside2 = node({ id: 12, x: 200, y: 10, w: 100, h: 100 });
    const outside = node({ id: 13, x: 900, y: 900, w: 100, h: 100 });
    const nodes = [frame, inside1, inside2, outside];
    const shown = [frame, inside2, outside, inside1];
    const g = groupShownByFrame(nodes, shown);
    expect(g.membersByFrameId.get(10)?.map((n) => n.id)).toEqual([12, 11]);
    expect([...g.groupedIds].sort()).toEqual([11, 12]);
    expect(g.ungrouped.map((n) => n.id)).toEqual([13]);
    // 框不在 shown 里：成员不算已分组。
    const g2 = groupShownByFrame(nodes, [inside1, outside]);
    expect(g2.groupedIds.size).toBe(0);
    expect(g2.ungrouped.map((n) => n.id)).toEqual([11, 13]);
  });
});

describe("167 撤销哈希增量 + 快照字节封顶", () => {
  test("未变更卡命中缓存，只重算变更卡；键仍由内容决定", () => {
    const a = node({ id: 1, data: { prompt: "小鹿" } });
    const b = node({ id: 2, data: { prompt: "森林" } });
    boardStateKey({ nodes: [a, b], edges: [] });
    resetBoardStateKeyCacheStats();
    const b2 = { ...b, title: "改名" };
    const key1 = boardStateKey({ nodes: [a, b2], edges: [] });
    expect(boardStateKeyCacheStats.hits).toBe(1);
    expect(boardStateKeyCacheStats.misses).toBe(1);
    // 同内容新对象（整板重拉）键不变。
    const aCopy = node({ id: 1, data: { prompt: "小鹿" } });
    const bCopy = node({ id: 2, title: "改名", data: { prompt: "森林" } });
    expect(boardStateKey({ nodes: [aCopy, bCopy], edges: [] })).toBe(key1);
  });
  test("字节超预算时丢最旧步、至少留一步、内容不截断", () => {
    const big = (id: number) => ({
      nodes: [node({ id, data: { blob: "x".repeat(1000) } })],
      edges: [],
    });
    const s1 = big(1);
    const s2 = big(2);
    const s3 = big(3);
    const budget = snapshotBytes(s1) * 2;
    let stack = pushHistorySnapshot([], s1, budget);
    stack = pushHistorySnapshot(stack, s2, budget);
    expect(stack).toEqual([s1, s2]);
    stack = pushHistorySnapshot(stack, s3, budget);
    expect(stack).toEqual([s2, s3]);
    // 单步本身超预算也保留（撤销不能一步都没有）。
    expect(pushHistorySnapshot([], s1, 10)).toEqual([s1]);
    expect(snapshotBytes(s1)).toBeGreaterThan(1000);
  });
});

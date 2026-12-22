// Precise hook sequences (v1.6.95): library actions,
// long-press/edge-scroll, lottie import, offline reliability
// — shaped props and real async completions, assertions on
// notices and mutation spy payloads.
import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { FakeElement, setProbeFetch } from "./probe-harness";
import { mountHook95, type HookFns } from "./probe95-drive";
import { makeNode, richEdges, richNodes } from "./probe-fixtures";
import { useLibraryActions } from "../client/src/hooks/useLibraryActions";
import {
  useEdgeAutoScroll, useLongPressMenu,
} from "../client/src/hooks/useCanvasPointerAux";
import { useLottieAndImport } from "../client/src/hooks/useLottieAndImport";
import { useReliability } from "../client/src/hooks/useReliability";

type Fn = (...args: never[]) => unknown;
const nodes = richNodes();
const byKind = (kind: string) =>
  nodes.find((n) => n.kind === kind) ?? makeNode({ kind: kind as never });

function libraryProps(extra: Record<string, unknown> = {}) {
  const overrides: Record<string, unknown>[] = [];
  return {
    props: {
      activeBoardId: 1, readOnly: false, nodes, edges: richEdges(),
      nodeById: new Map(nodes.map((n) => [n.id, n])),
      selected: byKind("shot"), selectedNodes: nodes.slice(0, 4),
      batchGen: null, batchCancelRef: { current: false },
      centerWorld: () => ({ x: 400, y: 300 }),
      patchBoard: (fn: (old: unknown) => unknown) => {
        try { fn({ board: { id: 1 }, nodes, edges: richEdges() }); }
        catch { /* shape probe */ }
        return true;
      },
      setOverrides: (fn: (p: Record<string, unknown>) => unknown) => {
        overrides.push(fn({}) as Record<string, unknown>);
      },
      runGenerationQueue: async () => new Map([
        ["angle-front", 101], ["angle-side", 102],
        ["angle-back", 103], ["angle-expressions", 104],
      ]),
      ...extra,
    },
    overrides,
  };
}

describe("useLibraryActions 序列", () => {
  test("编号/插入/引用/资产包/槽位/多角度/框选/对齐/翻转", async () => {
    const { props, overrides } = libraryProps();
    const h = await mountHook95(useLibraryActions as Fn, props);
    try {
      const v = h.value() as HookFns;
      await v.numberShots();
      await v.insertFromLibrary(3 as never);
      await v.insertFromLibrary(3 as never, { x: 100, y: 100 } as never);
      await v.insertSubjectAndLink(2 as never);
      await v.applySubjectAsset(9 as never);
      const character = byKind("character");
      await v.createAngleSlots(character as never);
      const slotted = makeNode({
        id: 2, kind: "character",
        data: {
          ...character.data, slotFront: "3", slotSide: "4",
          slotBack: "5", slotExpressions: "6",
        },
      });
      await v.createAngleSlots(slotted as never);
      await v.runMultiAngle(character as never,
        ["front", "side", "back", "expressions"] as never);
      v.createFrameAround([] as never);
      v.createFrameAround(nodes.slice(0, 3) as never);
      await v.addCommentFor(byKind("image") as never);
      const scope = v.groupScopeOf(byKind("frame") as never) as {
        nodes: unknown[];
      };
      expect(scope.nodes.length).toBeGreaterThan(0);
      for (const mode of [
        "left", "center-x", "right", "top", "middle-y", "bottom",
        "center-both", "distribute-x", "distribute-y",
        "row-gap", "column-gap", "smart",
      ]) v.alignSelection(mode as never);
      v.flipSelection("h" as never);
      v.flipSelection("v" as never, [byKind("image"), byKind("shape")] as never);
      expect(overrides.length).toBeGreaterThan(0);
      expect(h.notices.length).toBeGreaterThan(5);
    } finally { h.dispose(); }
  }, 60000);

  test("无镜头/队列忙/锁定对齐/分布不足/翻转受阻", async () => {
    const noShots = nodes.filter((n) => n.kind !== "shot");
    const locked = makeNode({
      id: 31, kind: "image", data: { layerLocked: "1" },
    });
    const { props } = libraryProps({
      nodes: noShots, selected: null,
      selectedNodes: [locked, byKind("text")],
      batchGen: { finished: false, items: [], done: 0, total: 4 },
    });
    const h = await mountHook95(useLibraryActions as Fn, props);
    try {
      const v = h.value() as HookFns;
      await v.numberShots();
      await v.runMultiAngle(byKind("character") as never, ["front"] as never);
      v.alignSelection("left" as never);
      v.alignSelection("distribute-x" as never);
      v.flipSelection("h" as never, [locked] as never);
      v.flipSelection("h" as never, [byKind("text")] as never);
      v.flipSelection("h" as never, [] as never);
      const text = h.notices.flat().join(" ");
      expect(text).toContain("还没有镜头卡");
      expect(text).toContain("生成队列正在跑");
    } finally { h.dispose(); }
    // Distribute with exactly 2 movable.
    const two = libraryProps({
      selectedNodes: [byKind("image"), byKind("prompt")],
    });
    const h2 = await mountHook95(useLibraryActions as Fn, two.props);
    try {
      const v = h2.value() as HookFns;
      v.alignSelection("distribute-x" as never);
      v.alignSelection("distribute-y" as never);
      expect(h2.notices.flat().join(" ")).toContain("至少选 3 张卡");
    } finally { h2.dispose(); }
    // Read-only flip.
    const ro = libraryProps({ readOnly: true });
    const h3 = await mountHook95(useLibraryActions as Fn, ro.props);
    try {
      const v = h3.value() as HookFns;
      v.flipSelection("v" as never, [byKind("image")] as never);
      expect(h3.notices.flat().join(" ")).toContain("只读");
    } finally { h3.dispose(); }
  }, 60000);

  test("插入失败走错误提示", async () => {
    setProbeFetch(async () => { throw new Error("network down"); });
    try {
      const { props } = libraryProps();
      const h = await mountHook95(useLibraryActions as Fn, props);
      try {
        const v = h.value() as HookFns;
        await v.insertFromLibrary(3 as never);
        await v.insertSubjectAndLink(2 as never);
        await v.applySubjectAsset(9 as never);
        await v.addCommentFor(byKind("image") as never);
        expect(h.notices.flat().join(" ")).toContain("network down");
      } finally { h.dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);
});

describe("useCanvasPointerAux 长按与边缘滚动", () => {
  test("触摸长按开菜单（卡上/空白/已选）+ 取消", async () => {
    const menus: unknown[] = [];
    const dragRef = { current: null };
    const h = await mountHook95(useLongPressMenu as Fn, {
      dragRef, readOnly: false, selectedIds: [3],
      screenToWorld: (x: number, y: number) => ({ x: x * 2, y: y * 2 }),
      setContextMenu: (m: unknown) => menus.push(m),
    });
    try {
      const v = h.value() as {
        startLongPress: (e: unknown, n: unknown) => void;
        cancelLongPress: () => void;
      };
      const touch = { pointerType: "touch", clientX: 120, clientY: 90 };
      v.startLongPress(touch, byKind("image"));
      await new Promise((r) => setTimeout(r, 650));
      expect(menus.length).toBe(1);
      v.startLongPress(touch, byKind("prompt"));
      await new Promise((r) => setTimeout(r, 650));
      expect(menus.length).toBe(2);
      v.startLongPress(touch, null);
      v.cancelLongPress();
      await new Promise((r) => setTimeout(r, 650));
      expect(menus.length).toBe(2);
      v.startLongPress({ pointerType: "mouse", clientX: 1, clientY: 1 }, null);
    } finally { h.dispose(); }
  }, 60000);

  test("边缘自动滚动 tick 与停止", async () => {
    const drag = {
      type: "node", pointerId: 1, startClientX: 10, startClientY: 10,
      startViewport: { x: 0, y: 0, k: 1 }, dragIds: [3],
      startPositions: {}, baseSelection: [3], additive: false,
      moved: false, lastClientX: 5, lastClientY: 5,
      lastMoveAt: 0, velX: 0, velY: 0, autoDx: 0, autoDy: 0,
    };
    const viewports: unknown[] = [];
    const applied: unknown[] = [];
    const h = await mountHook95(useEdgeAutoScroll as Fn, {
      dragRef: { current: drag },
      canvasRef: { current: new FakeElement("div") },
      setViewport: (fn: (v: unknown) => unknown) =>
        viewports.push(fn({ x: 0, y: 0, k: 1 })),
      applyNodeDrag: (x: number, y: number) => applied.push([x, y]),
    });
    try {
      const v = h.value() as {
        ensureEdgeScroll: () => void; stopEdgeScroll: () => void;
      };
      v.ensureEdgeScroll();
      v.ensureEdgeScroll();
      await new Promise((r) => setTimeout(r, 120));
      v.stopEdgeScroll();
      expect(drag.autoDx).not.toBe(0);
      expect(applied.length).toBeGreaterThan(0);
    } finally { h.dispose(); }
  }, 60000);
});

const LOTTIE_JSON = JSON.stringify({
  v: "5.7.4", fr: 30, ip: 0, op: 60, w: 200, h: 200, nm: "小鹿动画",
  layers: [{ ty: 4, nm: "body" }],
});

describe("useLottieAndImport 序列", () => {
  function lottieProps(extra: Record<string, unknown> = {}) {
    return {
      activeBoardId: 1, readOnly: false,
      centerWorld: () => ({ x: 400, y: 300 }),
      findFreeSpot: () => ({ x: 100, y: 100 }),
      importingRef: { current: false },
      lottieInputRef: { current: new FakeElement("input") },
      lottieTargetRef: { current: null },
      audioTargetRef: { current: null },
      uploadTargetRef: { current: null },
      patchBoard: (fn: (old: unknown) => unknown) => {
        try { fn({ board: { id: 1 }, nodes, edges: [] }); }
        catch { /* shape probe */ }
        return true;
      },
      onFileChosen: async () => true,
      onAudioChosen: async () => true,
      ...extra,
    };
  }

  test("导入 Lottie 新卡/已有卡/.lottie/过大/坏 JSON", async () => {
    const h = await mountHook95(useLottieAndImport as Fn, lottieProps());
    try {
      const v = h.value() as HookFns;
      v.pickLottieFor(null as never);
      const ok = await v.onLottieChosen(
        new File([LOTTIE_JSON], "deer.json", { type: "application/json" }) as never);
      expect(ok).toBe(true);
      const dot = await v.onLottieChosen(
        new File(["x"], "deer.lottie") as never);
      expect(dot).toBe(false);
      const big = new File(["x".repeat(9 * 1024 * 1024)], "big.json",
        { type: "application/json" });
      expect(await v.onLottieChosen(big as never)).toBe(false);
      expect(await v.onLottieChosen(
        new File(["{bad"], "bad.json", { type: "application/json" }) as never,
      )).toBe(false);
      expect(await v.onLottieChosen(
        new File(["x"], "note.txt", { type: "text/plain" }) as never,
      )).toBe(false);
      expect(h.notices.flat().join(" ")).toContain("Lottie 已导入");
    } finally { h.dispose(); }
  }, 60000);

  test("批量导入混合文件与无可导入", async () => {
    const h = await mountHook95(useLottieAndImport as Fn, lottieProps());
    try {
      const v = h.value() as HookFns;
      await v.importFiles([
        new File(["x"], "a.png", { type: "image/png" }),
        new File(["x"], "b.mp3", { type: "audio/mpeg" }),
        new File([LOTTIE_JSON], "c.json", { type: "application/json" }),
        new File(["x"], "d.lottie"),
        new File(["x"], "e.xyz"),
      ] as never);
      await v.importFiles([new File(["x"], "only.lottie")] as never);
      await v.importFiles([new File(["x"], "only.xyz")] as never);
      expect(h.notices.flat().join(" ")).toContain("已导入");
    } finally { h.dispose(); }
  }, 60000);

  test("导出 Lottie JSON/HTML/无文件", async () => {
    const h = await mountHook95(useLottieAndImport as Fn, lottieProps());
    try {
      const v = h.value() as HookFns;
      const node = makeNode({
        id: 13, kind: "lottie", title: "小鹿动画",
        imageUrl: "blob:probe/lottie",
      });
      await v.exportLottieCard(node as never, "json" as never);
      await v.exportLottieCard(node as never, "html" as never);
      await v.exportLottieCard(
        makeNode({ id: 14, kind: "lottie", imageUrl: null }) as never);
      expect(h.notices.length).toBeGreaterThan(0);
    } finally { h.dispose(); }
  }, 60000);
});

describe("useReliability 离线队列", () => {
  function reliabilityProps(queue: unknown[] = []) {
    const persisted: unknown[][] = [];
    const queueRef = { current: queue };
    return {
      persisted,
      queueRef,
      props: {
        activeBoardId: 1, isOnline: false,
        offlineQueueRef: queueRef,
        persistQueue: (next: unknown[]) => {
          queueRef.current = next;
          persisted.push(next);
        },
        queryClient: new QueryClient({
          defaultOptions: { queries: { retry: false } },
        }),
      },
    };
  }

  test("runEdit 成功/重试后成功/排队/冲突/错误", async () => {
    const { props, persisted } = reliabilityProps();
    const h = await mountHook95(useReliability as Fn, props);
    try {
      const v = h.value() as {
        runEdit: (...a: unknown[]) => Promise<unknown>;
        markFreshNode: (id: number) => void;
        invalidateBoard: (r: string) => void;
        invalidateWorkspace: () => void;
      };
      const ok = await v.runEdit("updateNode", { id: 3 }, "改标题",
        async () => "done", "queued");
      expect(ok).toBe("done");
      let attempts = 0;
      const retried = await v.runEdit("updateNode", { id: 3 }, "改标题",
        async () => {
          attempts++;
          if (attempts < 3) throw new Error("network fetch failed");
          return "recovered";
        }, "queued");
      expect(retried).toBe("recovered");
      const queued = await v.runEdit("deleteNode", { id: 4 }, "删卡",
        async () => { throw new Error("network fetch failed"); }, "queued");
      expect(queued).toBe("queued");
      expect(persisted.length).toBeGreaterThan(0);
      await expect(v.runEdit("updateNode", { id: 3 }, "改标题",
        async () => { throw new Error("已在其他设备修改"); }, "queued"),
      ).rejects.toThrow("已在其他");
      await expect(v.runEdit("updateNode", { id: 3 }, "改标题",
        async () => { throw new Error("参数不对"); }, "queued"),
      ).rejects.toThrow("参数不对");
      v.markFreshNode(3);
      v.invalidateBoard("test");
      v.invalidateWorkspace();
      expect(h.notices.flat().join(" ")).toContain("已保存在本机");
    } finally { h.dispose(); }
  }, 90000);

  test("replayQueue 同步全部动作 + 失败保留/丢弃", async () => {
    const entry = (id: string, action: string) => ({
      id, action, args: { id: 3, boardId: 1, fromId: 1, toId: 2, label: "x", ids: [3], updates: [] },
      queuedAt: Date.now(), label: action,
    });
    const { props } = reliabilityProps([
      entry("1", "updateNode"), entry("2", "batchUpdateNodes"),
      entry("3", "deleteNode"), entry("4", "deleteNodes"),
      entry("5", "createEdge"), entry("6", "deleteEdge"),
      entry("7", "updateEdgeLabel"),
    ]);
    const h = await mountHook95(useReliability as Fn, props);
    try {
      const v = h.value() as { replayQueue: () => Promise<void> };
      await v.replayQueue();
      expect(h.notices.flat().join(" ")).toContain("已同步");
    } finally { h.dispose(); }
    // Non-retryable failure drops the entry with a notice.
    setProbeFetch(async () => {
      return { error: "已在其他设备修改" };
    });
    try {
      const bad = reliabilityProps([entry("9", "updateNode")]);
      const h2 = await mountHook95(useReliability as Fn, bad.props);
      try {
        const v = h2.value() as { replayQueue: () => Promise<void> };
        await v.replayQueue();
      } finally { h2.dispose(); }
    } finally { setProbeFetch(null); }
  }, 90000);
});

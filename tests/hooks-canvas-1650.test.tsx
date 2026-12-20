// Hooks behaviour tests, canvas half (v1.6.50, CI #217):
// split from hooks-behavior-1650.test.tsx for the 600-line
// test-file cap. Same render-probe approach: drive the
// real hook logic with fake props, assert observable
// effects (culling, edge geometry, timeline reorder, gen
// presets, @mention state). No DOM, no source assertions.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { useCanvasDerived } from "../client/src/hooks/useCanvasDerived";
import { useTimelineActions } from "../client/src/hooks/useTimelineActions";
import { useGenPresets } from "../client/src/hooks/useGenPresets";
import { useAtMention } from "../client/src/hooks/useAtMention";
import {
  readGenPresets,
  readLastSeed,
  readPromptHistory,
} from "../client/src/lib/prefs";
import type { CanvasEdge, CanvasNode } from "../client/src/lib/types";

function probe<T>(useHook: () => T): T {
  let captured: T | undefined;
  function Probe() {
    captured = useHook();
    return null;
  }
  renderToString(<Probe />);
  if (captured === undefined) throw new Error("probe did not render");
  return captured;
}

function node(patch: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "image", title: "卡", x: 0, y: 0,
    w: 200, h: 200, z: 1, color: "orange", data: {},
    imageUrl: null, thumbUrl: null, imageBlobKey: null,
    thumbBlobKey: null, updatedAt: "2026-12-20T00:00:00.000Z",
    ...patch,
  } as CanvasNode;
}

const edge = (id: number, fromId: number, toId: number): CanvasEdge =>
  ({ id, boardId: 1, fromId, toId, label: "" }) as CanvasEdge;

function fakeWindow() {
  const g = globalThis as Record<string, unknown>;
  const saved = g.window;
  const store = new Map<string, string>();
  g.window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  return () => {
    g.window = saved;
  };
}

describe("useCanvasDerived 可见性裁剪与连线几何", () => {
  function setup(patch: Record<string, unknown> = {}) {
    const nodes = (patch.nodes as CanvasNode[] | undefined) ?? [
      node({ id: 1, x: 0, y: 0 }),
      node({ id: 2, x: 400, y: 0 }),
      node({ id: 3, x: 800, y: 0, data: { hidden: "1" } }),
    ];
    const edges = (patch.edges as CanvasEdge[] | undefined) ?? [
      edge(1, 1, 2), edge(2, 2, 3),
    ];
    const notices: string[] = [];
    const api = probe(() =>
      useCanvasDerived({
        activeBoardId: 1,
        canvasSize: { w: 1000, h: 800 },
        connectFromId: null,
        draggingId: null,
        edges,
        highlightId: null,
        invalidateBoard: () => {},
        patchBoard: () => true,
        markFreshNode: () => {},
        nodeById: new Map(nodes.map((n) => [n.id, n])),
        nodes,
        opening: false,
        perfHintBoardRef: { current: null },
        pointerWorld: null,
        readOnly: false,
        selectedEdgeId: null,
        selectedIds: [],
        setEdgeInsertId: () => {},
        setEdgeLabelDraft: () => {},
        setSelectedEdgeId: () => {},
        setSelectedId: () => {},
        showNotice: (t) => notices.push(t),
        smoothMode: false,
        toggleSmoothMode: () => {},
        viewport: { x: 0, y: 0, k: 1 },
        ...(patch.props as Record<string, unknown> | undefined),
      } as never),
    );
    return { api, notices };
  }

  test("small board: hidden cards and their edges leave the canvas", () => {
    const { api } = setup();
    expect(api.visibleNodes.map((n) => n.id)).toEqual([1, 2]);
    expect(api.visibleEdges.map((e) => e.id)).toEqual([1]);
    expect(api.selectedEdge).toBeNull();
    expect(api.connectPreview).toBeNull();
    expect(api.perfNow.level).toBeDefined();
  });

  test("edgePath routes and caches; missing endpoint is null", () => {
    const { api } = setup();
    const first = api.edgePath(edge(1, 1, 2));
    const second = api.edgePath(edge(1, 1, 2));
    expect(first?.d).toBe(second?.d);
    expect(first?.d.startsWith("M")).toBe(true);
    expect(api.edgePath(edge(9, 1, 999))).toBeNull();
  });

  test("selected edge geometry + connect preview follow the pointer", () => {
    const { api } = setup({
      props: {
        selectedEdgeId: 1,
        connectFromId: 1,
        pointerWorld: { x: 900, y: 300 },
      },
    });
    expect(api.selectedEdge?.id).toBe(1);
    expect(api.selectedEdgeGeom?.d).toBeDefined();
    expect(api.connectPreview?.x2).toBe(900);
    expect(api.connectPreview?.d).toContain("C");
  });

  test("large board culls off-screen cards but keeps the selection", () => {
    const nodes = Array.from({ length: 40 }, (_, i) =>
      node({ id: i + 1, x: i * 1000, y: 0 }),
    );
    const { api } = setup({
      nodes,
      edges: [edge(1, 1, 2), edge(2, 30, 31)],
      props: { selectedIds: [40] },
    });
    const ids = api.visibleNodes.map((n) => n.id);
    expect(ids).toContain(1);
    expect(ids).toContain(40);
    expect(ids).not.toContain(30);
    expect(api.visibleEdges.map((e) => e.id)).toEqual([1]);
  });

  test("insertOnEdge guards: no board / read-only / dangling edge", async () => {
    const noBoard = setup({ props: { activeBoardId: null } });
    await noBoard.api.insertOnEdge(edge(1, 1, 2), "note");
    const readOnly = setup({ props: { readOnly: true } });
    await readOnly.api.insertOnEdge(edge(1, 1, 2), "note");
    const dangling = setup();
    await dangling.api.insertOnEdge(edge(9, 1, 999), "note");
    expect(noBoard.notices).toEqual([]);
    expect(readOnly.notices).toEqual([]);
    expect(dangling.notices).toEqual([]);
  });
});

describe("useTimelineActions 分镜顺序与形状样式", () => {
  const shots = [1, 2, 3].map((i) =>
    node({ id: i, kind: "shot", data: { seq: String(i) } }),
  );
  function setup(activeBoardId: number | null = 1) {
    const batch: unknown[] = [];
    const updates: unknown[] = [];
    const notices: string[] = [];
    const api = probe(() =>
      useTimelineActions({
        activeBoardId,
        batchUpdateNodes: { mutate: (v: unknown) => batch.push(v) } as never,
        edges: [],
        invalidateBoard: () => {},
        patchBoard: () => true,
        nodes: shots,
        showNotice: (t) => notices.push(t),
        updateNode: { mutate: (v: unknown) => updates.push(v) } as never,
      }),
    );
    return { api, batch, updates, notices };
  }

  test("reorderShots writes only the seq values that change", () => {
    const { api, batch } = setup();
    api.reorderShots([shots[2]!, shots[1]!, shots[0]!]);
    expect(batch).toEqual([{
      updates: [
        { id: 3, data: { seq: "1" } },
        { id: 1, data: { seq: "3" } },
      ],
    }]);
    api.reorderShots(shots);
    expect(batch).toHaveLength(1);
  });

  test("moveShotInTimeline swaps neighbours, stops at the ends", () => {
    const { api, batch } = setup();
    api.moveShotInTimeline(shots[0]!, 1);
    expect(batch).toHaveLength(1);
    api.moveShotInTimeline(shots[0]!, -1);
    api.moveShotInTimeline(shots[2]!, 1);
    api.moveShotInTimeline(node({ id: 999, kind: "shot" }), 1);
    expect(batch).toHaveLength(1);
  });

  test("updateShapeStyle merges the patch over current style", () => {
    const { api, updates } = setup();
    api.updateShapeStyle(node({ id: 8, kind: "shape" }), { radius: 4 });
    const sent = updates[0] as { id: number; data: Record<string, string> };
    expect(sent.id).toBe(8);
    expect(sent.data.radius).toBe("4");
    expect(sent.data.shapeType).toBe("rect");
  });

  test("toggleShotLink without a board is a no-op", async () => {
    const { api, notices } = setup(null);
    await api.toggleShotLink(shots[0]!, node({ id: 9, kind: "subject" }));
    expect(notices).toEqual([]);
  });
});

describe("useGenPresets 种子/预设/历史", () => {
  test("seed from card, remember, apply and save presets", () => {
    const restore = fakeWindow();
    try {
      const setters: string[] = [];
      const notices: string[] = [];
      const api = probe(() =>
        useGenPresets({
          node: node({ data: { genSeed: "00123abc" } }),
          genInstruction: "小鹿在森林里",
          orientation: "portrait",
          useReference: true,
          strength: { referenceWeight: 60, styleStrength: 40, styleRefWeight: 0 },
          setGenInstruction: (v) => setters.push(`ins:${v}`),
          setOrientation: (v) => setters.push(`ori:${v}`),
          setUseReference: (v) => setters.push(`ref:${String(v)}`),
          setStrength: (v) => setters.push(`str:${v.referenceWeight}`),
          showNotice: (t) => notices.push(t),
        }),
      );
      expect(api.seed).toBe("123");
      expect(api.promptHistory).toEqual([]);
      api.rememberInstruction();
      expect(readPromptHistory()).toContain("小鹿在森林里");
      expect(readLastSeed()).toBe("123");
      api.applyPreset({
        name: "森林", instruction: "草地", orientation: "landscape",
        seed: "42", useReference: false, referenceWeight: 80,
      });
      expect(setters).toContain("ins:草地");
      expect(setters).toContain("ori:landscape");
      expect(setters).toContain("ref:false");
      expect(setters).toContain("str:80");
      expect(notices[0]).toContain("已套用预设「森林」");
      api.savePreset();
      expect(readGenPresets()).toHaveLength(1);
      expect(readGenPresets()[0]?.instruction).toBe("小鹿在森林里");
      expect(notices[1]).toContain("参数预设已保存");
    } finally {
      restore();
    }
  });

  test("empty instruction is not remembered", () => {
    const restore = fakeWindow();
    try {
      const api = probe(() =>
        useGenPresets({
          node: node({}),
          genInstruction: "   ",
          orientation: "square",
          useReference: false,
          strength: { referenceWeight: 0, styleStrength: 0, styleRefWeight: 0 },
          setGenInstruction: () => {},
          setOrientation: () => {},
          setUseReference: () => {},
          setStrength: () => {},
          showNotice: () => {},
        }),
      );
      expect(api.seed).toBe("");
      api.rememberInstruction();
      expect(readPromptHistory()).toEqual([]);
    } finally {
      restore();
    }
  });
});

describe("useAtMention @引用初始状态", () => {
  test("nothing mentioned: empty chips/candidates, pick is a no-op", () => {
    const inputs: string[] = [];
    const api = probe(() =>
      useAtMention({
        nodes: [
          node({ id: 1, kind: "subject", title: "小鹿", imageUrl: "/a.png" }),
          node({ id: 2, kind: "note", title: "说明" }),
        ],
        input: "你好 @",
        setInput: (t) => inputs.push(t),
        inputRef: { current: null },
      }),
    );
    expect(api.mentioned).toEqual([]);
    expect(api.candidates).toEqual([]);
    expect(api.pickerOpen).toBe(false);
    expect(api.imageIds).toEqual([]);
    expect(api.context).toBeNull();
    expect(api.nodesById.get(1)?.title).toBe("小鹿");
    api.pick({ id: 1, kind: "subject", title: "小鹿", alias: "", hasImage: true });
    expect(inputs).toEqual([]);
    // State transitions execute without a DOM (no re-render here).
    api.onInputChange("你好 @小", 5);
    api.closePicker();
    api.remove(1);
    api.clear();
  });
});

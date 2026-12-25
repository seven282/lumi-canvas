// Code-review items 151 + 163 (v1.6.44): structural mutations
// patch the board/workspace caches locally instead of refetching
// the whole board, and components.css is split by domain under
// per-file ratchets. The fake query client records every
// invalidation, so create/delete/generate/upload flows prove
// they trigger no getBoard/getWorkspace refetch.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { read, root } from "./source-read";
import { join } from "node:path";
import {
  applyBoardCachePatch,
  applyNodeEdgePatch,
  type BoardCacheClient,
} from "../client/src/lib/board-patch";
import type {
  Board,
  BoardData,
  CanvasEdge,
  CanvasNode,
} from "../client/src/lib/types";


const node = (id: number, title = `n${id}`): CanvasNode =>
  ({ id, boardId: 5, title }) as CanvasNode;
const edge = (id: number, fromId: number, toId: number): CanvasEdge =>
  ({ id, fromId, toId, label: "" }) as CanvasEdge;

class FakeClient implements BoardCacheClient {
  cache = new Map<string, unknown>();
  invalidated: string[] = [];
  setQueryData<T>(
    queryKey: unknown[],
    updater: (old: T | undefined) => T | undefined,
  ): unknown {
    const key = JSON.stringify(queryKey);
    const next = updater(this.cache.get(key) as T | undefined);
    if (next !== undefined) this.cache.set(key, next);
    return next;
  }
  invalidateQueries(options: { queryKey: unknown[] }): Promise<unknown> {
    this.invalidated.push(JSON.stringify(options.queryKey));
    return Promise.resolve();
  }
  board(): BoardData {
    return this.cache.get('["board",5]') as BoardData;
  }
  workspace(): { boards: Board[]; total: number } {
    return this.cache.get('["workspace"]') as {
      boards: Board[];
      total: number;
    };
  }
}

function seeded(): FakeClient {
  const client = new FakeClient();
  client.cache.set('["board",5]', {
    rev: 7,
    nodes: [node(1), node(2)],
    edges: [edge(10, 1, 2)],
    totalNodes: 2,
    totalEdges: 1,
    truncated: false,
  } as BoardData);
  client.cache.set('["workspace"]', {
    boards: [
      { id: 5, name: "当前", nodeCount: 2, rev: 7 },
      { id: 6, name: "别的", nodeCount: 9, rev: 3 },
    ] as Board[],
    total: 2,
  });
  return client;
}

describe("151 本地 patch 不触发整板/工作区重拉", () => {
  test("创建卡：本地增卡 + rev/nodeCount 同步，零失效", () => {
    const client = seeded();
    const untouched = client.board().nodes[0];
    const ok = applyBoardCachePatch(
      client,
      5,
      (old) => applyNodeEdgePatch(old, { nodes: [node(3)] }),
      1,
    );
    expect(ok).toBe(true);
    expect(client.invalidated).toEqual([]);
    expect(client.board().nodes.map((n) => n.id)).toEqual([1, 2, 3]);
    expect(client.board().nodes[0]).toBe(untouched);
    expect(client.board().rev).toBe(8);
    expect(client.board().totalNodes).toBe(3);
    expect(client.workspace().boards[0]).toMatchObject({
      nodeCount: 3,
      rev: 8,
    });
    // Untouched boards keep identity in the workspace list.
    expect(client.workspace().boards[1]?.nodeCount).toBe(9);
  });

  test("删除卡：本地删卡+入射边，零失效", () => {
    const client = seeded();
    const ok = applyBoardCachePatch(
      client,
      5,
      (old) => applyNodeEdgePatch(old, { removeNodeIds: [2] }),
      1,
    );
    expect(ok).toBe(true);
    expect(client.invalidated).toEqual([]);
    expect(client.board().nodes.map((n) => n.id)).toEqual([1]);
    expect(client.board().edges).toEqual([]);
    expect(client.board().totalNodes).toBe(1);
    expect(client.board().totalEdges).toBe(0);
    expect(client.workspace().boards[0]?.nodeCount).toBe(1);
  });

  test("生成落卡：新卡+生成结果边一次 patch，零失效", () => {
    const client = seeded();
    const ok = applyBoardCachePatch(
      client,
      5,
      (old) =>
        applyNodeEdgePatch(old, {
          nodes: [node(9, "生成图")],
          edges: [edge(20, 1, 9)],
        }),
      1,
    );
    expect(ok).toBe(true);
    expect(client.invalidated).toEqual([]);
    expect(client.board().edges.map((e) => e.id)).toEqual([10, 20]);
    expect(client.board().rev).toBe(8);
  });

  test("上传换图：字段 patch 不增删卡，零失效", () => {
    const client = seeded();
    const ok = applyBoardCachePatch(
      client,
      5,
      (old) =>
        applyNodeEdgePatch(old, {
          nodePatches: new Map([
            [1, { imageUrl: "blob:x", imageBlobKey: "k1" }],
          ]),
        }),
      1,
    );
    expect(ok).toBe(true);
    expect(client.invalidated).toEqual([]);
    expect(client.board().nodes[0]?.imageUrl).toBe("blob:x");
    expect(client.board().totalNodes).toBe(2);
  });

  test("截断板 totals 按增量走，不被缓存长度压低", () => {
    const client = seeded();
    const board = client.board();
    client.cache.set('["board",5]', {
      ...board,
      totalNodes: 5000,
      totalEdges: 9000,
      truncated: true,
    });
    applyBoardCachePatch(
      client,
      5,
      (old) => applyNodeEdgePatch(old, { nodes: [node(3)] }),
      1,
    );
    expect(client.board().totalNodes).toBe(5001);
    expect(client.workspace().boards[0]?.nodeCount).toBe(5001);
  });

  test("无缓存回 false 交调用方整板重拉；工作区缺板只失效工作区", () => {
    const empty = new FakeClient();
    expect(
      applyBoardCachePatch(empty, 5, (old) =>
        applyNodeEdgePatch(old, { nodes: [node(1)] }),
      ),
    ).toBe(false);
    expect(empty.invalidated).toEqual([]);
    expect(
      applyBoardCachePatch(empty, null, (old) =>
        applyNodeEdgePatch(old, { nodes: [node(1)] }),
      ),
    ).toBe(false);

    const client = seeded();
    client.cache.set('["workspace"]', { boards: [], total: 0 });
    const ok = applyBoardCachePatch(
      client,
      5,
      (old) => applyNodeEdgePatch(old, { nodes: [node(3)] }),
      1,
    );
    expect(ok).toBe(true);
    // Board itself patched; only the workspace list refetches.
    expect(client.invalidated).toEqual(['["workspace"]']);
  });
});

describe("151 invalidateBoard 剩余调用点审计", () => {
  const walk = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
    );
  const sources = walk("client/src").filter((f) => /\.tsx?$/.test(f));

  test("无裸 invalidateBoard()，每处保留都写明理由", () => {
    const bare: string[] = [];
    const reasons = new Map<string, number>();
    for (const file of sources) {
      const text = read(file);
      if (/invalidateBoard\(\)|props\.invalidate\(\)/.test(text)) {
        bare.push(file);
      }
      for (const m of text.matchAll(
        /invalidate(?:Board)?\("([a-z-]+)"\)/g,
      )) {
        reasons.set(m[1]!, (reasons.get(m[1]!) ?? 0) + 1);
      }
    }
    expect(bare).toEqual([]);
    // Unconditional whole-board refetches: undo/redo, snapshot
    // restore, trash restore, offline replay + three reconcile
    // paths. Everything else is the no-cache fallback, which
    // only fires when the board was never cached.
    const retained = [...reasons.entries()].filter(
      ([reason]) => reason !== "no-cache-fallback",
    );
    expect(Object.fromEntries(retained)).toEqual({
      "offline-replay-reconcile": 1,
      "snapshot-restore": 1,
      "trash-restore": 1,
      "undo-redo-replace": 1,
      "undo-conflict-refresh": 1,
      "insert-on-edge-reconcile": 1,
      "merge-partial-failure": 1,
      "ai-upload": 1,
      // v1.7.15 node-separation migration: structural, counts
      // come back but new cards/edges refetch whole-board.
      "separate-prompt-nodes": 1,
    });
    // Ratchet, only ever lowered: 48 at v1.6.44, 9 at
    // v1.6.55 (patchOrRefetch owns the fallback for 40 call
    // sites; the rest are applyBoardPatch/patchBoardNodes/
    // patched shapes in useBoardMutations + uploads). New
    // structural paths must patch locally instead of adding a
    // fallback; removing one lowers this cap in the same round.
    expect(reasons.get("no-cache-fallback") ?? 0).toBeLessThanOrEqual(9);
  });

  test("workspace 查询带 staleTime，结构性变更仍靠显式失效", () => {
    const hook = read("client/src/hooks/useWorkspaceData.ts");
    expect(hook).toContain('queryKey: ["workspace"]');
    expect(hook).toContain("staleTime: 45_000");
    // Explicit invalidation bypasses staleTime, so project
    // create/rename/delete/import still refetch the list.
    expect(read("client/src/hooks/useReliability.ts")).toContain(
      "invalidateWorkspace",
    );
  });

  test("结构性变更入口走 patchBoard 而非整板重拉", () => {
    for (const file of [
      "client/src/hooks/useBoardMutations.ts",
      "client/src/hooks/useLibraryActions.ts",
      "client/src/hooks/useGenerationQueue.ts",
      "client/src/hooks/useImageUpload.ts",
      "client/src/hooks/useAudioUpload.ts",
      "client/src/hooks/useLottieAndImport.ts",
      "client/src/hooks/useShotActions.ts",
      "client/src/hooks/useCanvasDerived.ts",
    ]) {
      expect(read(file)).toContain("patchBoard");
    }
    // Project create/rename/delete + import/story creation only
    // stale the workspace list.
    expect(read("client/src/components/panels/BoardMenu.tsx")).toContain(
      "invalidateWorkspace",
    );
    expect(read("client/src/hooks/useImportFile.ts")).toContain(
      "invalidateWorkspace();",
    );
  });
});

describe("163 components.css 按域拆分 + 棘轮", () => {
  const parts = [
    "components-utilities.css",
    "components-dialogs.css",
    "components-controls.css",
    "components-chrome.css",
    "components-forms.css",
  ];

  test("拆分文件齐全、各自在棘轮内、index 按原序导入", () => {
    const index = read("client/src/styles/index.css");
    const order = parts.map((p) => index.indexOf(p));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // components.css itself is gone; chrome/glass still win last.
    expect(index).not.toContain('"./components.css"');
    expect(index.indexOf("components-forms.css")).toBeLessThan(
      index.indexOf('"./chrome.css"'),
    );
    for (const part of parts) {
      const lines = read(`client/src/styles/${part}`).split("\n").length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  test("拆分不丢规则：关键选择器仍在且层级不变", () => {
    // Coarse-pointer rules live unlayered in chrome.css (#383),
    // so the needle search spans the split parts + chrome.
    const all = [...parts, "chrome.css"]
      .map((p) => read(`client/src/styles/${p}`))
      .join("\n");
    for (const needle of [
      '[role="dialog"]:focus',
      ":focus-visible",
      "button:disabled",
      '[aria-busy="true"]',
      '[aria-invalid="true"]',
      "prefers-reduced-motion",
      "pointer: coarse",
    ]) {
      expect(all).toContain(needle);
    }
    // Layered parts stay in Tailwind's components layer.
    for (const part of parts.slice(1)) {
      expect(read(`client/src/styles/${part}`)).toContain(
        "@layer components",
      );
    }
  });

  test("lint 登记 CSS 棘轮且上限只降", () => {
    const lint = read("scripts/lint-sizes.mjs"); // review11 split
    for (const part of parts) {
      expect(lint).toContain(`client/src/styles/${part}`);
    }
    expect(lint).toContain("CSS_CAPS");
  });

  test("v1.6.44 收尾瘦身：死 utility 屏蔽、语义色、死 variant 已删", () => {
    // Tailwind candidate scan turns prose/code words into dead
    // utilities; the blocklist keeps them out of the bundle.
    expect(read("client/src/styles/index.css")).toContain(
      "@source not inline(",
    );
    // Six semantic colours are named utilities, not arbitrary
    // var() classes repeated hundreds of times in markup.
    const tokens = read("client/src/styles/tokens.css");
    for (const name of ["dim", "surface", "surface-2", "accent", "danger", "border"]) {
      expect(tokens).toContain(`--color-${name}: var(--${name});`);
    }
    // overlayGhost had zero call sites; spec + type stay deleted.
    expect(read("client/src/styles/components-controls.css")).not.toContain(
      "overlayGhost",
    );
    expect(read("client/src/components/ui/Button.tsx")).not.toContain(
      "overlayGhost",
    );
  });
});

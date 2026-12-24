// Whole-board pull + select-all behaviour (v1.7.8).
import { describe, expect, test } from "bun:test";
import {
  el, flush, mount, setProbeFetch,
} from "./probe-harness";
import { richNodes } from "./probe-fixtures";

import { useWholeBoard } from "../client/src/hooks/useWholeBoard";
import { useSelectAllWhole } from
  "../client/src/hooks/useSelectAllWhole";
import { QueryClient } from "@tanstack/react-query";

describe("整板拉取与全选", () => {
  test("scope/无项目/已齐/分页合并/失败不完整", async () => {
    const nodes = richNodes();
    const notices: string[] = [];
    let pull: ReturnType<typeof useWholeBoard> | null = null;
    let board: { id: number; nodeCount: number } | null = null;
    function Probe() {
      pull = useWholeBoard({
        activeBoard: board, nodes, edges: [],
        serverNodes: nodes,
        showNotice: (m: string) => notices.push(m),
      } as never);
      return el("div", {});
    }
    let down = false;
    setProbeFetch(async () => {
      if (down) throw new Error("down");
      return { data: {
        nodes, edges: [], rev: 1, totalNodes: nodes.length,
        totalEdges: 0, totalInRect: nodes.length,
        edgesTruncated: false, truncated: false,
      } };
    });
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      await flush(); probe.render();
      const run = () => pull as unknown as
        ReturnType<typeof useWholeBoard>;
      expect((await run()({ nodes, edges: [], label: "x" })).complete)
        .toBe(true);
      expect((await run()()).complete).toBe(false);
      board = { id: 1, nodeCount: nodes.length };
      probe.render(); await flush(); probe.render();
      expect((await run()()).complete).toBe(true);
      board = { id: 1, nodeCount: nodes.length + 5 };
      probe.render(); await flush(); probe.render();
      const merged = await run()();
      expect(merged.complete).toBe(true);
      expect(merged.nodes.length).toBeGreaterThan(0);
      down = true;
      expect((await run()()).complete).toBe(false);
      expect(notices.length).toBeGreaterThan(0);
    } finally {
      dispose();
      setProbeFetch(null);
    }
  });
  test("全选 resident/too-big/分页", async () => {
    const nodes = richNodes();
    const notices: string[] = [];
    const selections: number[][] = [];
    let selectAll: (() => void) | null = null;
    let boardData: unknown = undefined;
    function Probe() {
      selectAll = useSelectAllWhole({
        activeBoardId: 1,
        boardData: boardData as never,
        nodes,
        queryClient: new QueryClient(),
        setSelection: (ids) => selections.push(ids),
        showNotice: (m: string) => notices.push(m),
      });
      return el("div", {});
    }
    setProbeFetch(async () => ({ data: {
      nodes, edges: [], rev: 1, totalNodes: nodes.length,
      totalEdges: 0, totalInRect: nodes.length,
      edgesTruncated: false, truncated: false,
    } }));
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      await flush(); probe.render();
      (selectAll as (() => void) | null)?.();
      expect(selections[0]?.length).toBe(nodes.length);
      boardData = { truncated: true, totalNodes: 999999 };
      probe.render(); await flush(); probe.render();
      (selectAll as (() => void) | null)?.();
      expect(notices.join()).toContain("超过整板拉取上限");
      boardData = { truncated: true, totalNodes: nodes.length + 2 };
      probe.render(); await flush(); probe.render();
      (selectAll as (() => void) | null)?.();
      await flush(8); probe.render();
      expect(notices.join()).toContain("已全选");
    } finally {
      dispose();
      setProbeFetch(null);
    }
  });
});

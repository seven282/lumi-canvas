// Code-review round 2: local board-cache patching (item 48)
// and subject aux parse helpers (item 60 split). Pure-function
// coverage so the low-coverage ratchet counts real behaviour,
// not new untested modules.
import { describe, expect, test } from "bun:test";
import {
  patchBoardData,
  patchOneNode,
  patchOrRefetch,
  removeBoardEdges,
  removeBoardNodes,
  upsertBoardEdges,
  upsertBoardNodes,
} from "../client/src/lib/board-patch";
import type { BoardData, CanvasEdge, CanvasNode } from "../client/src/lib/types";
import {
  parseAuxImages,
  parseRefIdList,
  SUBJECT_AUX_MAX,
} from "../server/src/actions/subject-aux";

const node = (id: number, title = `n${id}`): CanvasNode =>
  ({ id, title }) as CanvasNode;
const edge = (id: number, fromId: number, toId: number): CanvasEdge =>
  ({ id, fromId, toId }) as CanvasEdge;
const board = (): BoardData =>
  ({
    rev: 7,
    nodes: [node(1), node(2), node(3)],
    edges: [edge(10, 1, 2), edge(11, 2, 3)],
  }) as BoardData;

describe("board-patch 本地 patch（条目 48）", () => {
  test("patchBoardData 只换被 patch 的卡，未动卡保持引用", () => {
    const old = board();
    const next = patchBoardData(old, new Map([[2, { title: "改" }]]));
    expect(next).not.toBeNull();
    expect(next!.nodes[1]!.title).toBe("改");
    expect(next!.nodes[0]).toBe(old.nodes[0]);
    expect(next!.rev).toBe(7);
    expect(patchBoardData(undefined, new Map([[1, {}]]))).toBeNull();
    expect(patchBoardData(old, new Map())).toBeNull();
  });

  test("upsertBoardNodes 替换已有、追加新卡，空输入回 null", () => {
    const old = board();
    const next = upsertBoardNodes(old, [node(2, "新标题"), node(4)]);
    expect(next!.nodes.map((n) => n.id)).toEqual([1, 2, 3, 4]);
    expect(next!.nodes[1]!.title).toBe("新标题");
    expect(next!.nodes[0]).toBe(old.nodes[0]);
    expect(upsertBoardNodes(undefined, [node(1)])).toBeNull();
    expect(upsertBoardNodes(old, [])).toBeNull();
  });

  test("removeBoardNodes 连带删入射边", () => {
    const next = removeBoardNodes(board(), [2]);
    expect(next!.nodes.map((n) => n.id)).toEqual([1, 3]);
    expect(next!.edges).toEqual([]);
    expect(removeBoardNodes(undefined, [1])).toBeNull();
    expect(removeBoardNodes(board(), [])).toBeNull();
  });

  test("upsert/removeBoardEdges 按 id 合并与删除", () => {
    const old = board();
    const up = upsertBoardEdges(old, [edge(11, 3, 1), edge(12, 1, 3)]);
    expect(up!.edges.map((e) => e.id)).toEqual([10, 11, 12]);
    expect(up!.edges[1]!.fromId).toBe(3);
    expect(upsertBoardEdges(undefined, [edge(1, 1, 2)])).toBeNull();
    expect(upsertBoardEdges(old, [])).toBeNull();
    const rm = removeBoardEdges(old, [10]);
    expect(rm!.edges.map((e) => e.id)).toEqual([11]);
    expect(removeBoardEdges(undefined, [10])).toBeNull();
    expect(removeBoardEdges(old, [])).toBeNull();
  });
});

describe("subject-aux 解析（条目 60）", () => {
  test("parseAuxImages 过滤坏项、截断到上限、坏 JSON 回空", () => {
    const raw = JSON.stringify([
      { title: "a", imageBlobKey: "k1", thumbBlobKey: "t1" },
      { title: "b", imageBlobKey: "" },
      { title: "c" },
      null,
      { title: "d", imageBlobKey: "k2", thumbBlobKey: 5 },
      { title: "e", imageBlobKey: "k3" },
      { title: "f", imageBlobKey: "k4" },
    ]);
    const out = parseAuxImages(raw);
    expect(out.length).toBe(SUBJECT_AUX_MAX);
    expect(out[0]).toEqual({ title: "a", imageBlobKey: "k1", thumbBlobKey: "t1" });
    expect(out[1]!.thumbBlobKey).toBeNull();
    expect(parseAuxImages(undefined)).toEqual([]);
    expect(parseAuxImages("not json")).toEqual([]);
    expect(parseAuxImages('{"x":1}')).toEqual([]);
  });

  test("parseRefIdList 去重、滤非正、截断到上限", () => {
    expect(parseRefIdList("3,1,3,0,-2,abc,2,9")).toEqual([3, 1, 2]);
    expect(parseRefIdList(undefined)).toEqual([]);
    expect(parseRefIdList("")).toEqual([]);
  });
});

describe("patchOrRefetch (v1.6.55)", () => {
  test("patches locally when cached, refetch fallback only without cache", () => {
    const reasons: string[] = [];
    const invalidate = (r: string) => reasons.push(r);
    let cached: BoardData | undefined = board();
    const patchBoard = (fn: (old: BoardData | undefined) => BoardData | null, rev = 0) => {
      const next = fn(cached);
      if (!cached || !next) return false;
      cached = { ...next, rev: next.rev + rev };
      return true;
    };
    patchOrRefetch(patchBoard, invalidate, { nodes: [node(4)] });
    expect(cached!.nodes.map((n) => n.id)).toEqual([1, 2, 3, 4]);
    expect(cached!.rev).toBe(8);
    expect(reasons).toEqual([]);
    cached = undefined;
    patchOrRefetch(patchBoard, invalidate, { removeNodeIds: [1] }, 2);
    expect(reasons).toEqual(["no-cache-fallback"]);
  });
});

describe("patchOneNode (v1.7.10 dedup)", () => {
  test("patches exactly the target card and bumps rev once", () => {
    const reasons: string[] = [];
    let cached: BoardData | undefined = board();
    const patchBoard = (fn: (old: BoardData | undefined) => BoardData | null, rev = 0) => {
      const next = fn(cached);
      if (!cached || !next) return false;
      cached = { ...next, rev: next.rev + rev };
      return true;
    };
    patchOneNode(patchBoard, (r) => reasons.push(r), 2, { title: "改" });
    expect(cached!.nodes.map((n) => n.title)).toEqual(["n1", "改", "n3"]);
    expect(cached!.rev).toBe(8);
    expect(reasons).toEqual([]);
    cached = undefined;
    patchOneNode(patchBoard, (r) => reasons.push(r), 2, { title: "改" });
    expect(reasons).toEqual(["no-cache-fallback"]);
  });
});

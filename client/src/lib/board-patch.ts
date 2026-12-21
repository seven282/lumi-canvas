// Local board-cache patching (perf item 13): apply single/batch
// node edits to the cached board instead of refetching up to 5000
// cards. Untouched nodes keep object identity so NodeCard memo,
// history snapshots and the offline cache share references.
import type { Board, BoardData, CanvasEdge, CanvasNode } from "./types";

/** Returns the patched board, or null when there is nothing to
 *  patch (caller falls back to a full invalidate/refetch). */
export function patchBoardData(
  old: BoardData | undefined,
  patches: Map<number, Partial<CanvasNode>>,
): BoardData | null {
  if (!old || patches.size === 0) return null;
  return {
    ...old,
    nodes: old.nodes.map((n) => {
      const patch = patches.get(n.id);
      return patch ? { ...n, ...patch } : n;
    }),
  };
}

/** Insert-or-replace nodes by id (create/duplicate/clone results),
 *  so a mutation that already returned the node does not need a
 *  full-board refetch (code-review item 9). Null = no cache. */
export function upsertBoardNodes(
  old: BoardData | undefined,
  nodes: CanvasNode[],
): BoardData | null {
  if (!old || nodes.length === 0) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<number>();
  const merged = old.nodes.map((n) => {
    const next = byId.get(n.id);
    if (next) seen.add(n.id);
    return next ?? n;
  });
  for (const n of nodes) if (!seen.has(n.id)) merged.push(n);
  return { ...old, nodes: merged };
}

/** Remove nodes (and their incident edges) by id. */
export function removeBoardNodes(
  old: BoardData | undefined,
  ids: number[],
): BoardData | null {
  if (!old || ids.length === 0) return null;
  const drop = new Set(ids);
  return {
    ...old,
    nodes: old.nodes.filter((n) => !drop.has(n.id)),
    edges: old.edges.filter((e) => !drop.has(e.fromId) && !drop.has(e.toId)),
  };
}

export function upsertBoardEdges(
  old: BoardData | undefined,
  edges: CanvasEdge[],
): BoardData | null {
  if (!old || edges.length === 0) return null;
  const byId = new Map(edges.map((e) => [e.id, e]));
  const seen = new Set<number>();
  const merged = old.edges.map((e) => {
    const next = byId.get(e.id);
    if (next) seen.add(e.id);
    return next ?? e;
  });
  for (const e of edges) if (!seen.has(e.id)) merged.push(e);
  return { ...old, edges: merged };
}

export function removeBoardEdges(
  old: BoardData | undefined,
  ids: number[],
): BoardData | null {
  if (!old || ids.length === 0) return null;
  const drop = new Set(ids);
  return { ...old, edges: old.edges.filter((e) => !drop.has(e.id)) };
}

/** Local workspace-cache patch (review 151): after a board-cache
 *  patch the workspace list only needs this board's nodeCount/rev
 *  refreshed — refetching getWorkspace (groupBy over every card)
 *  on every edit was the waste. Untouched boards keep identity;
 *  null = no workspace cache / board not listed (caller may
 *  invalidate instead). */
export function patchWorkspaceBoard(
  old: { boards: Board[]; total: number } | undefined,
  boardId: number,
  nodeCount: number,
  rev: number,
): { boards: Board[]; total: number } | null {
  if (!old || !old.boards.some((b) => b.id === boardId)) return null;
  return {
    ...old,
    boards: old.boards.map((b) =>
      b.id === boardId ? { ...b, nodeCount, rev } : b,
    ),
  };
}

/** One structural board change described by what the server
 *  already returned (review 151): upsert these nodes/edges,
 *  remove those ids. Null = no cache to patch. */
export function applyNodeEdgePatch(
  old: BoardData | undefined,
  change: {
    nodes?: CanvasNode[];
    edges?: CanvasEdge[];
    removeNodeIds?: number[];
    removeEdgeIds?: number[];
    nodePatches?: Map<number, Partial<CanvasNode>>;
  },
): BoardData | null {
  if (!old) return null;
  let next: BoardData = old;
  if (change.removeNodeIds?.length) {
    next = removeBoardNodes(next, change.removeNodeIds) ?? next;
  }
  if (change.removeEdgeIds?.length) {
    next = removeBoardEdges(next, change.removeEdgeIds) ?? next;
  }
  if (change.nodes?.length) {
    next = upsertBoardNodes(next, change.nodes) ?? next;
  }
  if (change.edges?.length) {
    next = upsertBoardEdges(next, change.edges) ?? next;
  }
  if (change.nodePatches?.size) {
    next = patchBoardData(next, change.nodePatches) ?? next;
  }
  return next;
}

export type BoardPatchFn = (
  old: BoardData | undefined,
) => BoardData | null;

/** The one local-patch channel every mutation flow uses instead
 *  of invalidateBoard (review 151). revDelta mirrors how many
 *  server mutations in the flow bumped boards.rev (each content
 *  write bumps exactly once), so the cached rev stays exact for
 *  the undo/restore CAS. Returns false when there is no cached
 *  board — the caller then falls back to a full refetch. */
export type PatchBoard = (fn: BoardPatchFn, revDelta?: number) => boolean;

/** Structural subset of the query client the patcher needs, so
 *  behaviour tests can drive it with a fake and prove no
 *  getBoard/getWorkspace refetch is triggered. */
export interface BoardCacheClient {
  setQueryData<T>(
    queryKey: unknown[],
    updater: (old: T | undefined) => T | undefined,
  ): unknown;
  invalidateQueries(options: { queryKey: unknown[] }): Promise<unknown>;
}

/** Patch the cached board + workspace counts in place. Totals
 *  move by the node/edge delta (exact even on a truncated
 *  board); the workspace list is patched, never refetched,
 *  unless it has no cache entry for this board at all. */
export function applyBoardCachePatch(
  client: BoardCacheClient,
  boardId: number | null,
  fn: BoardPatchFn,
  revDelta = 0,
): boolean {
  if (boardId == null) return false;
  let patched: BoardData | null = null;
  client.setQueryData<BoardData>(["board", boardId], (old) => {
    const next = fn(old);
    if (!old || !next) return old;
    patched = {
      ...next,
      rev: next.rev + revDelta,
      totalNodes: Math.max(
        next.nodes.length,
        old.totalNodes + (next.nodes.length - old.nodes.length),
      ),
      totalEdges: Math.max(
        next.edges.length,
        old.totalEdges + (next.edges.length - old.edges.length),
      ),
    };
    return patched;
  });
  if (!patched) return false;
  const done: BoardData = patched;
  let workspacePatched = false;
  client.setQueryData<{ boards: Board[]; total: number }>(
    ["workspace"],
    (old) => {
      const next = patchWorkspaceBoard(
        old,
        boardId,
        done.totalNodes,
        done.rev,
      );
      if (next) workspacePatched = true;
      return next ?? old;
    },
  );
  if (!workspacePatched) {
    void client.invalidateQueries({ queryKey: ["workspace"] });
  }
  return true;
}

/** Patch-or-refetch (v1.6.55): the structural-change idiom
 *  every mutation flow repeated — patch the cached board, and
 *  only when there is no cache fall back to a whole-board
 *  refetch. One home for the fallback reason string. */
export function patchOrRefetch(
  patchBoard: PatchBoard,
  invalidate: (reason: string) => void,
  change: Parameters<typeof applyNodeEdgePatch>[1],
  revDelta = 1,
): void {
  if (!patchBoard((old) => applyNodeEdgePatch(old, change), revDelta)) {
    invalidate("no-cache-fallback");
  }
}

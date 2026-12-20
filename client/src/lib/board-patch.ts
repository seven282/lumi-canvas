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

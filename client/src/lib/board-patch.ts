// (memo/history/offline cache share references).
import type { InvalidateBoard } from "./app-shared";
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
    nodes: old.nodes.map((n) => { const patch = patches.get(n.id); return patch ? { ...n, ...patch } : n; }),
  };
}

/** Uploaded-image fields as a node patch (one spelling). */
export function uploadedImagePatch(u: {
  imageUrl: string; thumbUrl: string | null; imageBlobKey: string;
  thumbBlobKey: string | null; updatedAt: string;
}): Partial<CanvasNode> {
  const { imageUrl, thumbUrl, imageBlobKey, thumbBlobKey, updatedAt } = u;
  return { imageUrl, thumbUrl, imageBlobKey, thumbBlobKey, updatedAt };
}

/** Insert-or-replace nodes by id; null = no cache. */
export function upsertBoardNodes(
  old: BoardData | undefined,
  nodes: CanvasNode[],
): BoardData | null {
  if (!old || nodes.length === 0) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<number>();
  const merged = old.nodes.map((n) => { const next = byId.get(n.id); if (next) seen.add(n.id); return next ?? n; });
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
  const merged = old.edges.map((e) => { const next = byId.get(e.id); if (next) seen.add(e.id); return next ?? e; });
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

/** Patch workspace list nodeCount/rev in place; untouched boards keep identity. Null = no cache entry. */
export function patchWorkspaceBoard(
  old: { boards: Board[]; total: number } | undefined,
  boardId: number,
  nodeCount: number,
  rev: number,
): { boards: Board[]; total: number } | null {
  if (!old || !old.boards.some((b) => b.id === boardId)) return null;
  return { ...old, boards: old.boards.map((b) => b.id === boardId ? { ...b, nodeCount, rev } : b,), };
}

/** One structural change from server results: upsert + remove ids. Null = no cache. */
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

type BoardPatchFn = (
  old: BoardData | undefined,
) => BoardData | null;

/** The one local-patch channel instead of invalidateBoard. revDelta mirrors server rev bumps (one per write) so the
 *  cached rev stays exact for undo CAS. False = no cache, caller refetches. */
export type PatchBoard = (fn: BoardPatchFn, revDelta?: number) => boolean;

/** Query-client subset, so tests can drive it with a fake. */
export interface BoardCacheClient {
  setQueryData<T>(
    queryKey: unknown[],
    updater: (old: T | undefined) => T | undefined,
  ): unknown;
  invalidateQueries(options: { queryKey: unknown[] }): Promise<unknown>;
}

/** Patch board + workspace counts; totals move by delta (exact even truncated). */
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
      totalNodes: Math.max(next.nodes.length, old.totalNodes + (next.nodes.length - old.nodes.length),),
      totalEdges: Math.max(next.edges.length, old.totalEdges + (next.edges.length - old.edges.length),),
    };
    return patched;
  });
  if (!patched) return false;
  const done: BoardData = patched;
  let workspacePatched = false;
  client.setQueryData<{ boards: Board[]; total: number }>(
    ["workspace"],
    (old) => {
      const next = patchWorkspaceBoard(old, boardId, done.totalNodes, done.rev,);
      if (next) workspacePatched = true;
      return next ?? old;
    },
  );
  if (!workspacePatched) {
    void client.invalidateQueries({ queryKey: ["workspace"] });
  }
  return true;
}

/** Patch-or-refetch idiom; one home for the fallback reason. */
export function patchOrRefetch(
  patchBoard: PatchBoard,
  invalidate: InvalidateBoard,
  change: Parameters<typeof applyNodeEdgePatch>[1],
  revDelta = 1,
): void {
  if (!patchBoard((old) => applyNodeEdgePatch(old, change), revDelta)) {
    invalidate("no-cache-fallback");
  }
}

/** Patch one card's cached row (the nodePatches-singleton idiom). */
export function patchOneNode(patchBoard: PatchBoard, invalidate: InvalidateBoard, id: number, patch: Partial<CanvasNode>): void {
  patchOrRefetch(patchBoard, invalidate, { nodePatches: new Map([[id, patch]]) });
}

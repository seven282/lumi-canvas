// Viewport incremental sync + big-board first slice (472/473).
import type { ApiResponse, api } from "../api";
import { applyNodeEdgePatch } from "./board-patch";
import type { BoardData, CanvasNode, Viewport } from "./types";

export type ViewportSlice = ApiResponse<typeof api, "getBoardViewport">;
export interface WorldRect { minX: number; minY: number; maxX: number; maxY: number }

/** World rect on screen, expanded by `margin` of its own size
 *  per side so small pans stay inside the last fetched rect. */
export function visibleWorldRect(
  viewport: Viewport,
  size: { w: number; h: number },
  margin = 0.6,
): WorldRect {
  const k = viewport.k > 0 ? viewport.k : 1;
  const w = size.w / k;
  const h = size.h / k;
  const minX = -viewport.x / k;
  const minY = -viewport.y / k;
  return {
    minX: minX - w * margin,
    minY: minY - h * margin,
    maxX: minX + w * (1 + margin),
    maxY: minY + h * (1 + margin),
  };
}

export function rectContains(outer: WorldRect, inner: WorldRect): boolean {
  return outer.minX <= inner.minX + 1 && outer.minY <= inner.minY + 1 &&
    outer.maxX >= inner.maxX - 1 && outer.maxY >= inner.maxY - 1;
}

export function nodeIntersectsRect(
  node: { x: number; y: number; w: number; h: number },
  rect: WorldRect,
): boolean {
  return node.x < rect.maxX && node.x + node.w > rect.minX &&
    node.y < rect.maxY && node.y + node.h > rect.minY;
}

/** Fetch gate (pure, behaviour-tested): never mid-pan / mid-mutation / with overrides or queued edits in flight (a
 *  merge must not overwrite unseen local work), offline, pre-load, or inside the last fetched rect. */
export function shouldFetchViewport(args: {
  boardId: number | null;
  lastBoardId: number | null;
  lastRect: WorldRect | null;
  visibleRect: WorldRect;
  panning: boolean;
  mutating: number;
  online: boolean;
  boardLoaded: boolean;
  queuedEdits: number;
  hasOverrides: boolean;
}): boolean {
  if (args.boardId == null || !args.boardLoaded || !args.online ||
      args.panning || args.mutating > 0 || args.queuedEdits > 0 ||
      args.hasOverrides) return false;
  return args.lastBoardId !== args.boardId || args.lastRect == null ||
    !rectContains(args.lastRect, args.visibleRect);
}

/** Page through one rect until every card in it has been read (complete=true) or the page cap hits (complete=false:
 *  the caller may upsert but must not treat absence as deletion). */
export async function fetchViewportSlice(
  fetchPage: (offset: number, excludeEdgeIds: number[]) => Promise<ViewportSlice>,
  pageSize = 500,
  maxPages = 4,
): Promise<{ slice: ViewportSlice; complete: boolean }> {
  const nodeIds = new Set<number>();
  const edgeIds = new Set<number>();
  const nodes: ViewportSlice["nodes"] = [];
  const edges: ViewportSlice["edges"] = [];
  let slice: ViewportSlice | null = null;
  let edgesTruncated = false;
  for (let page = 0; page < maxPages; page++) {
    // Review14 #467: tell the server which edges earlier
    // pages already delivered so it does not re-send them.
    const next = await fetchPage(page * pageSize, [...edgeIds]);
    if (next.edgesTruncated) edgesTruncated = true;
    // Totals/rev from the freshest page win.
    slice = { ...next, nodes, edges };
    for (const n of next.nodes) {
      if (!nodeIds.has(n.id)) { nodeIds.add(n.id); slice.nodes.push(n); }
    }
    for (const e of next.edges) {
      if (!edgeIds.has(e.id)) { edgeIds.add(e.id); slice.edges.push(e); }
    }
    if (next.nodes.length === 0 || nodeIds.size >= next.totalInRect) {
      // Edge truncation (review14 #467) also blocks the
      // deletion reconcile: absent edges may just be unreturned.
      if (slice) slice = { ...slice, edgesTruncated };
      return { slice: slice as ViewportSlice,
        complete: nodeIds.size >= next.totalInRect && !edgesTruncated };
    }
  }
  if (slice) slice = { ...slice, edgesTruncated };
  return { slice: slice as ViewportSlice, complete: false };
}

const NODE_KEYS = [
  "updatedAt", "x", "y", "w", "h", "z", "title", "color", "kind",
  "imageBlobKey", "thumbBlobKey",
] as const;
function sameNode(a: CanvasNode, b: CanvasNode): boolean {
  return NODE_KEYS.every((k) => a[k] === b[k]) &&
    JSON.stringify(a.data) === JSON.stringify(b.data);
}

/** Reconcile one fetched rect into the cached board: slice cards upsert (unchanged keep identity); complete=true
 *  also drops rect cards/edges absent from the slice (deleted or moved out elsewhere) and dangling edges; slice
 *  edges land only when both endpoints exist. Totals come from the slice, rev never does. No change => the old
 *  object. */
export function mergeViewportSlice(
  old: BoardData,
  slice: ViewportSlice,
  rect: WorldRect,
  complete: boolean,
): BoardData {
  const sliceIds = new Set(slice.nodes.map((n) => n.id));
  const oldById = new Map(old.nodes.map((n) => [n.id, n]));
  const removeNodeIds = complete
    ? old.nodes .filter((n) => !sliceIds.has(n.id) && nodeIntersectsRect(n, rect)) .map((n) => n.id)
    : [];
  const removed = new Set(removeNodeIds);
  const finalIds = new Set([...oldById.keys()].filter((id) => !removed.has(id)),);
  for (const n of slice.nodes) finalIds.add(n.id);
  const nodes = slice.nodes.filter((n) => { const cur = oldById.get(n.id); return !cur || !sameNode(cur, n); });
  const sliceEdgeIds = new Set(slice.edges.map((e) => e.id));
  const oldEdgeById = new Map(old.edges.map((e) => [e.id, e]));
  // Review14 #467: when the server truncated the incident
  // edge set, absence proves nothing — only dangling edges
  // (endpoint card gone) may be reconciled away.
  const removeEdgeIds = complete
    ? old.edges
        .filter((e) =>
          !sliceEdgeIds.has(e.id) &&
          ((!slice.edgesTruncated && sliceIds.has(e.fromId) && sliceIds.has(e.toId)) ||
            !finalIds.has(e.fromId) || !finalIds.has(e.toId)))
        .map((e) => e.id)
    : [];
  const edges = slice.edges.filter((e) => {
    if (!finalIds.has(e.fromId) || !finalIds.has(e.toId)) return false;
    const cur = oldEdgeById.get(e.id);
    return !cur || cur.fromId !== e.fromId || cur.toId !== e.toId ||
      cur.label !== e.label;
  });
  const totalNodes = Math.max(slice.totalNodes, finalIds.size);
  const merged = applyNodeEdgePatch(old, { removeNodeIds, removeEdgeIds, nodes, edges, }) ?? old;
  const totalEdges = Math.max(slice.totalEdges, merged.edges.length);
  if (merged === old && totalNodes === old.totalNodes &&
      totalEdges === old.totalEdges) return old;
  return {
    ...merged, totalNodes, totalEdges,
    truncated: totalNodes > merged.nodes.length ||
      totalEdges > merged.edges.length,
  };
}

/** 472: slice-first threshold. */
export const BIG_BOARD_NODES = 400; // #440 slice-first from 400 cards
export const isBigBoard = (nodeCount: number | null | undefined): boolean =>
  (nodeCount ?? 0) > BIG_BOARD_NODES;
/** Slice as board data, truncated until fill lands. */
export function sliceToBoardData(slice: ViewportSlice): BoardData {
  return { nodes: slice.nodes, edges: slice.edges, rev: slice.rev,
    totalNodes: slice.totalNodes, totalEdges: slice.totalEdges,
    truncated: slice.totalNodes > slice.nodes.length ||
      slice.totalEdges > slice.edges.length } as BoardData;
}
export interface ViewportSeed { boardId: number | null; rect: WorldRect | null; seededRev: number | null }
const INF_RECT: WorldRect = { minX: -1e9, minY: -1e9, maxX: 1e9, maxY: 1e9 };
/** 473: seed lastRect from whole-board load; rev move shrinks seed to the
 *  expanded rect so next pan-out reconciles; truncated never seeds. */
export function nextViewportSeed(last: ViewportSeed, args: {
  boardId: number; boardRev: number; wholeBoard: boolean; expandedRect: WorldRect;
}): ViewportSeed {
  if (!args.wholeBoard) return last;
  if (last.boardId !== args.boardId)
    return { boardId: args.boardId, rect: INF_RECT, seededRev: args.boardRev };
  if (last.seededRev != null && last.seededRev !== args.boardRev)
    return { boardId: args.boardId, rect: args.expandedRect, seededRev: args.boardRev };
  return last;
}

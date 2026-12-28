// Viewport incremental sync + big-board first slice (472/473).
import type { ApiResponse, api } from "../api";
import { applyNodeEdgePatch } from "./board-patch";
import type { BoardData, CanvasNode, Viewport } from "./types";

export type ViewportSlice = ApiResponse<typeof api, "getBoardViewport">;
export interface WorldRect { minX: number; minY: number; maxX: number; maxY: number }

/** Screen world rect expanded by margin per side. */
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

/** Fetch gate: never mid-pan/mutation/overrides/queue/offline or inside last rect. */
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

/** Page one rect; complete=false means upsert only, absence is not deletion. */
export async function fetchViewportSlice(
  fetchPage: (offset: number, excludeEdgeIds: number[]) => Promise<ViewportSlice>,
  maxPages = 4,
  signal?: AbortSignal,
): Promise<{ slice: ViewportSlice; complete: boolean }> {
  const nodeIds = new Set<number>();
  const edgeIds = new Set<number>();
  const nodes: ViewportSlice["nodes"] = [];
  const edges: ViewportSlice["edges"] = [];
  let slice: ViewportSlice | null = null;
  let edgesTruncated = false;
  let rev: number | null = null;
  let received = 0;
  for (let page = 0; page < maxPages; page++) {
    if (signal?.aborted) throw new Error("viewport-fetch-aborted");
    const next = await fetchPage(received, [...edgeIds]);
    received += next.nodes.length;
    if (signal?.aborted) throw new Error("viewport-fetch-aborted");
    // Rev moved mid-paging: upsert only.
    if (rev == null) rev = next.rev;
    else if (next.rev !== rev) edgesTruncated = true;
    if (next.edgesTruncated) edgesTruncated = true;

    slice = { ...next, nodes, edges };
    for (const n of next.nodes) {
      if (!nodeIds.has(n.id)) { nodeIds.add(n.id); slice.nodes.push(n); }
    }
    for (const e of next.edges) {
      if (!edgeIds.has(e.id)) { edgeIds.add(e.id); slice.edges.push(e); }
    }
    if (next.nodes.length === 0 || nodeIds.size >= next.totalInRect) {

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

/** Merge rect slice; complete also reconciles absent rect cards/edges. Rev never from slice. */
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
  // Truncated edge set: only dangling edges reconcile away.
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

const BIG_BOARD_NODES = 400;
export const isBigBoard = (nodeCount: number | null | undefined): boolean =>
  (nodeCount ?? 0) > BIG_BOARD_NODES;

export function sliceToBoardData(slice: ViewportSlice): BoardData {
  return { nodes: slice.nodes, edges: slice.edges, rev: slice.rev,
    totalNodes: slice.totalNodes, totalEdges: slice.totalEdges,
    truncated: slice.totalNodes > slice.nodes.length ||
      slice.totalEdges > slice.edges.length } as BoardData;
}
/** Cheap resident-size estimate. */
export function estimateNodesBytes(nodes: readonly CanvasNode[]): number {
  let bytes = 0;
  for (const n of nodes) {
    bytes += 400;
    for (const v of Object.values(n.data)) {
      if (typeof v === "string") bytes += v.length;
      else if (v != null && typeof v === "object") bytes += JSON.stringify(v).length;
    }
  }
  return bytes;
}

interface PagedBoardResult {
  data: BoardData;
  /** Every card+edge read at one rev. */
  complete: boolean;
  /** Stopped by node/byte cap: data is a partial (truncated) board. */
  capped: boolean;
}

/** #517 page a whole board through getBoardViewport instead of one
 *  getBoard payload: offset advances by rows actually received (the
 *  server byte-cap may cut a page), edges dedupe via excludeEdgeIds,
 *  rev must stay constant across pages, and the caller can abort
 *  between pages (board switch) or cap nodes/bytes. `initial` seeds
 *  the accumulator with an already-fetched first page (same order). */
/** Whole-board rect for getBoardViewport full pulls. */
export const WHOLE_RECT = { minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000 };

export async function fetchBoardPaged(
  fetchPage: (offset: number, excludeEdgeIds: number[]) => Promise<ViewportSlice>,
  opts: {
    maxNodes?: number;
    maxBytes?: number;
    signal?: AbortSignal;
    initial?: ViewportSlice;
  } = {},
): Promise<PagedBoardResult> {
  const nodeIds = new Set<number>();
  const edgeIds = new Set<number>();
  const nodes: ViewportSlice["nodes"] = [];
  const edges: ViewportSlice["edges"] = [];
  let rev: number | null = null;
  let totalNodes = 0;
  let totalEdges = 0;
  let totalInRect = 0;
  let edgesTruncated = false;
  let bytes = 0;
  let received = 0;
  const absorb = (slice: ViewportSlice): boolean => {
    if (rev == null) rev = slice.rev;
    else if (slice.rev !== rev) return false;
    totalNodes = slice.totalNodes;
    totalEdges = slice.totalEdges;
    totalInRect = slice.totalInRect;
    if (slice.edgesTruncated) edgesTruncated = true;
    received += slice.nodes.length;
    for (const n of slice.nodes) {
      if (!nodeIds.has(n.id)) { nodeIds.add(n.id); nodes.push(n); bytes += estimateNodesBytes([n]); }
    }
    for (const e of slice.edges) {
      if (!edgeIds.has(e.id)) { edgeIds.add(e.id); edges.push(e); }
    }
    return true;
  };
  const finish = (capped: boolean): PagedBoardResult => {
    const complete = !capped && !edgesTruncated &&
      totalInRect >= totalNodes && nodes.length >= totalNodes &&
      edges.length >= totalEdges;
    return {
      capped,
      complete,
      data: {
        nodes, edges, rev: rev ?? 0, totalNodes, totalEdges,
        truncated: !complete,
      } as BoardData,
    };
  };
  if (opts.initial && !absorb(opts.initial)) return finish(false);
  if (opts.maxNodes != null && totalNodes > opts.maxNodes) return finish(true);
  while (received < totalInRect || rev == null) {
    if (opts.signal?.aborted) throw new Error("board-fill-aborted");
    const page = await fetchPage(received, [...edgeIds]);
    recordViewportPerf({ wholePages: 1 });
    if (opts.signal?.aborted) throw new Error("board-fill-aborted");
    if (!absorb(page)) return finish(false); // rev moved mid-fill
    if (opts.maxNodes != null && totalNodes > opts.maxNodes) return finish(true);
    if (opts.maxBytes != null && bytes > opts.maxBytes) return finish(true);
    if (page.nodes.length === 0) break;
  }
  return finish(false);
}

/** Resident cap in viewport mode. */
const VIEWPORT_RESIDENT_CAP = 900;

/** Drop resident cards far outside `rect` (expanded 1.5x) when
 *  over cap; keepIds (selected/editing/dragging/connecting)
 *  never evict. Totals preserved, truncated set, dangling
 *  edges dropped. No change => the old object. */
export function evictFarNodes(
  data: BoardData, rect: WorldRect, keepIds: ReadonlySet<number>,
  cap = VIEWPORT_RESIDENT_CAP,
): BoardData {
  if (data.nodes.length <= cap) return data;
  const w = rect.maxX - rect.minX; const h = rect.maxY - rect.minY;
  const far: WorldRect = { minX: rect.minX - w * 0.5, minY: rect.minY - h * 0.5,
    maxX: rect.maxX + w * 0.5, maxY: rect.maxY + h * 0.5 };
  let nodes = data.nodes.filter((n) => keepIds.has(n.id) || nodeIntersectsRect(n, far));
  if (nodes.length > cap) {
    const cx = (rect.minX + rect.maxX) / 2, cy = (rect.minY + rect.maxY) / 2;
    const rank = (n: CanvasNode) => keepIds.has(n.id) ? -1
      : (n.x + n.w / 2 - cx) ** 2 + (n.y + n.h / 2 - cy) ** 2;
    const keep = new Set([...nodes].sort((a, b) => rank(a) - rank(b)).slice(0, cap).map((n) => n.id));
    nodes = nodes.filter((n) => keep.has(n.id));
  }
  if (nodes.length === data.nodes.length) return data;
  const ids = new Set(nodes.map((n) => n.id));
  const edges = data.edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId));
  recordViewportPerf({ evicted: data.nodes.length - nodes.length });
  return { ...data, nodes, edges, truncated: true };
}

/** Whole-pull plan: page in, or say too-big past cap. */
const WHOLE_PULL_MAX_NODES = 10000;
export const wholePullPlan = (totalNodes: number): "resident" | "page" | "too-big" =>
  totalNodes <= BIG_BOARD_NODES ? "resident"
    : totalNodes <= WHOLE_PULL_MAX_NODES ? "page" : "too-big";

/** Viewport metrics for 运行状态 + tests. */
interface ViewportPerf {
  firstScreenCards: number; panCards: number; evicted: number;
  wholePages: number; cancels: number;
}
const perf: ViewportPerf = { firstScreenCards: 0, panCards: 0, evicted: 0, wholePages: 0, cancels: 0 };
export function recordViewportPerf(patch: Partial<ViewportPerf>): void {
  for (const k of Object.keys(patch) as (keyof ViewportPerf)[])
    perf[k] = k === "firstScreenCards" ? (patch[k] ?? 0) : perf[k] + (patch[k] ?? 0);
}
export const getViewportPerf = (): ViewportPerf => ({ ...perf });

export interface ViewportSeed { boardId: number | null; rect: WorldRect | null; seededRev: number | null }
const INF_RECT: WorldRect = { minX: -1e9, minY: -1e9, maxX: 1e9, maxY: 1e9 };
/** Seed lastRect from whole-board load; truncated never seeds. */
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

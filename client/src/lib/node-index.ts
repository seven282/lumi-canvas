// Incremental node index (#364): unchanged sets keep the
// previous Map identity; otherwise copy + patch changed ids.
import { type CanvasNode } from "./types";

export function reconcileNodeIndex(
  prev: Map<number, CanvasNode>,
  nodes: CanvasNode[],
): Map<number, CanvasNode> {
  if (prev.size === nodes.length) {
    let same = true;
    for (const n of nodes) {
      if (prev.get(n.id) !== n) { same = false; break; }
    }
    if (same) return prev;
  }
  const next = new Map(prev);
  const seen = new Set<number>();
  for (const n of nodes) {
    seen.add(n.id);
    if (next.get(n.id) !== n) next.set(n.id, n);
  }
  if (next.size !== seen.size) {
    for (const id of next.keys()) {
      if (!seen.has(id)) next.delete(id);
    }
  }
  return next;
}

export type NodeOverrides = Record<
  number,
  { x: number; y: number; w: number; h: number }
>;

export interface NodesCache {
  server: CanvasNode[];
  overrides: NodeOverrides;
  pending: ReadonlySet<number>;
  nodes: CanvasNode[];
  indexById: Map<number, number>;
  baseById: Map<number, CanvasNode>;
}

/** Incremental visible-nodes list (#364): a drag frame only
 *  changes override values, so patch the previous array copy at
 *  the changed indices instead of filter+map over every card.
 *  Structural changes (new server list / pending deletes) rebuild
 *  once and re-index. Unchanged inputs keep array identity. */
export function reconcileNodes(
  cache: NodesCache | null,
  server: CanvasNode[],
  overrides: NodeOverrides,
  pending: ReadonlySet<number>,
): NodesCache {
  if (cache && cache.server === server && cache.pending === pending) {
    if (cache.overrides === overrides) return cache;
    const changed: number[] = [];
    const ids = new Set([
      ...Object.keys(cache.overrides),
      ...Object.keys(overrides),
    ]);
    for (const key of ids) {
      const id = Number(key);
      const a = cache.overrides[id];
      const b = overrides[id];
      if (
        a !== b &&
        !(a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h)
      ) {
        changed.push(id);
      }
    }
    if (changed.length === 0) return { ...cache, overrides };
    const nodes = cache.nodes.slice();
    for (const id of changed) {
      const idx = cache.indexById.get(id);
      if (idx === undefined) continue;
      const base = cache.baseById.get(id);
      if (!base) continue;
      const o = overrides[id];
      nodes[idx] = o ? { ...base, ...o } : base;
    }
    return { ...cache, overrides, nodes };
  }
  const nodes: CanvasNode[] = [];
  const indexById = new Map<number, number>();
  const baseById = new Map<number, CanvasNode>();
  for (const n of server) {
    if (pending.has(n.id)) continue;
    const o = overrides[n.id];
    indexById.set(n.id, nodes.length);
    baseById.set(n.id, n);
    nodes.push(o ? { ...n, ...o } : n);
  }
  return { server, overrides, pending, nodes, indexById, baseById };
}

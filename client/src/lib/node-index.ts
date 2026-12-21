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

// Local board-cache patching (perf item 13): apply single/batch
// node edits to the cached board instead of refetching up to 5000
// cards. Untouched nodes keep object identity so NodeCard memo,
// history snapshots and the offline cache share references.
import type { BoardData, CanvasNode } from "./types";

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

// Batch generation queue priority (v1.2.1): pinned cards generate
// first, then favourites, then by kind (characters and subjects
// before shots, so reference art exists when shots run). Stable
// within a tier — the user's selection order is otherwise kept.

export interface PrioritizableNode {
  kind: string;
  data: Record<string, string>;
}

const KIND_RANK: Record<string, number> = {
  character: 0,
  subject: 1,
  shot: 2,
  prompt: 3,
  image: 4,
};

/** Priority tier: 0 pinned, 1 favourite, 2 the rest. */
export function generationTier(node: PrioritizableNode): number {
  if (node.data.pinned === "1") return 0;
  if (node.data.favorite === "1") return 1;
  return 2;
}

/** Queue badge for prioritised cards; null for ordinary ones. */
export function generationPriorityLabel(
  node: PrioritizableNode,
): string | null {
  const tier = generationTier(node);
  if (tier === 0) return "置顶优先";
  if (tier === 1) return "收藏优先";
  return null;
}

/** Order batch targets for the queue. Returns a new array; the
 *  input order breaks ties so nothing reshuffles gratuitously. */
export function prioritizeGenerationTargets<T extends PrioritizableNode>(
  targets: T[],
): T[] {
  return targets
    .map((node, index) => ({ node, index }))
    .sort((a, b) => {
      const tier = generationTier(a.node) - generationTier(b.node);
      if (tier !== 0) return tier;
      const kind =
        (KIND_RANK[a.node.kind] ?? 9) - (KIND_RANK[b.node.kind] ?? 9);
      if (kind !== 0) return kind;
      return a.index - b.index;
    })
    .map(({ node }) => node);
}

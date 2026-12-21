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

/** Honest generation-cost hint: counts generations, never invents a
 *  money price (the platform does not expose one). */
export function generationCostHint(count: number): string {
  if (count <= 1) return "将生成 1 张图（消耗 1 次生成）";
  return `将依次生成 ${count} 张图（消耗 ${count} 次生成），失败会自动重试 1 次`;
}

/** Generation auto-retry: one extra attempt for transient failures
 *  (network / timeout / busy / 5xx). Validation, rate-limit and
 *  content errors would fail identically — surface them instead. */
export function shouldAutoRetryGeneration(message: string, attempt: number): boolean {
  if (attempt >= 1) return false;
  if (/太频繁|上限|不合法|格式|不存在|锁定|冲突|内容|审核|不支持|太大了/.test(message)) return false;
  const m = message.toLowerCase();
  return m === "" || /network|fetch|timeout|timed out|连接|网络|超时|繁忙|稍后|503|502|504|429|econn|socket|aborted|overloaded|try again/.test(m);
}

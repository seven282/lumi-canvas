// Batch generation queue priority: pinned cards generate

interface PrioritizableNode {
  kind: string;
  data: Record<string, string>;
}

const KIND_RANK: Record<string, number> = { character: 0, subject: 1, shot: 2, prompt: 3, image: 4, };

/** Priority tier: 0 pinned, 1 favourite, 2 the rest. */
function generationTier(node: PrioritizableNode): number {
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

/** Honest generation-cost hint: counts generations, never invents a money price (the platform does not expose one).
 */
export function generationCostHint(count: number): string {
  if (count <= 1) return "将生成 1 张图（消耗 1 次生成）";
  return `将依次生成 ${count} 张图（消耗 ${count} 次生成），失败会自动重试 1 次`;
}

/** Generation auto-retry: one extra attempt for transient failures (network / timeout / busy / 5xx). Validation,
 *  rate-limit and content errors would fail identically — surface them instead. */
export function shouldAutoRetryGeneration(message: string, attempt: number): boolean {
  if (attempt >= 1) return false;
  if (/太频繁|上限|不合法|格式|不存在|锁定|冲突|内容|审核|不支持|太大了/.test(message)) return false;
  const m = message.toLowerCase();
  return m === "" || /network|fetch|timeout|timed out|连接|网络|超时|繁忙|稍后|503|502|504|429|econn|socket|aborted|overloaded|try again/.test(m);
}

/** Queue copy, single source (v1.7.19): every batch entry used
 *  to repeat these two notices and the same guard sequence. */
export const QUEUE_BUSY_NOTICE = "生成队列正在跑，等这一批跑完";
export const NO_GENERATABLE_NOTICE = "选中的卡里没有可生成的（人物/镜头/参考图/提示词）";

/** Shared batch-entry guard: filter to generatable kinds (plus an
 *  optional extra predicate), refuse empty / busy with the shared
 *  notices, else return the prioritised queue. Null = refused. */
export function batchQueue<T extends PrioritizableNode>(
  targets: T[],
  kinds: readonly string[],
  busy: boolean,
  showNotice: (text: string) => void,
  emptyNotice: string = NO_GENERATABLE_NOTICE,
  extra?: (node: T) => boolean,
): T[] | null {
  const queue = prioritizeGenerationTargets(
    targets.filter((n) => kinds.includes(n.kind) && (extra?.(n) ?? true)),
  );
  if (queue.length === 0) { showNotice(emptyNotice); return null; }
  if (busy) { showNotice(QUEUE_BUSY_NOTICE); return null; }
  return queue;
}

/** Shared batch-completion notice (cancelled / partial / done). */
export function batchDoneNotice(
  label: string, total: number, done: number, cancelled: boolean,
  unit: string, doneSuffix: string,
): string {
  if (cancelled) return `${label}已取消，完成 ${done}/${total}`;
  if (done < total) return `${label}完成，${total - done} ${unit}失败可在队列里重试`;
  return `${label}完成，${done} ${doneSuffix}`;
}

/** Queue item counts in one pass (v1.7.21): the queue panel
 *  used to filter the items three times per render (finished,
 *  failed list, done count in the finished copy). */
export function queueItemCounts<T extends { status: string }>(
  items: T[],
): { done: number; finished: number; failedItems: T[] } {
  let done = 0;
  const failedItems: T[] = [];
  for (const item of items) {
    if (item.status === "done") done += 1;
    else if (item.status === "failed") failedItems.push(item);
  }
  return { done, finished: done + failedItems.length, failedItems };
}

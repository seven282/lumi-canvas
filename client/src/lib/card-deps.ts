// Card dependencies （卡片依赖， v1.3.2): data.dependsOn = comma ids
// of cards that must finish first. The gantt dialog is the one
// entry; this module owns parsing, cycle checks and blocked state
// so a dependency can never form a loop or point at a deleted card
// without being named.

export interface DepCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

/** Dependency ids stored on a card, deduped, self-reference dropped. */
export function dependsOnOf(card: DepCard): number[] {
  const raw = card.data.dependsOn ?? "";
  const ids = raw
    .split(/[,\s]+/)
    .map((part) => Number(part))
    .filter((id) => Number.isInteger(id) && id > 0 && id !== card.id);
  return [...new Set(ids)];
}

export function serializeDeps(ids: number[]): string {
  return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].join(",");
}

/** True when adding `depId` as a prerequisite of `cardId` would loop
 *  (dep already depends on card, directly or through a chain). */
export function wouldCreateCycle(
  cards: DepCard[],
  cardId: number,
  depId: number,
): boolean {
  if (cardId === depId) return true;
  const byId = new Map(cards.map((c) => [c.id, c]));
  const seen = new Set<number>();
  const stack = [depId];
  while (stack.length > 0) {
    const current = stack.pop() as number;
    if (current === cardId) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    const card = byId.get(current);
    if (card) stack.push(...dependsOnOf(card));
  }
  return false;
}

/** Cards that may be added as a prerequisite: not self, not already
 *  a dependency, not a frame, and adding them creates no cycle. */
export function depCandidates<T extends DepCard>(cards: T[], card: T): T[] {
  const existing = new Set(dependsOnOf(card));
  return cards.filter(
    (c) =>
      c.id !== card.id &&
      c.kind !== "frame" &&
      !existing.has(c.id) &&
      !wouldCreateCycle(cards, card.id, c.id),
  );
}

export interface DepState<T extends DepCard = DepCard> {
  /** Prerequisite cards that exist on this board. */
  deps: T[];
  /** Prerequisite ids whose card is gone (deleted) — named, not hidden. */
  missingIds: number[];
  /** Prerequisites not yet 已完成： this card is blocked by them. */
  blockers: T[];
  blocked: boolean;
}

export function depStateOf<T extends DepCard>(cards: T[], card: DepCard): DepState<T> {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const deps: T[] = [];
  const missingIds: number[] = [];
  for (const id of dependsOnOf(card)) {
    const dep = byId.get(id);
    if (dep) deps.push(dep);
    else missingIds.push(id);
  }
  const blockers = deps.filter((d) => d.data.status !== "done");
  return {
    deps,
    missingIds,
    blockers,
    blocked: blockers.length > 0 && card.data.status !== "done",
  };
}

/** Cards waiting on this one (reverse edges), for the gantt row. */
export function dependentsOf<T extends DepCard>(cards: T[], cardId: number): T[] {
  return cards.filter((c) => dependsOnOf(c).includes(cardId));
}

/** Board-level summary line for the gantt header. */
export function depSummary(cards: DepCard[]): string {
  const withDeps = cards.filter((c) => dependsOnOf(c).length > 0);
  if (withDeps.length === 0) return "还没有卡片依赖，在每行右侧添加前置卡";
  const blocked = withDeps.filter((c) => depStateOf(cards, c).blocked).length;
  const missing = withDeps.reduce(
    (sum, c) => sum + depStateOf(cards, c).missingIds.length,
    0,
  );
  const parts = [`${withDeps.length} 张卡有前置依赖`];
  if (blocked > 0) parts.push(`${blocked} 张被前置卡挡住`);
  if (missing > 0) parts.push(`${missing} 个前置卡已删除`);
  return parts.join(" · ");
}

// Single-pass dependency index for list views (review 155): the
// gantt used to call depStateOf/dependentsOf/depCandidates per
// row, each rescanning every card (and depCandidates re-ran a
// cycle walk per candidate — near O(N^3) on big boards). Build
// byId + reverse edges once; per-row answers are then O(deps),
// and candidates use one reverse-reachability sweep per row
// (memoised): a candidate creates a cycle exactly when it
// already depends on this card, directly or through a chain.
import { dependsOnOf, type DepCard, type DepState } from "./card-deps";

export interface DepIndex<T extends DepCard> {
  stateOf: (card: DepCard) => DepState<T>;
  dependentsOf: (cardId: number) => T[];
  candidatesFor: (card: T) => T[];
}

export function depIndexOf<T extends DepCard>(cards: T[]): DepIndex<T> {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const dependents = new Map<number, T[]>();
  for (const card of cards) {
    for (const depId of dependsOnOf(card)) {
      const list = dependents.get(depId);
      if (list) list.push(card);
      else dependents.set(depId, [card]);
    }
  }
  const reachableCache = new Map<number, Set<number>>();
  // Cards that transitively depend on `cardId` (reverse reachable).
  const dependentsClosure = (cardId: number): Set<number> => {
    const hit = reachableCache.get(cardId);
    if (hit) return hit;
    const seen = new Set<number>();
    const stack = (dependents.get(cardId) ?? []).map((c) => c.id);
    while (stack.length > 0) {
      const current = stack.pop() as number;
      if (seen.has(current)) continue;
      seen.add(current);
      for (const next of dependents.get(current) ?? []) stack.push(next.id);
    }
    reachableCache.set(cardId, seen);
    return seen;
  };
  return {
    stateOf: (card) => {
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
    },
    dependentsOf: (cardId) => dependents.get(cardId) ?? [],
    candidatesFor: (card) => {
      const existing = new Set(dependsOnOf(card));
      const wouldCycle = dependentsClosure(card.id);
      return cards.filter(
        (c) =>
          c.id !== card.id &&
          c.kind !== "frame" &&
          !existing.has(c.id) &&
          !wouldCycle.has(c.id),
      );
    },
  };
}

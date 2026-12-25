// Card dependencies （卡片依赖): data.dependsOn = comma ids

export interface DepCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

/** Dependency ids stored on a card, deduped, self-reference dropped. */
export function dependsOnOf(card: DepCard): number[] {
  const raw = card.data.dependsOn ?? "";
  const ids = raw .split(/[,\s]+/) .map((part) => Number(part))
    .filter((id) => Number.isInteger(id) && id > 0 && id !== card.id);
  return [...new Set(ids)];
}

export function serializeDeps(ids: number[]): string {
  return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].join(",");
}

/** Cards waiting on this one (reverse edges), for the gantt row. */
export function dependentsOf<T extends DepCard>(cards: T[], cardId: number): T[] {
  return cards.filter((c) => dependsOnOf(c).includes(cardId));
}

/** Board-level summary line for the gantt header. */

export interface DepState<T extends DepCard = DepCard> {
  /** Prerequisite cards that exist on this board. */
  deps: T[];
  /** Prerequisite ids whose card is gone (deleted) — named, not hidden. */
  missingIds: number[];
  /** Prerequisites not yet 已完成： this card is blocked by them. */
  blockers: T[];
  blocked: boolean;
}

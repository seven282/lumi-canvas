// Critical path + milestones （关键路径 + 里程碑， v1.3.3): the
// longest dependency chain by scheduled duration is the path that
// decides the finish date — delaying any card on it delays the
// project. Milestones are cards flagged data.milestone="1", shown
// as diamonds in the gantt dialog (the one entry; no new surface).
// Pure logic so the dialog only renders.
import { dependsOnOf, type DepCard } from "./card-deps";
import { normalizeDue } from "./card-due";

export function isMilestone(data: Record<string, string>): boolean {
  return data.milestone === "1";
}

export function milestonePatch(on: boolean): Record<string, string> {
  return { milestone: on ? "1" : "" };
}

const DAY_MS = 86400000;

function dayNumber(key: string): number {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, mo - 1, d) / DAY_MS);
}

/** Scheduled length in days: start→due inclusive; a single date or
 *  no date counts as one day so undated prerequisites still weigh. */
export function durationDays(card: DepCard): number {
  const start = normalizeDue(card.data.start);
  const due = normalizeDue(card.data.due);
  if (!start || !due) return 1;
  return Math.abs(dayNumber(due) - dayNumber(start)) + 1;
}

export interface CriticalPath {
  /** Card ids on the longest chain, prerequisite first. */
  chain: number[];
  ids: Set<number>;
  totalDays: number;
  summary: string;
}

/** Longest dependency chain by duration. Cycle-safe: imported data
 *  with a loop is cut at the repeat instead of recursing forever,
 *  and dependencies on deleted cards are ignored (named elsewhere). */
export function criticalPath<T extends DepCard>(cards: T[]): CriticalPath {
  const usable = cards.filter((c) => c.kind !== "frame");
  const byId = new Map(usable.map((c) => [c.id, c]));
  const memo = new Map<number, { days: number; chain: number[] }>();
  const visiting = new Set<number>();

  const bestEndingAt = (id: number): { days: number; chain: number[] } => {
    const hit = memo.get(id);
    if (hit) return hit;
    const card = byId.get(id);
    if (!card || visiting.has(id)) return { days: 0, chain: [] };
    visiting.add(id);
    let best = { days: 0, chain: [] as number[] };
    for (const depId of dependsOnOf(card)) {
      if (!byId.has(depId)) continue;
      const sub = bestEndingAt(depId);
      if (sub.days > best.days) best = sub;
    }
    visiting.delete(id);
    const result = {
      days: best.days + durationDays(card),
      chain: [...best.chain, id],
    };
    memo.set(id, result);
    return result;
  };

  let winner = { days: 0, chain: [] as number[] };
  for (const card of usable) {
    if (dependsOnOf(card).every((id) => !byId.has(id))) continue;
    const candidate = bestEndingAt(card.id);
    if (candidate.days > winner.days) winner = candidate;
  }
  if (winner.chain.length < 2) {
    return {
      chain: [],
      ids: new Set(),
      totalDays: 0,
      summary: "还没有依赖链，添加前置卡后会标出关键路径",
    };
  }
  return {
    chain: winner.chain,
    ids: new Set(winner.chain),
    totalDays: winner.days,
    summary: `关键路径 ${winner.chain.length} 张卡 · 共 ${winner.days} 天，拖延其中任何一张都会拖延整体`,
  };
}

export interface MilestoneState<T extends DepCard = DepCard> {
  milestones: T[];
  doneCount: number;
  overdueCount: number;
  /** Next unfinished milestone by due date, if any has one. */
  next: T | null;
  summary: string;
}

export function milestoneState<T extends DepCard>(
  cards: T[],
  today: string,
): MilestoneState<T> {
  const milestones = cards
    .filter((c) => c.kind !== "frame" && isMilestone(c.data))
    .sort((a, b) =>
      (normalizeDue(a.data.due) || "9999").localeCompare(
        normalizeDue(b.data.due) || "9999",
      ),
    );
  if (milestones.length === 0) {
    return {
      milestones,
      doneCount: 0,
      overdueCount: 0,
      next: null,
      summary: "还没有里程碑，在每行点「里程碑」标记关键节点",
    };
  }
  const doneCount = milestones.filter((c) => c.data.status === "done").length;
  const overdue = milestones.filter(
    (c) =>
      c.data.status !== "done" &&
      normalizeDue(c.data.due) &&
      normalizeDue(c.data.due) < today,
  );
  const next =
    milestones.find(
      (c) => c.data.status !== "done" && normalizeDue(c.data.due) >= today,
    ) ?? null;
  const parts = [`里程碑 ${doneCount}/${milestones.length} 已达成`];
  if (overdue.length > 0) parts.push(`${overdue.length} 个已逾期`);
  if (next) {
    parts.push(
      `下一个「${next.title || "未命名"}」${normalizeDue(next.data.due)}`,
    );
  }
  return {
    milestones,
    doneCount,
    overdueCount: overdue.length,
    next,
    summary: parts.join(" · "),
  };
}

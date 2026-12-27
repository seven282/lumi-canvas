// Command-palette matching, recent searches/commands and reading-order navigation.
import { RECENT_COMMAND_CAP, RECENT_SEARCH_CAP } from "./constants";

// ---- Command palette filtering ---
export function commandMatches(query: string, label: string, keywords: string): boolean {
  const q = query.trim().toLowerCase().replace(/^>/, "").trim();
  if (!q) return true;
  const hay = `${label} ${keywords}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

/* Recent lists: newest first, deduped, capped. Searches fold case/collapse space and drop ">" queries; commands match exactly. */
function pushRecent(list: string[], raw: string, cap: number, fold: boolean): string[] {
  const label = fold ? raw.trim().replace(/\s+/g, " ") : raw.trim();
  if (!label || (fold && label.startsWith(">"))) return list;
  const key = fold ? label.toLowerCase() : label;
  const rest = list.filter((q) => (fold ? q.toLowerCase() : q) !== key);
  return [label, ...rest].slice(0, cap);
}

export function pushRecentSearch(list: string[], rawQuery: string): string[] {
  return pushRecent(list, rawQuery, RECENT_SEARCH_CAP, true);
}

export function pushRecentCommand(list: string[], rawLabel: string): string[] {
  return pushRecent(list, rawLabel, RECENT_COMMAND_CAP, false);
}

/* Parse a persisted recent list; malformed entries are dropped, never break the palette. */
function parseRecent(raw: string | null, cap: number, fold: boolean): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "string") continue;
    const label = fold ? entry.trim().replace(/\s+/g, " ") : entry.trim();
    if (!label || (fold && label.startsWith(">"))) continue;
    const key = fold ? label.toLowerCase() : label;
    if (out.some((q) => (fold ? q.toLowerCase() : q) === key)) continue;
    out.push(label);
    if (out.length >= cap) break;
  }
  return out;
}

export function parseRecentSearches(raw: string | null): string[] {
  return parseRecent(raw, RECENT_SEARCH_CAP, true);
}

export function parseRecentCommands(raw: string | null): string[] {
  return parseRecent(raw, RECENT_COMMAND_CAP, false);
}

/* Empty-query palette split: existing recents first, then the rest capped; never both. */
export function splitRecentCommands<T extends { label: string }>(
  recentLabels: string[],
  commands: readonly T[],
  restCap: number,
): { recent: T[]; rest: T[] } {
  const byLabel = new Map(commands.map((c) => [c.label, c]));
  const recent: T[] = [];
  for (const label of recentLabels) {
    const cmd = byLabel.get(label);
    if (cmd && !recent.includes(cmd)) recent.push(cmd);
  }
  const recentSet = new Set(recent);
  return { recent, rest: commands.filter((c) => !recentSet.has(c)).slice(0, restCap) };
}

/* Order matched commands for a query: recently used first (recent order), the rest keep their order. */
export function orderCommandsByRecent<T extends { label: string }>(
  commands: readonly T[],
  recentLabels: string[],
): T[] {
  const rank = new Map(recentLabels.map((label, i) => [label, i]));
  return [...commands].sort((a, b) => {
    const ra = rank.get(a.label);
    const rb = rank.get(b.label);
    if (ra == null || rb == null) return ra == null ? (rb == null ? 0 : 1) : -1;
    return ra - rb;
  });
}

/* Reading order (search 上一个/下一个, Tab cycling v1.7.28): vertical-overlap rows top-to-bottom, left-to-right inside. */
interface SearchHitSpot {
  id: number;
  x: number;
  y: number;
  h?: number;
}

/* Order spots in canvas reading order (row grouping by vertical overlap, then x, id tiebreak). */
export function orderSearchHits<T extends SearchHitSpot>(
  hits: readonly T[],
): T[] {
  const rows: { top: number; bottom: number; items: T[] }[] = [];
  for (const n of [...hits].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id)) {
    const bottom = n.y + Math.max(n.h ?? 0, 1);
    const row = rows.find((r) => n.y < r.bottom && bottom > r.top);
    if (row) {
      row.items.push(n);
      row.top = Math.min(row.top, n.y);
      row.bottom = Math.max(row.bottom, bottom);
    } else rows.push({ top: n.y, bottom, items: [n] });
  }
  return rows
    .sort((a, b) => a.top - b.top)
    .flatMap((r) => r.items.sort((a, b) => a.x - b.x || a.id - b.id));
}

/* Step index wrapping both ends; current<0 lands on the nearest end; -1 when empty. */
export function stepSearchHitIndex(
  current: number,
  total: number,
  delta: number,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta < 0 ? total - 1 : 0;
  return (((current + delta) % total) + total) % total;
}

/* Next hit id from ordered ids; null/stale current restarts at the nearest end. */
export function nextSearchHitId(
  hitIds: readonly number[],
  currentId: number | null,
  delta: number,
): number | null {
  if (hitIds.length === 0) return null;
  const current = currentId == null ? -1 : hitIds.indexOf(currentId);
  const idx = stepSearchHitIndex(current, hitIds.length, delta);
  return idx >= 0 ? (hitIds[idx] ?? null) : null;
}

/* Tab/Shift+Tab cycle in reading order with index/total for the announcement; locked cards stay in. */
export function cycleReadingSelection<T extends SearchHitSpot>(
  items: readonly T[],
  currentId: number | null,
  delta: number,
): { item: T; index: number; total: number } | null {
  const ordered = orderSearchHits(items);
  const current =
    currentId == null ? -1 : ordered.findIndex((n) => n.id === currentId);
  const idx = stepSearchHitIndex(current, ordered.length, delta);
  const item = idx >= 0 ? ordered[idx] : undefined;
  return item ? { item, index: idx, total: ordered.length } : null;
}

/* "3/12" hit counter: 0 before the first jump, "0/0" with no hits. */
export function searchHitCountLabel(currentIndex: number, total: number): string {
  if (total <= 0) return "0/0";
  const shown =
    currentIndex >= 0 && currentIndex < total ? currentIndex + 1 : 0;
  return `${shown}/${total}`;
}

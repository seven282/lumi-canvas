// Command-palette matching, recent searches and search-hit navigation .
import { RECENT_COMMAND_CAP, RECENT_SEARCH_CAP } from "./constants";

// ---- Command palette filtering ---
export function commandMatches(query: string, label: string, keywords: string): boolean {
  const q = query.trim().toLowerCase().replace(/^>/, "").trim();
  if (!q) return true;
  const hay = `${label} ${keywords}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

/** Recent searches for the global search palette: newest first, de-duplicated case-insensitively, capped. Command
 *  queries (leading ">") and blanks are never recorded. */

export function pushRecentSearch(list: string[], rawQuery: string): string[] {
  const query = rawQuery.trim().replace(/\s+/g, " ");
  if (!query || query.startsWith(">")) return list;
  const rest = list.filter((q) => q.toLowerCase() !== query.toLowerCase());
  return [query, ...rest].slice(0, RECENT_SEARCH_CAP);
}

/** Parse the persisted recent-search list; anything malformed (non-JSON, non-array, non-string / blank / command
 *  entries, duplicates) is dropped instead of breaking the palette. */
export function parseRecentSearches(raw: string | null): string[] {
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
    const query = entry.trim().replace(/\s+/g, " ");
    if (!query || query.startsWith(">")) continue;
    if (out.some((q) => q.toLowerCase() === query.toLowerCase())) continue;
    out.push(query);
    if (out.length >= RECENT_SEARCH_CAP) break;
  }
  return out;
}

/** Recent commands for the palette (v1.6.87): newest first, de-duplicated by label, capped. Labels are the
 *  identity — a command that no longer exists is filtered out at render time, never an error. */
export function pushRecentCommand(list: string[], rawLabel: string): string[] {
  const label = rawLabel.trim();
  if (!label) return list;
  return [label, ...list.filter((l) => l !== label)].slice(0, RECENT_COMMAND_CAP);
}

/** Parse the persisted recent-command list; malformed entries (non-JSON, non-array, non-string / blank /
 *  duplicate) are dropped instead of breaking the palette. */
export function parseRecentCommands(raw: string | null): string[] {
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
    const label = entry.trim();
    if (!label || out.includes(label)) continue;
    out.push(label);
    if (out.length >= RECENT_COMMAND_CAP) break;
  }
  return out;
}

/** Split commands for the empty-query palette: still-existing recent commands first (recent order), then
 *  the remaining commands in their fixed order capped — a command never appears in both groups. */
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

/** Order matched commands for a query: recently used first (recent order), the rest keep their order. */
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

/* Search-result navigation for the asset list's card search （搜索卡片）: hits are walked in canvas reading order
   (top-to-bottom, then left-to-right) so 上一个 / 下一个 moves predictably across the board instead of jumping around by
   relevance score. Pure logic — the UI only renders and focuses. */
export interface SearchHitSpot {
  id: number;
  x: number;
  y: number;
}

/** Order search hits for navigation: reading order on the canvas
 *  (y, then x), id as the stable tiebreak. Input is not mutated. */
export function orderSearchHits<T extends SearchHitSpot>(
  hits: readonly T[],
): T[] {
  return [...hits].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
}

/** Index after stepping through hits, wrapping at both ends. `current < 0` means "not jumped yet": 下一个 lands on the
 *  first hit, 上一个 on the last. Returns -1 when there are no hits, so callers can show the empty state instead of
 *  jumping nowhere. */
export function stepSearchHitIndex(
  current: number,
  total: number,
  delta: number,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta < 0 ? total - 1 : 0;
  return (((current + delta) % total) + total) % total;
}

/** Id of the hit to jump to next, given ordered hit ids and the current hit id (null before the first jump, or an
 *  id that has left the hit list after the query / filters changed — both restart from the nearest end). Null when
 *  there are no hits. */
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

/** "3/12" hit counter: 0 before the first jump, "0/0" with no hits. */
export function searchHitCountLabel(currentIndex: number, total: number): string {
  if (total <= 0) return "0/0";
  const shown =
    currentIndex >= 0 && currentIndex < total ? currentIndex + 1 : 0;
  return `${shown}/${total}`;
}

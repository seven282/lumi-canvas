// Search index (v1.2.0 split from lib/core.ts): normalised
// per-card text built once per board change, ranked query over it.
// Pure logic, unit-tested via core re-export.

/* Search index: normalised per-card text built once per board change
   (useMemo), so each keystroke is a scan over pre-lowercased strings
   instead of re-joining every field of every card. Ranking keeps the
   old order: title prefix > title > tags > kind > fields. */
export interface SearchIndexEntry {
  id: number;
  title: string;
  tags: string;
  kindLabel: string;
  fields: string;
  snippetSource: string;
}
export function buildSearchIndex(
  items: {
    id: number;
    title: string;
    tags: string;
    kindLabel: string;
    fieldValues: string[];
  }[],
): SearchIndexEntry[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title.toLowerCase(),
    tags: item.tags.toLowerCase(),
    kindLabel: item.kindLabel.toLowerCase(),
    fields: item.fieldValues.join("\n").toLowerCase(),
    snippetSource: item.fieldValues.find((v) => v.trim()) ?? "",
  }));
}
/** Space-separated search terms, lowercased and capped so a pasted
 *  paragraph can't turn one keystroke into hundreds of scans. */
export function splitSearchTerms(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}
/** Search syntax on top of space-separated AND terms:
 *  `#定稿` matches only the tags field, `-森林` excludes any card
 *  containing the term, and `"小鹿 lumi"` is one exact phrase (spaces
 *  inside the quotes do not split; `-"小鹿 lumi"` excludes the whole
 *  phrase, Chinese curly quotes “…” work too). Lone `#` / `-` tokens
 *  and empty quotes are ignored; an unclosed quote degrades to plain
 *  terms with the quote dropped, so search never breaks mid-typing.
 *  This is the one parser shared by global search (Ctrl+K) and the
 *  asset-list search. */
export interface ParsedSearchQuery {
  include: string[];
  tags: string[];
  exclude: string[];
}
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const parsed: ParsedSearchQuery = { include: [], tags: [], exclude: [] };
  const s = rawQuery.toLowerCase();
  const push = (prefix: string, term: string) => {
    const clean = term.replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (prefix === "#") parsed.tags.push(clean);
    else if (prefix === "-") parsed.exclude.push(clean);
    else parsed.include.push(clean);
  };
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i] ?? "")) i++;
    if (i >= s.length) break;
    let prefix = "";
    if ((s[i] === "#" || s[i] === "-") && i + 1 < s.length && !/\s/.test(s[i + 1] ?? "")) {
      prefix = s[i] ?? "";
      i++;
    }
    const open = s[i] ?? "";
    if (open === '"' || open === "“") {
      const close = open === '"' ? '"' : "”";
      const end = s.indexOf(close, i + 1);
      if (end >= 0) {
        push(prefix, s.slice(i + 1, end));
        i = end + 1;
        continue;
      }
      // Unclosed quote: drop it and read the rest as plain terms
      // (the prefix, if any, applies to the first of them).
      const rest = s.slice(i + 1).replace(/["“”]/g, " ");
      const terms = rest.split(/\s+/).filter(Boolean);
      terms.forEach((term, idx) => push(idx === 0 ? prefix : "", term));
      break;
    }
    let j = i;
    while (j < s.length && !/\s/.test(s[j] ?? "")) j++;
    // Stray quote characters inside a plain token are dropped; a lone
    // `#` / `-` (no term attached) is ignored, as before.
    const token = s.slice(i, j).replace(/["“”]/g, "");
    if (token !== "#" && token !== "-") push(prefix, token);
    i = j;
  }
  // Cap total terms so a pasted paragraph can't turn one keystroke
  // into hundreds of scans (same cap as splitSearchTerms).
  let budget = 8;
  for (const bucket of [parsed.include, parsed.tags, parsed.exclude]) {
    bucket.splice(Math.max(0, budget));
    budget -= bucket.length;
  }
  return parsed;
}

/** Multi-keyword AND match: every include term must appear in the
 *  haystack, no excluded term may, and `#tag` terms must appear in
 *  `tagsText` (the item's tags field) when the caller provides it —
 *  pass "" for items with no tags (projects) so `#tag` never matches
 *  them. Without `tagsText`, `#tag` falls back to the haystack.
 *  An empty query matches everything (callers gate on that). */
export function matchesAllTerms(
  haystack: string,
  rawQuery: string,
  tagsText?: string,
): boolean {
  const { include, tags, exclude } = parseSearchQuery(rawQuery);
  if (include.length + tags.length + exclude.length === 0) return true;
  const text = haystack.toLowerCase();
  const tagText = (tagsText ?? haystack).toLowerCase();
  return (
    include.every((term) => text.includes(term)) &&
    tags.every((term) => tagText.includes(term)) &&
    exclude.every((term) => !text.includes(term))
  );
}
export function searchIndexQuery(
  index: SearchIndexEntry[],
  rawQuery: string,
  limit = 12,
): { id: number; score: number; snippet: string }[] {
  const { include: terms, tags, exclude } = parseSearchQuery(rawQuery);
  if (terms.length + tags.length + exclude.length === 0) return [];
  const hits: { id: number; score: number; snippet: string }[] = [];
  for (const entry of index) {
    // `#tag` terms must hit the tags field itself, not just any text;
    // `-term` drops the card if the term appears anywhere on it.
    if (!tags.every((term) => entry.tags.includes(term))) continue;
    if (
      exclude.some(
        (term) =>
          entry.title.includes(term) ||
          entry.tags.includes(term) ||
          entry.kindLabel.includes(term) ||
          entry.fields.includes(term),
      )
    )
      continue;
    // Every term must hit somewhere; score sums each term's best tier
    // (title prefix 0 < title 1 < tags 2 < kind 3 < fields 4), so a
    // card matching all terms in its title still ranks first.
    let score = tags.length * 2;
    let matched = true;
    let fieldHit = false;
    for (const term of terms) {
      if (entry.title.includes(term))
        score += entry.title.startsWith(term) ? 0 : 1;
      else if (entry.tags.includes(term)) score += 2;
      else if (entry.kindLabel.includes(term)) score += 3;
      else if (entry.fields.includes(term)) {
        score += 4;
        fieldHit = true;
      } else {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    const snippet = fieldHit
      ? entry.snippetSource.replace(/\s+/g, " ").slice(0, 60)
      : "";
    hits.push({ id: entry.id, score, snippet });
  }
  return hits.sort((a, b) => a.score - b.score).slice(0, limit);
}

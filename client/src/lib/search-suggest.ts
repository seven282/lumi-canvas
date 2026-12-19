// Smart search suggestions （智能搜索建议， v1.3.1): what to type
// next, derived from the board itself — frequent tags, kinds with
// cards, and near-miss corrections when a query finds nothing.
// Suggestions are plain queries in the existing syntax (#标签 /
// 类型:镜头 / 颜色:橙), so picking one just fills the search box.

export interface SearchSuggestion {
  query: string;
  label: string;
  hint: string;
}

export interface SuggestCard {
  title: string;
  kind: string;
  kindLabel: string;
  tags: string[];
}

function topCounts(values: string[], limit: number): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = v.trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  // Count desc; ties keep first-seen order (stable sort).
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

/** Empty-query suggestions: the board's own vocabulary, most used
 *  first. Recent searches are shown separately by the palette. */
export function emptyQuerySuggestions(
  cards: SuggestCard[],
): SearchSuggestion[] {
  const tags = topCounts(cards.flatMap((c) => c.tags), 4).map(
    ([tag, n]): SearchSuggestion => ({
      query: `#${tag}`,
      label: `#${tag}`,
      hint: `${n} 张卡带这个标签`,
    }),
  );
  const kinds = topCounts(cards.map((c) => c.kindLabel), 3).map(
    ([label, n]): SearchSuggestion => ({
      query: `类型:${label}`,
      label: `只看${label}`,
      hint: `${n} 张`,
    }),
  );
  return [...tags, ...kinds].slice(0, 6);
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = rows[0] ?? 0;
    rows[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = rows[i] ?? 0;
      rows[i] = Math.min(
        cur + 1,
        (rows[i - 1] ?? 0) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = cur;
    }
  }
  return rows[a.length] ?? 0;
}

/** While typing / after a miss: complete a partial tag or kind, and
 *  offer the closest known word when the query looks like a typo. */
export function querySuggestions(
  cards: SuggestCard[],
  rawQuery: string,
): SearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q || q.startsWith(">")) return [];
  const out: SearchSuggestion[] = [];
  const seen = new Set<string>([q]);
  const push = (s: SearchSuggestion) => {
    if (!seen.has(s.query.toLowerCase()) && out.length < 5) {
      seen.add(s.query.toLowerCase());
      out.push(s);
    }
  };
  const allTags = topCounts(cards.flatMap((c) => c.tags), 40);
  for (const [tag, n] of allTags) {
    if (tag.toLowerCase().includes(q.replace(/^#/, ""))) {
      push({ query: `#${tag}`, label: `#${tag}`, hint: `标签 · ${n} 张` });
    }
  }
  for (const [label, n] of topCounts(cards.map((c) => c.kindLabel), 20)) {
    if (label.includes(q) || q.includes(label)) {
      push({ query: `类型:${label}`, label: `只看${label}`, hint: `${n} 张` });
    }
  }
  // Typo correction against tags + title words, only for short
  // single-token queries where a near miss is plausible.
  if (!/\s/.test(q) && q.length >= 2 && out.length === 0) {
    const vocab = [
      ...allTags.map(([tag]) => tag),
      ...cards.flatMap((c) => c.title.split(/[\s·\-_/]+/)).filter(Boolean),
    ];
    let best = "";
    let bestDist = 3;
    for (const word of vocab) {
      const d = editDistance(q, word.toLowerCase());
      if (d > 0 && d < bestDist) {
        bestDist = d;
        best = word;
      }
    }
    if (best) {
      push({ query: best, label: `你是不是想搜「${best}」`, hint: "相近词" });
    }
  }
  return out;
}

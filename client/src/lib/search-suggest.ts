// Smart search suggestions （智能搜索建议): what to type

interface SearchSuggestion {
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

// v1.7.23 one-pass tag+kind counts; desc, ties first-seen.
function countCards(cards: SuggestCard[]) {
  const tags = new Map<string, number>(), kinds = new Map<string, number>();
  const bump = (m: Map<string, number>, v: string) => {
    const k = v.trim();
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  };
  for (const c of cards) {
    for (const t of c.tags) bump(tags, t);
    bump(kinds, c.kindLabel);
  }
  const sorted = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]);
  return { tags: sorted(tags), kinds: sorted(kinds) };
}

/** Empty-query suggestions: the board's own vocabulary, most used
 *  first. Recent searches are shown separately by the palette. */
export function emptyQuerySuggestions(
  cards: SuggestCard[],
): SearchSuggestion[] {
  const counts = countCards(cards);
  const tags = counts.tags.slice(0, 4).map(
    ([tag, n]): SearchSuggestion => ({
      query: `#${tag}`,
      label: `#${tag}`,
      hint: `${n} 张卡带这个标签`,
    }),
  );
  const kinds = counts.kinds.slice(0, 3).map(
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
      rows[i] = Math.min(cur + 1, (rows[i - 1] ?? 0) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1),);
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
  const counts = countCards(cards);
  const allTags = counts.tags.slice(0, 40);
  for (const [tag, n] of allTags) {
    if (tag.toLowerCase().includes(q.replace(/^#/, ""))) {
      push({ query: `#${tag}`, label: `#${tag}`, hint: `标签 · ${n} 张` });
    }
  }
  for (const [label, n] of counts.kinds.slice(0, 20)) {
    if (label.includes(q) || q.includes(label)) {
      push({ query: `类型:${label}`, label: `只看${label}`, hint: `${n} 张` });
    }
  }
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

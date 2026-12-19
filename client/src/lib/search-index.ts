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
  /** Canonical card kind for type:/类型: filters ("" when unknown). */
  kind: string;
  kindLabel: string;
  /** Colour-mark key for color:/颜色: filters ("" when unknown). */
  color: string;
  fields: string;
  snippetSource: string;
}
export function buildSearchIndex(
  items: {
    id: number;
    title: string;
    tags: string;
    kind?: string;
    kindLabel: string;
    color?: string;
    fieldValues: string[];
  }[],
): SearchIndexEntry[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title.toLowerCase(),
    tags: item.tags.toLowerCase(),
    kind: (item.kind ?? "").toLowerCase(),
    kindLabel: item.kindLabel.toLowerCase(),
    color: (item.color ?? "").toLowerCase(),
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
 *  `type:shot` / `类型:镜头` filters by card kind (Chinese labels
 *  and aliases resolve; unknown types degrade to plain keywords,
 *  empty `type:` is ignored) and combines with the rest, e.g.
 *  `类型:镜头 #夜景 -"特写"`. `color:橙` / `颜色:玫红` filters
 *  by colour mark the same way (v1.2.7). This is the one parser shared by
 *  global search (Ctrl+K), the card list and the asset library. */
export interface ParsedSearchQuery {
  include: string[];
  tags: string[];
  exclude: string[];
  /** Canonical kinds from type:/类型: filters (v1.2.6). Multiple
   *  type tokens union: type:shot type:audio = either kind. */
  kinds: string[];
  /** Colour keys from color:/颜色: filters, unioned like kinds. */
  colors: string[];
}

/** type:/类型: value -> canonical card kind. Keys are the real kind
 *  ids plus their Chinese labels and common aliases （文本=文字卡）;
 *  anything else is not a kind and degrades to a plain keyword. */
export const SEARCH_KIND_ALIASES: Record<string, string> = {
  text: "text", "文字": "text", "文本": "text", character: "character",
  "人物": "character", "角色": "character", image: "image", "参考图": "image",
  "图片": "image", "图像": "image", prompt: "prompt", "提示词": "prompt",
  shot: "shot", "镜头": "shot", "分镜": "shot", note: "note", "便签": "note",
  "笔记": "note", ipadapter: "ipadapter", "ip-adapter": "ipadapter",
  instantid: "instantid", "instant-id": "instantid", comment: "comment",
  "批注": "comment", "评论": "comment", shape: "shape", "图形": "shape",
  "形状": "shape", audio: "audio", "音频": "audio", "声音": "audio",
  subject: "subject", "主体": "subject", ui: "ui", "ui设计": "ui",
  "界面": "ui", lottie: "lottie", "动画": "lottie", frame: "frame",
  "分组框": "frame", "分组": "frame",
};

/** Resolve a type:/类型: value to a canonical kind, or null. */
export function searchKindOf(value: string): string | null {
  return SEARCH_KIND_ALIASES[value.trim().toLowerCase()] ?? null;
}
/** color:/颜色: value -> colour-mark key (ids + Chinese labels). */
export const SEARCH_COLOR_ALIASES: Record<string, string> = {
  orange: "orange", "橙": "orange", "橙色": "orange", rose: "rose",
  "玫红": "rose", "红": "rose", "红色": "rose", "粉": "rose", sand: "sand",
  "沙金": "sand", "金": "sand", "黄": "sand", "黄色": "sand", lime: "lime",
  "青柠": "lime", "绿": "lime", "绿色": "lime", teal: "teal", "青": "teal",
  "青色": "teal", blue: "blue", "蓝": "blue", "蓝色": "blue",
  indigo: "indigo", "靛": "indigo", "靛蓝": "indigo", violet: "violet",
  "紫": "violet", "紫色": "violet",
};

/** Resolve a color:/颜色: value to a canonical colour key, or null. */
export function searchColorOf(value: string): string | null {
  return SEARCH_COLOR_ALIASES[value.trim().toLowerCase()] ?? null;
}
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const parsed: ParsedSearchQuery = { include: [], tags: [], exclude: [], kinds: [], colors: [] };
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
    const typeMatch = !prefix ? /^(?:type|类型)[:：](.*)$/.exec(token) : null;
    const colorMatch = !prefix && !typeMatch ? /^(?:color|颜色)[:：](.*)$/.exec(token) : null;
    if (colorMatch) {
      const value = (colorMatch[1] ?? "").trim();
      const color = value ? searchColorOf(value) : null;
      if (color) {
        if (!parsed.colors.includes(color)) parsed.colors.push(color);
      } else if (value) {
        push("", token);
      }
    } else if (typeMatch) {
      const value = (typeMatch[1] ?? "").trim();
      const kind = value ? searchKindOf(value) : null;
      if (kind) {
        if (!parsed.kinds.includes(kind)) parsed.kinds.push(kind);
      } else if (value) {
        // Unknown type degrades to a plain keyword search for the
        // whole token — never an error, never an empty result set
        // just because the filter was unrecognised. Empty type:
        // is ignored entirely.
        push("", token);
      }
    } else if (token !== "#" && token !== "-") push(prefix, token);
    i = j;
  }
  // Cap total terms so a pasted paragraph can't turn one keystroke
  // into hundreds of scans (same cap as splitSearchTerms).
  let budget = 8;
  for (const bucket of [parsed.include, parsed.tags, parsed.exclude, parsed.kinds, parsed.colors]) {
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
  kind?: string,
  color?: string,
): boolean {
  const { include, tags, exclude, kinds, colors } = parseSearchQuery(rawQuery);
  if (include.length + tags.length + exclude.length + kinds.length + colors.length === 0)
    return true;
  // A type filter only matches items of that kind; items with no
  // kind (projects) never match a type-filtered query.
  if (kinds.length > 0 && (!kind || !kinds.includes(kind.toLowerCase())))
    return false;
  if (colors.length > 0 && (!color || !colors.includes(color.toLowerCase())))
    return false;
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
  const { include: terms, tags, exclude, kinds, colors } = parseSearchQuery(rawQuery);
  if (terms.length + tags.length + exclude.length + kinds.length + colors.length === 0)
    return [];
  const hits: { id: number; score: number; snippet: string }[] = [];
  for (const entry of index) {
    if (kinds.length > 0 && !kinds.includes(entry.kind)) continue;
    if (colors.length > 0 && !colors.includes(entry.color)) continue;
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

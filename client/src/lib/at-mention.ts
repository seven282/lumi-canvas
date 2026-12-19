// @引用 (v1.4.4, researched batch 2): typing @ in the AI chat
// composer opens a picker over this board's cards — subjects and
// characters first (ComfyUI-style @name reference libraries, Jimeng
// @主体）. Picking inserts "@名字 " into the text and attaches the
// card as a reference chip; sending carries its picture(s) along
// through the existing sendToChat path. Pure helpers, unit-tested.

export interface MentionCandidate {
  id: number;
  kind: string;
  title: string;
  /** Subject @名 (data.alias), empty for other kinds. */
  alias: string;
  hasImage: boolean;
}

/** The @query being typed at the caret, or null when not mentioning.
 *  A mention starts at line start or after whitespace and has no
 *  whitespace inside; "@" alone lists everything. */
export function mentionQueryAt(
  text: string,
  caret: number,
): { query: string; start: number } | null {
  const before = text.slice(0, Math.max(0, caret));
  const m = before.match(/(^|\s)@([^\s@]{0,24})$/);
  if (!m) return null;
  const query = m[2] ?? "";
  return { query, start: before.length - query.length - 1 };
}

/** Display/insert name: subjects answer to their @名 first. */
export function mentionNameOf(c: MentionCandidate): string {
  return (c.alias || c.title || "未命名").trim();
}

export const MENTION_KINDS = "subject,character,image,shot,prompt".split(",");

/** Filter + rank candidates for a query: exact alias, then prefix,
 *  then substring; subjects/characters before plain pictures. */
export function filterMentions(
  candidates: MentionCandidate[],
  query: string,
  limit = 8,
): MentionCandidate[] {
  const q = query.trim().toLowerCase();
  const scored: { c: MentionCandidate; score: number }[] = [];
  for (const c of candidates) {
    const alias = c.alias.trim().toLowerCase();
    const title = c.title.trim().toLowerCase();
    let score: number;
    if (!q) score = 3;
    else if (alias && alias === q) score = 0;
    else if ((alias && alias.startsWith(q)) || title.startsWith(q)) score = 1;
    else if ((alias && alias.includes(q)) || title.includes(q)) score = 2;
    else continue;
    scored.push({ c, score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      MENTION_KINDS.indexOf(a.c.kind) - MENTION_KINDS.indexOf(b.c.kind) ||
      mentionNameOf(a.c).localeCompare(mentionNameOf(b.c)),
  );
  return scored.slice(0, limit).map((s) => s.c);
}

/** Replace the in-progress @query with "@名字 " and report the new
 *  caret position (just past the trailing space). */
export function applyMention(
  text: string,
  start: number,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const inserted = `@${name} `;
  return {
    text: text.slice(0, start) + inserted + text.slice(caret),
    caret: start + inserted.length,
  };
}

// Prompt history + negative-word library （提示词历史 / 负向词库，
// v1.2.2). History is per-device (localStorage via prefs.ts):
// every instruction the user actually generates with is remembered
// most-recent-first, de-duplicated, capped — one tap reuses it.
// The negative library is a curated set of avoid-terms grouped by
// scene; toggling a term edits the card's data.negative in place
// (the same field the inspector, prompt pack, ComfyUI workflow
// and video prompts already read).


import { PROMPT_FAVORITES_CAP, PROMPT_HISTORY_CAP } from "./constants";
export { PROMPT_FAVORITES_CAP, PROMPT_HISTORY_CAP };
/** Most-recent-first, de-duplicated (case-insensitive), capped.
 *  Blank instructions are never recorded. */
export function pushPromptHistory(
  list: string[],
  raw: string,
): string[] {
  const entry = raw.trim().replace(/\s+/g, " ").slice(0, 200);
  if (!entry) return list;
  const rest = list.filter(
    (item) => item.toLowerCase() !== entry.toLowerCase(),
  );
  return [entry, ...rest].slice(0, PROMPT_HISTORY_CAP);
}

export function parsePromptHistory(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed
          .filter(
            (item): item is string =>
              typeof item === "string" && item.trim().length > 0,
          )
          .slice(0, PROMPT_HISTORY_CAP)
      : [];
  } catch {
    return [];
  }
}

/** Negative-word groups. Terms match what the video/prompt
 *  exports already suggest avoiding; English terms ride along
 *  because most image models read them best. */
export const NEGATIVE_GROUPS: { label: string; terms: string[] }[] = [
  {
    label: "通用",
    terms: ["水印", "文字", "字幕", "logo", "低清晰度", "模糊"],
  },
  {
    label: "人物",
    terms: ["变形的手", "多余手指", "多余人物", "换装", "换发型", "面部变形"],
  },
  {
    label: "画面",
    terms: ["多余肢体", "比例失调", "背景杂乱", "过曝", "色偏"],
  },
];

/** Split a stored negative string into terms (comma / 、/ space
 *  separated, as users and AI expansion both write it). */
export function negativeTermsOf(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,，、\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Toggle one term in a negative string; result is comma-joined,
 *  de-duplicated, order-stable (existing terms keep their place). */
export function toggleNegativeTerm(
  raw: string | undefined,
  term: string,
): string {
  const terms = negativeTermsOf(raw);
  const next = terms.includes(term)
    ? terms.filter((t) => t !== term)
    : [...terms, term];
  return [...new Set(next)].join(", ");
}

/** Prompt favourites （提示词收藏， v1.2.8): starred instructions
 *  kept apart from history, so a good recipe is never pushed out
 *  by newer generations. Same normalisation as history. */
export function normalizePromptEntry(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 200);
}

export function isPromptFavorite(list: string[], raw: string): boolean {
  const entry = normalizePromptEntry(raw).toLowerCase();
  return entry.length > 0 && list.some((i) => i.toLowerCase() === entry);
}

export function togglePromptFavorite(list: string[], raw: string): string[] {
  const entry = normalizePromptEntry(raw);
  if (!entry) return list;
  if (isPromptFavorite(list, entry)) {
    return list.filter((i) => i.toLowerCase() !== entry.toLowerCase());
  }
  return [entry, ...list].slice(0, PROMPT_FAVORITES_CAP);
}

export function parsePromptFavorites(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed
      .filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
      .map((item) => normalizePromptEntry(item))
      .filter((item) => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, PROMPT_FAVORITES_CAP);
  } catch {
    return [];
  }
}

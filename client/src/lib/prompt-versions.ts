// Prompt version comparison （提示词版本对比， v1.3.1): an older
// instruction from history/favourites against the one being edited.
// Term-level diff (split on punctuation) plus the shared prompt
// score, so "改了什么、变好没有" is answered before generating.
import { scorePrompt } from "./prompt-score";

export function promptTerms(text: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const raw of text.split(/[,，、;；。\n/]+/)) {
    const term = raw.trim().replace(/\s+/g, " ");
    const key = term.toLowerCase();
    if (term && !seen.has(key)) {
      seen.add(key);
      terms.push(term);
    }
  }
  return terms;
}

export interface PromptVersionDiff {
  added: string[];
  removed: string[];
  kept: string[];
  oldScore: number;
  newScore: number;
  scoreDelta: number;
  lengthDelta: number;
  identical: boolean;
  summary: string;
}

export function comparePromptVersions(
  oldText: string,
  newText: string,
): PromptVersionDiff {
  const oldTerms = promptTerms(oldText);
  const newTerms = promptTerms(newText);
  const oldKeys = new Set(oldTerms.map((t) => t.toLowerCase()));
  const newKeys = new Set(newTerms.map((t) => t.toLowerCase()));
  const added = newTerms.filter((t) => !oldKeys.has(t.toLowerCase()));
  const removed = oldTerms.filter((t) => !newKeys.has(t.toLowerCase()));
  const kept = newTerms.filter((t) => oldKeys.has(t.toLowerCase()));
  const oldScore = scorePrompt(oldText).score;
  const newScore = scorePrompt(newText).score;
  const scoreDelta = newScore - oldScore;
  const identical =
    oldText.trim().toLowerCase() === newText.trim().toLowerCase();
  const summary = identical
    ? "两版一模一样，没有改动。"
    : `新增 ${added.length} 处、删掉 ${removed.length} 处、保留 ${kept.length} 处；` +
      `评分 ${oldScore} → ${newScore}` +
      (scoreDelta > 0
        ? `（+${scoreDelta}，更完整了）`
        : scoreDelta < 0
          ? `（${scoreDelta}，可能删多了）`
          : "（没变）");
  return {
    added,
    removed,
    kept,
    oldScore,
    newScore,
    scoreDelta,
    lengthDelta: newText.trim().length - oldText.trim().length,
    identical,
    summary,
  };
}

/** Candidate old versions: favourites first, then history, deduped,
 *  excluding the current text itself. */
export function promptVersionCandidates(
  history: string[],
  favorites: string[],
  current: string,
): string[] {
  const seen = new Set([current.trim().toLowerCase()]);
  const out: string[] = [];
  for (const entry of [...favorites, ...history]) {
    const key = entry.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
  }
  return out.slice(0, 10);
}

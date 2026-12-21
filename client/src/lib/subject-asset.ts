import { api } from "../api";
// 主体资产包 (v1.4.4, researched batch 2): a subject travels as a
// bundle — main picture + up to 3 auxiliary reference pictures +
// voice note + @名 — across projects (Jimeng 主体资产： 主图 + 3
// 辅助图 + 音色）. The bundle is stored server-side in card_templates
// (marker data.subjectAsset="1", aux blob keys in data.auxImages);
// these pure helpers hold the shared rules, unit-tested.
/** Auxiliary reference pictures per subject (besides the main one). */
export const SUBJECT_AUX_MAX = 3;
/** Parse a subject card's refIds ("1,2,3") into clean ids, capped. */
export function parseRefIds(raw: string | undefined | null): number[] {
  const ids = (raw ?? "")
    .split(",")
    .map(Number)
    .filter((v) => Number.isFinite(v) && v > 0);
  return [...new Set(ids)].slice(0, SUBJECT_AUX_MAX);
}

/** Toggle one auxiliary picture; adding past the cap is refused
 *  (returns the list unchanged) so the bundle stays 主图+3辅助. */
export function toggleRefId(ids: number[], id: number): number[] {
  if (ids.includes(id)) return ids.filter((v) => v !== id);
  if (ids.length >= SUBJECT_AUX_MAX) return ids;
  return [...ids, id];
}

/** Normalize a subject @名： no leading @, no whitespace, capped. */
export function normalizeAlias(raw: string | undefined | null): string {
  return (raw ?? "").trim().replace(/^@+/, "").replace(/\s+/g, "").slice(0, 24);
}

/** One-line bundle summary for the subject library rows. */
export function subjectBundleSummary(input: {
  hasMain: boolean;
  auxCount: number;
  voice: string;
  alias: string;
}): string {
  const parts = [
    input.hasMain ? "主图" : "无主图",
    `辅助 ${Math.min(input.auxCount, SUBJECT_AUX_MAX)}/${SUBJECT_AUX_MAX}`,
  ];
  const alias = normalizeAlias(input.alias);
  if (alias) parts.push(`@${alias}`);
  if (input.voice.trim()) parts.push(`音色：${input.voice.trim()}`);
  return parts.join(" · ");
}

/** #393: subjects/characters via server kind+q search. */
export async function fetchSubjects(q: string) {
  const query = q.slice(0, 60);
  const pages = await Promise.all((["subject", "character"] as const).map(
    (kind) => api.listLibrary({ kind, q: query, limit: 500 })));
  const seen = new Set<number>();
  const items = pages.flatMap((p) => p.items).filter((it) =>
    seen.has(it.id) ? false : (seen.add(it.id), true));
  return { items, total: pages.reduce((n, p) => n + p.total, 0) };
}

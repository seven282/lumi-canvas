// Duplicate classification + card version comparison （重复检测
// 升级 / 版本对比， v1.2.4). Detection used to report bare groups;
// now every group carries why it grouped (same file / same picture /
// near-duplicate) with a similarity figure, and the cleanup panel
// can diff any two versions field by field before merging, so
// nothing unique is deleted blind.
import {
  AVERAGE_HASH_BITS,
  DUPLICATE_EXACT_DISTANCE,
  DUPLICATE_NEAR_DISTANCE,
} from "./constants";

export type DuplicateKind = "same-file" | "same-picture" | "near";

export interface DuplicateGroupInfo {
  kind: DuplicateKind;
  /** 0-100, from the closest pair's hash distance (100 = identical). */
  similarity: number;
  label: string;
}

/** Classify one pair by shared blob + perceptual-hash distance.
 *  Null when the pair is not a duplicate at all. */
export function classifyDuplicatePair(
  sameBlob: boolean,
  hashDistance: number | null,
): DuplicateKind | null {
  if (sameBlob) return "same-file";
  if (hashDistance == null) return null;
  if (hashDistance <= DUPLICATE_EXACT_DISTANCE) return "same-picture";
  if (hashDistance <= DUPLICATE_NEAR_DISTANCE) return "near";
  return null;
}

export function similarityOf(hashDistance: number): number {
  const clamped = Math.max(0, Math.min(AVERAGE_HASH_BITS, hashDistance));
  return Math.round((1 - clamped / AVERAGE_HASH_BITS) * 100);
}

const KIND_LABELS: Record<DuplicateKind, string> = {
  "same-file": "同一文件",
  "same-picture": "同一张图",
  near: "近似图 · 合并前请确认",
};

/** Summarise a detected group from its closest pair. A group with a
 *  shared blob anywhere is 同一文件； otherwise the minimum hash
 *  distance decides same-picture vs near. */
export function duplicateGroupInfo(input: {
  hasSharedBlob: boolean;
  minHashDistance: number | null;
}): DuplicateGroupInfo {
  const kind: DuplicateKind = input.hasSharedBlob
    ? "same-file"
    : input.minHashDistance != null &&
        input.minHashDistance <= DUPLICATE_EXACT_DISTANCE
      ? "same-picture"
      : "near";
  return {
    kind,
    similarity:
      kind === "same-file"
        ? 100
        : input.minHashDistance == null
          ? 0
          : similarityOf(input.minHashDistance),
    label: KIND_LABELS[kind],
  };
}

export interface CardVersionDiff {
  field: string;
  /** Value on the keeper / left version ("" = empty). */
  left: string;
  /** Value on the other / right version. */
  right: string;
}

/** Fields that are bookkeeping, not content — never shown as a
 *  version difference. */
const IGNORED_FIELDS = new Set([
  "groupId",
  "locked",
  "favorite",
  "pinned",
  "hidden",
  "collection",
]);

/** Field-by-field diff between two card versions （版本对比）:
 *  title first, then every data field that differs, sorted by key
 *  for a stable reading order. Identical versions diff to []. */
export function diffCardVersions(
  left: { title: string; data: Record<string, string> },
  right: { title: string; data: Record<string, string> },
): CardVersionDiff[] {
  const diffs: CardVersionDiff[] = [];
  if (left.title !== right.title) {
    diffs.push({ field: "名称", left: left.title, right: right.title });
  }
  const keys = [
    ...new Set([...Object.keys(left.data), ...Object.keys(right.data)]),
  ]
    .filter((k) => !IGNORED_FIELDS.has(k))
    .sort();
  for (const key of keys) {
    const l = (left.data[key] ?? "").trim();
    const r = (right.data[key] ?? "").trim();
    if (l !== r) diffs.push({ field: key, left: l, right: r });
  }
  return diffs;
}

/** One-line summary for a diff list, e.g. "3 处不同：名称、prompt、tags". */
export function diffSummary(diffs: CardVersionDiff[]): string {
  if (diffs.length === 0) return "内容完全相同";
  return `${diffs.length} 处不同：${diffs.map((d) => d.field).join("、")}`;
}

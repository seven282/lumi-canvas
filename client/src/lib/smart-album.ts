// Smart albums （智能相册， v1.3.4): image-bearing cards grouped by
// when they were last touched — 今天 / 本周 / 本月 / 更早 — the way a
// photo library shelves pictures. Derived on the fly from
// updatedAt, never stored, so albums can never go stale. Distinct
// from 智能分组 (smart-tag groups over every card kind): albums are
// pictures only, by time, with cover collages.

export interface AlbumNode {
  id: number;
  imageBlobKey?: string | null;
  updatedAt?: string;
}

export interface SmartAlbum {
  key: "today" | "week" | "month" | "earlier";
  label: string;
  nodeIds: number[];
  /** First four ids, newest first — the cover collage. */
  coverIds: number[];
  count: number;
}

const DAY_MS = 86_400_000;
const BUCKETS: { key: SmartAlbum["key"]; label: string; maxAgeDays: number }[] = [
  { key: "today", label: "今天", maxAgeDays: 0 },
  { key: "week", label: "本周", maxAgeDays: 6 },
  { key: "month", label: "本月", maxAgeDays: 29 },
  { key: "earlier", label: "更早", maxAgeDays: Number.POSITIVE_INFINITY },
];

/** Albums for a board's picture cards, newest first inside each.
 *  Cards without an image, or with a missing/broken date, land in
 *  更早 only when they have a picture at all. */
export function smartAlbums(nodes: AlbumNode[], nowMs: number): SmartAlbum[] {
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const dayStart = startOfToday.getTime();
  const byBucket = new Map<SmartAlbum["key"], { id: number; t: number }[]>();
  for (const node of nodes) {
    if (!node.imageBlobKey) continue;
    const t = Date.parse(node.updatedAt ?? "");
    const ageDays = Number.isFinite(t)
      ? Math.floor((dayStart - t) / DAY_MS) + (t >= dayStart ? 0 : 1)
      : Number.POSITIVE_INFINITY;
    const bucket =
      BUCKETS.find((b) => ageDays <= b.maxAgeDays) ?? BUCKETS[BUCKETS.length - 1];
    if (!bucket) continue;
    const list = byBucket.get(bucket.key) ?? [];
    list.push({ id: node.id, t: Number.isFinite(t) ? t : 0 });
    byBucket.set(bucket.key, list);
  }
  return BUCKETS.flatMap((bucket) => {
    const members = (byBucket.get(bucket.key) ?? []).sort(
      (a, b) => b.t - a.t || b.id - a.id,
    );
    if (members.length === 0) return [];
    const nodeIds = members.map((m) => m.id);
    return [
      {
        key: bucket.key,
        label: bucket.label,
        nodeIds,
        coverIds: nodeIds.slice(0, 4),
        count: nodeIds.length,
      },
    ];
  });
}

/** One-line album summary for the panel hint / empty state. */
export function albumSummary(albums: SmartAlbum[]): string {
  const total = albums.reduce((sum, a) => sum + a.count, 0);
  if (total === 0) return "还没有带图片的卡，生成或上传图片后这里按时间成册";
  return `${total} 张图片 · ${albums.length} 个相册`;
}

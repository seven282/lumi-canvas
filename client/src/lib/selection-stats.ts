// Marquee / multi-selection statistics （框选统计): what

interface SelectionStats {
  total: number;
  byKind: { kind: string; count: number }[];
  withImage: number;
  favorites: number;
  width: number;
  height: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function selectionStats(
  nodes: {
    kind: string;
    x: number;
    y: number;
    w: number;
    h: number;
    imageUrl?: string | null;
    data: Record<string, string>;
  }[],
): SelectionStats {
  // v1.7.20: one pass for counts/bounds/flags (was four
  // spread-map bounds scans plus two filter scans).
  const counts = new Map<string, number>();
  let withImage = 0;
  let favorites = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    counts.set(node.kind, (counts.get(node.kind) ?? 0) + 1);
    if (node.imageUrl && node.kind !== "audio" && node.kind !== "lottie")
      withImage += 1;
    if (node.data.favorite === "1") favorites += 1;
    if (node.x < minX) minX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.x + node.w > maxX) maxX = node.x + node.w;
    if (node.y + node.h > maxY) maxY = node.y + node.h;
  }
  const byKind = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
  return {
    total: nodes.length,
    byKind,
    withImage,
    favorites,
    width: nodes.length === 0 ? 0 : Math.round(maxX - minX),
    height: nodes.length === 0 ? 0 : Math.round(maxY - minY),
    // v1.7.21: raw bounds so the multi-select bar reuses this
    // pass instead of four spread-map scans of its own.
    minX: nodes.length === 0 ? 0 : minX,
    minY: nodes.length === 0 ? 0 : minY,
    maxX: nodes.length === 0 ? 0 : maxX,
    maxY: nodes.length === 0 ? 0 : maxY,
  };
}

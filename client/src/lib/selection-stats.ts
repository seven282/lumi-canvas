// Marquee / multi-selection statistics （框选统计， v1.2.2): what
// the batch bar reports about the current selection — count by
// kind, how many carry a picture, favourites, and the bounding
// box size — so a big marquee selection is legible at a glance.
// Pure logic, unit-tested.

export interface SelectionStats {
  total: number;
  byKind: { kind: string; count: number }[];
  withImage: number;
  favorites: number;
  width: number;
  height: number;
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
  const counts = new Map<string, number>();
  for (const node of nodes) {
    counts.set(node.kind, (counts.get(node.kind) ?? 0) + 1);
  }
  const byKind = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
  const width =
    nodes.length === 0
      ? 0
      : Math.round(
          Math.max(...nodes.map((n) => n.x + n.w)) -
            Math.min(...nodes.map((n) => n.x)),
        );
  const height =
    nodes.length === 0
      ? 0
      : Math.round(
          Math.max(...nodes.map((n) => n.y + n.h)) -
            Math.min(...nodes.map((n) => n.y)),
        );
  return {
    total: nodes.length,
    byKind,
    withImage: nodes.filter(
      (n) => n.imageUrl && n.kind !== "audio" && n.kind !== "lottie",
    ).length,
    favorites: nodes.filter((n) => n.data.favorite === "1").length,
    width,
    height,
  };
}

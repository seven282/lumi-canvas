// Canvas presentation mode （画布演示模式， v1.2.9): walk the board
// card by card with the chrome hidden. Order is reading order —
// shots first in their timeline sequence when the board has shots,
// then everything else top-to-bottom, left-to-right. Hidden cards
// and frames never join the walk.

interface PresentableNode {
  id: number;
  kind: string;
  x: number;
  y: number;
  data: Record<string, string>;
}

const ROW_TOLERANCE = 120;

export function presentationOrder<T extends PresentableNode>(
  nodes: T[],
  shotOrder: T[] = [],
): T[] {
  const visible = nodes.filter(
    (n) => n.kind !== "frame" && n.data.hidden !== "1",
  );
  const shotIds = new Set(shotOrder.map((n) => n.id));
  const shots = shotOrder.filter((n) => visible.some((v) => v.id === n.id));
  const rest = visible
    .filter((n) => !shotIds.has(n.id))
    .sort((a, b) => {
      const rowA = Math.round(a.y / ROW_TOLERANCE);
      const rowB = Math.round(b.y / ROW_TOLERANCE);
      return rowA - rowB || a.x - b.x || a.id - b.id;
    });
  return [...shots, ...rest];
}

/** Step with wrap-around; -1 when there is nothing to present. */
export function presentationStep(
  index: number,
  delta: number,
  total: number,
): number {
  if (total <= 0) return -1;
  return (((index + delta) % total) + total) % total;
}

export function presentationLabel(index: number, total: number): string {
  if (total <= 0) return "没有可演示的卡片";
  const current = Math.min(Math.max(index, 0), total - 1);
  return `第 ${current + 1} / ${total} 张`;
}

/** Progress 0..1 for the presentation bar. */
export function presentationProgress(index: number, total: number): number {
  if (total <= 0) return 0;
  return (Math.min(Math.max(index, 0), total - 1) + 1) / total;
}

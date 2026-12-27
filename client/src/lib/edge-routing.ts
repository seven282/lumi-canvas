import { selectionBounds } from "./zoom-selection";

interface EdgeRect { x: number; y: number; w: number; h: number }
interface EdgeCurve {
  x1: number; y1: number; c1x: number; c1y: number;
  c2x: number; c2y: number; x2: number; y2: number;
}
/** d: SVG path; curves: same path for PNG export; mid: label anchor;
 *  x2/y2/dir: arrowhead; avoided: detoured card count (0 = plain). */
interface RoutedEdge {
  d: string; curves: EdgeCurve[]; midX: number; midY: number;
  x2: number; y2: number; dir: number; avoided: number;
}

const CLEARANCE = 28;

/** Sort order corridorObstacles binary-searches (single source). */
export const centreXOrder = (p: EdgeRect, q: EdgeRect) =>
  p.x + p.w / 2 - (q.x + q.w / 2);

/** Obstacle candidates from centre-x-sorted nodes: binary-search
 *  the anchor corridor, O(log N + corridor). routeEdge re-tests. */
export function corridorObstacles<T extends { x: number; w: number }>(
  sorted: readonly T[], loX: number, hiX: number,
): T[] {
  const centre = (n: T) => n.x + n.w / 2;
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (centre(sorted[mid] as T) <= loX + 8) lo = mid + 1; else hi = mid;
  }
  const out: T[] = [];
  for (let i = lo; i < sorted.length; i += 1) {
    const n = sorted[i] as T;
    if (centre(n) >= hiX - 8) break;
    out.push(n);
  }
  return out;
}

/** Anchor corridor + endpoint exclusion, one source for canvas/PNG. */
export function edgeCorridor<T extends { id: number; x: number; w: number }>(
  a: T, b: T, sorted: readonly T[],
): T[] {
  const fwd = b.x + b.w / 2 >= a.x + a.w / 2;
  const x1 = fwd ? a.x + a.w : a.x, x2 = fwd ? b.x : b.x + b.w;
  return corridorObstacles(sorted, Math.min(x1, x2), Math.max(x1, x2))
    .filter((n) => n.id !== a.id && n.id !== b.id);
}

/** Route a→b around `obstacles` (every other visible card). Obstacles outside the endpoint corridor are ignored
 *  cheaply, so this stays fast on big boards. */
export function routeEdge(
  a: EdgeRect,
  b: EdgeRect,
  obstacles: EdgeRect[],
): RoutedEdge {
  const forward = b.x + b.w / 2 >= a.x + a.w / 2;
  const x1 = forward ? a.x + a.w : a.x;
  const y1 = a.y + a.h / 2;
  const x2 = forward ? b.x : b.x + b.w;
  const y2 = b.y + b.h / 2;
  const dir = forward ? 1 : -1;
  const bend = Math.max(50, Math.abs(x2 - x1) / 2);
  const plain: RoutedEdge = {
    d: `M ${x1} ${y1} C ${x1 + bend * dir} ${y1}, ${x2 - bend * dir} ${y2}, ${x2} ${y2}`,
    curves: [{ x1, y1, c1x: x1 + bend * dir, c1y: y1, c2x: x2 - bend * dir, c2y: y2, x2, y2 },],
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2,
    x2,
    y2,
    dir,
    avoided: 0,
  };
  const loX = Math.min(x1, x2);
  const hiX = Math.max(x1, x2);
  if (hiX - loX < 40) return plain;
  const blockers = obstacles.filter((o) => {
    const cx = o.x + o.w / 2;
    if (cx <= loX + 8 || cx >= hiX - 8) return false;
    const t = (cx - x1) / (x2 - x1 || 1);
    const lineY = y1 + (y2 - y1) * t;
    return lineY > o.y - 6 && lineY < o.y + o.h + 6;
  });
  if (blockers.length === 0) return plain;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const blockerBounds = selectionBounds(blockers);
  const aboveY = (blockerBounds ? blockerBounds.minY : midY) - CLEARANCE;
  const belowY = (blockerBounds ? blockerBounds.maxY : midY) + CLEARANCE;
  const detourY =
    Math.abs(aboveY - midY) <= Math.abs(belowY - midY) ? aboveY : belowY;
  const half = Math.max(40, Math.abs(midX - x1) / 2);
  const d =
    `M ${x1} ${y1} C ${x1 + half * dir} ${y1}, ${midX - half * dir} ${detourY}, ${midX} ${detourY}` +
    ` C ${midX + half * dir} ${detourY}, ${x2 - half * dir} ${y2}, ${x2} ${y2}`;
  return {
    d,
    curves: [
      { x1, y1, c1x: x1 + half * dir, c1y: y1, c2x: midX - half * dir, c2y: detourY, x2: midX, y2: detourY },
      { x1: midX, y1: detourY, c1x: midX + half * dir, c1y: detourY, c2x: x2 - half * dir, c2y: y2, x2, y2 },
    ],
    midX,
    midY: detourY,
    x2,
    y2,
    dir,
    avoided: blockers.length,
  };
}

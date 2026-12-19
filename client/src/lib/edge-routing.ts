// Edge routing with obstacle avoidance （连线自动避让， v1.2.2).
// A connection normally draws as one cubic from the source card's
// side to the target's side. When another card sits in the
// corridor between them, the curve would cross it and the label
// would land on top of that card; instead the path detours
// through a waypoint above or below the blocking cards (whichever
// side is closer to the straight line), so the line and its
// midpoint label stay in empty canvas. Pure geometry, unit-tested.

export interface EdgeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeCurve {
  x1: number;
  y1: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  x2: number;
  y2: number;
}

export interface RoutedEdge {
  /** SVG path data. */
  d: string;
  /** Same path as cubic segments, for canvas (PNG export). */
  curves: EdgeCurve[];
  /** Label / insert-button anchor (on the detour when avoiding). */
  midX: number;
  midY: number;
  /** Arrowhead anchor + direction, as before. */
  x2: number;
  y2: number;
  dir: number;
  /** How many cards the detour avoids (0 = plain curve). */
  avoided: number;
}

const CLEARANCE = 28;

/** Route a→b around `obstacles` (every other visible card).
 *  Obstacles outside the endpoint corridor are ignored cheaply,
 *  so this stays fast on big boards. */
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
    curves: [
      { x1, y1, c1x: x1 + bend * dir, c1y: y1, c2x: x2 - bend * dir, c2y: y2, x2, y2 },
    ],
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2,
    x2,
    y2,
    dir,
    avoided: 0,
  };
  // Corridor: the horizontal span between the anchors, padded.
  // A card blocks only if the straight anchor-to-anchor line
  // passes through it (sampled at the card's centre x) — cards
  // merely near the line keep the plain curve.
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
  const aboveY = Math.min(...blockers.map((o) => o.y)) - CLEARANCE;
  const belowY = Math.max(...blockers.map((o) => o.y + o.h)) + CLEARANCE;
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

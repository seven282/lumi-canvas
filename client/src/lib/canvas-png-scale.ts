// Pure PNG-export planning helpers split from canvas-png
// (review #349): scale caps, bounded concurrency, corridor
// obstacle lookup. Unit-tested without a DOM.


/** Export canvas caps (review 154): side ≤4096 AND area ≤4096×2048
 *  (~33MB RGBA) — a square board used to reach 4096² (~67MB) and
 *  OOM old phones. `capped` tells the caller to warn the user the
 *  image was downscaled instead of silently shrinking it. Pure. */
export const PNG_MAX_SIDE = 4096;
export const PNG_MAX_AREA = 4096 * 2048;
export function pngExportScale(
  worldW: number,
  worldH: number,
): { scale: number; width: number; height: number; capped: boolean } {
  const wanted = Math.min(2, PNG_MAX_SIDE / worldW, PNG_MAX_SIDE / worldH);
  const areaScale = Math.sqrt(PNG_MAX_AREA / (worldW * worldH));
  const scale = Math.min(wanted, areaScale);
  return {
    scale,
    width: Math.max(1, Math.round(worldW * scale)),
    height: Math.max(1, Math.round(worldH * scale)),
    capped: scale < wanted,
  };
}

/** Run async work with a hard concurrency ceiling (review 154:
 *  image fetch+decode used to fan out over every card at once).
 *  Results keep input order. Pure scheduling, unit-tested. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await fn(items[i] as T, i);
    }
  };
  const lanes = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: lanes }, worker));
  return out;
}

/** Obstacle candidates for one edge from nodes pre-sorted by centre
 *  x (review 154): binary-search the anchor corridor instead of
 *  filtering every card per edge — O(log N + corridor) not O(N).
 *  routeEdge still applies its exact blocker test to these. Pure. */
export function corridorObstacles<T extends { x: number; w: number }>(
  sortedByCentreX: readonly T[],
  loX: number,
  hiX: number,
): T[] {
  const centre = (n: T) => n.x + n.w / 2;
  let lo = 0;
  let hi = sortedByCentreX.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (centre(sortedByCentreX[mid] as T) <= loX + 8) lo = mid + 1;
    else hi = mid;
  }
  const out: T[] = [];
  for (let i = lo; i < sortedByCentreX.length; i += 1) {
    const n = sortedByCentreX[i] as T;
    if (centre(n) >= hiX - 8) break;
    out.push(n);
  }
  return out;
}

// Unit-tested without a DOM.

/** Export canvas caps: side ≤4096 AND area ≤4096×2048 (~33MB RGBA) — a square board used to reach 4096² (~67MB) and
 *  OOM old phones. `capped` tells the caller to warn the user the image was downscaled instead of silently
 *  shrinking it. Pure. */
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

/** Run async work with a hard concurrency ceiling. Results keep input order. Pure scheduling, unit-tested. */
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

/** Shared decode for one export (v1.6.91): the same key — same
 *  image at the same decode size — fetches and decodes once
 *  however many cards use it (Excalidraw #13106 direction).
 *  `keys` lists every planned use up front; the value is
 *  disposed when its last use releases it, so a unique image
 *  still frees right after its one use and the batch memory
 *  peak does not grow. disposeAll frees the rest on abort,
 *  including a decode still in flight. A failed decode is
 *  not cached: the next use retries. Pure scheduling —
 *  decode/dispose are injected, unit-tested without a DOM. */
export function createSharedDecode<T>(
  keys: readonly string[],
  decode: (key: string) => Promise<T>,
  dispose: (value: T) => void,
) {
  const left = new Map<string, number>();
  for (const k of keys) left.set(k, (left.get(k) ?? 0) + 1);
  const entries = new Map<
    string,
    { promise: Promise<T>; value?: T; done: boolean }
  >();
  const maybeDispose = (key: string) => {
    const e = entries.get(key);
    if (!e || !e.done || (left.get(key) ?? 0) > 0) return;
    entries.delete(key);
    if (e.value !== undefined) dispose(e.value);
  };
  return {
    load(key: string): Promise<T> {
      let e = entries.get(key);
      if (!e) {
        const entry = { promise: decode(key), done: false } as {
          promise: Promise<T>;
          value?: T;
          done: boolean;
        };
        e = entry;
        entries.set(key, entry);
        entry.promise.then(
          (v) => {
            entry.value = v;
            entry.done = true;
            maybeDispose(key);
          },
          () => {
            if (entries.get(key) === entry) entries.delete(key);
          },
        );
      }
      return e.promise;
    },
    release(key: string): void {
      left.set(key, Math.max(0, (left.get(key) ?? 1) - 1));
      maybeDispose(key);
    },
    disposeAll(): void {
      for (const [key, e] of entries) {
        left.set(key, 0);
        if (e.done) {
          if (e.value !== undefined) dispose(e.value);
        } else void e.promise.then(dispose, () => undefined);
      }
      entries.clear();
    },
  };
}

/** Obstacle candidates for one edge from nodes pre-sorted by centre x: binary-search the anchor corridor instead of
 *  filtering every card per edge — O(log N + corridor) not O(N). routeEdge still applies its exact blocker test to
 *  these. Pure. */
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

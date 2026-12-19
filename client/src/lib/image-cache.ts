// Image decode cache (v1.2.0 canvas performance): a bounded LRU of
// URLs the browser has already decoded, so panning a big board back
// over cards it unloaded (viewport culling) repaints instantly
// instead of re-decoding + crossfading every tile again. Pure
// bookkeeping — SafeImage owns the actual <img>.


import { DECODE_CACHE_CAP } from "./constants";
export { DECODE_CACHE_CAP };
const decoded = new Map<string, true>();

/** Remember a decoded URL; oldest entries fall out past the cap. */
export function markDecoded(src: string): void {
  if (!src) return;
  decoded.delete(src);
  decoded.set(src, true);
  while (decoded.size > DECODE_CACHE_CAP) {
    const oldest = decoded.keys().next().value;
    if (oldest === undefined) break;
    decoded.delete(oldest);
  }
}

export function isDecoded(src: string): boolean {
  if (!decoded.has(src)) return false;
  // Touch: recently repainted tiles stay cached longest.
  decoded.delete(src);
  decoded.set(src, true);
  return true;
}

export function decodeCacheSize(): number {
  return decoded.size;
}

/** Test hook / board switch: forget everything. */
export function clearDecodeCache(): void {
  decoded.clear();
}

/** Warm the cache for URLs about to enter the viewport. Uses
 *  Image.decode() so the bitmap is ready before the tile mounts;
 *  failures are silent (the tile's own retry path handles them). */
export function preloadDecoded(srcs: string[]): void {
  if (typeof Image === "undefined") return;
  for (const src of srcs) {
    if (!src || decoded.has(src)) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img.decode().then(
      () => markDecoded(src),
      () => undefined,
    );
  }
}

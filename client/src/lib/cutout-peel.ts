// Cutout peel passes: sticker outline, ground shadow,
// interior-hole protection. Pure alpha-in/out; serialised
// into the Blob worker — helpers must stay self-contained.
import { clampNum } from "./primitives";
import { colorDistance } from "./cutout-color";

/** Peel sticker outline + shadow ring: flood from
 *  background through bright low-saturation pixels, zero
 *  them. Saturated colours stop it; enclosed whites are
 *  never reached. Reverts if it would eat >35% of opaque
 *  pixels (subject itself is white/grey). */
export function peelStickerOutline(
  alpha: Float32Array,
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number,
): void {
  const n = w * h;
  const minBright = 235 - 105 * clampNum(strength, 0, 1);
  const maxSat = 12 + 26 * clampNum(strength, 0, 1);
  const outlineLike = (idx: number): boolean => {
    const p = idx * 4;
    const r = src[p] ?? 0;
    const g = src[p + 1] ?? 0;
    const b = src[p + 2] ?? 0;
    const mn = Math.min(r, g, b);
    return mn >= minBright && Math.max(r, g, b) - mn <= maxSat;
  };
  let opaque = 0;
  for (let i = 0; i < n; i++) if ((alpha[i] ?? 0) >= 0.05) opaque++;
  if (opaque === 0) return;
  const backup = new Float32Array(alpha);
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if ((alpha[i] ?? 0) < 0.05) {
      seen[i] = 1;
      queue[tail++] = i;
    }
  }
  let peeled = 0;
  while (head < tail) {
    const idx = queue[head++] ?? 0;
    const x = idx % w;
    const y = Math.floor(idx / w);
    const neighbours = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const nb of neighbours) {
      if (nb < 0 || seen[nb]) continue;
      if ((alpha[nb] ?? 0) < 0.05 || outlineLike(nb)) {
        seen[nb] = 1;
        queue[tail++] = nb;
        if ((alpha[nb] ?? 0) >= 0.05) {
          alpha[nb] = 0;
          peeled++;
        }
      }
    }
  }
  if (peeled > opaque * 0.35) alpha.set(backup);
}

/** Peel the ground shadow under the feet: flood from
 *  background through shadow-like pixels (saturation ≤~34,
 *  semi-transparent or not near-black), only in the lower
 *  bounding box. Saturated feet stop it; enclosed greys
 *  never reached. Reverts past 20% of opaque pixels. */
export function peelGroundShadow(
  alpha: Float32Array,
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number,
): void {
  const n = w * h;
  let opaque = 0;
  let top = h;
  let bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((alpha[y * w + x] ?? 0) >= 0.5) {
        opaque++;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (opaque === 0 || bottom < 0) return;
  // Ground shadow sits under the feet: lower 45% of the subject.
  const bandTop = top + Math.floor((bottom - top + 1) * 0.55);
  // Warm contact shadow between the feet reaches saturation
  // ~45; subject fur/feet sit far above that, so the window can
  // open this wide in the lower band only.
  const maxSat = 20 + 28 * clampNum(strength, 0, 1);
  const shadowLike = (idx: number): boolean => {
    if (Math.floor(idx / w) < bandTop) return false;
    const p = idx * 4;
    const r = src[p] ?? 0;
    const g = src[p + 1] ?? 0;
    const b = src[p + 2] ?? 0;
    const mn = Math.min(r, g, b);
    if (Math.max(r, g, b) - mn > maxSat) return false;
    // Semi-transparent grey residue at any brightness, or an
    // opaque shadow core that is grey but not near-black
    // (near-black opaque = shoe / dark foot, keep it).
    return (alpha[idx] ?? 0) < 0.95 || mn >= 110;
  };
  const backup = new Float32Array(alpha);
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if ((alpha[i] ?? 0) < 0.05) {
      seen[i] = 1;
      queue[tail++] = i;
    }
  }
  let peeled = 0;
  while (head < tail) {
    const idx = queue[head++] ?? 0;
    const x = idx % w;
    const y = Math.floor(idx / w);
    const neighbours = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const nb of neighbours) {
      if (nb < 0 || seen[nb]) continue;
      if ((alpha[nb] ?? 0) < 0.05 || shadowLike(nb)) {
        seen[nb] = 1;
        queue[tail++] = nb;
        if ((alpha[nb] ?? 0) >= 0.05) {
          alpha[nb] = 0;
          peeled++;
        }
      }
    }
  }
  if (peeled > opaque * 0.2) alpha.set(backup);
}

/** Interior solid protection: small enclosed transparent
 *  holes refill opaque; border-connected and large gaps
 *  stay transparent. */
export function fillSmallHoles(
  alpha: Float32Array,
  src: Uint8ClampedArray,
  w: number,
  h: number,
  bg: [number, number, number],
): void {
  const n = w * h;
  const maxHole = Math.max(64, Math.floor(n * 0.002));
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  // Mark every transparent pixel reachable from the border.
  let head = 0;
  let tail = 0;
  const seedBorder = (idx: number) => {
    if (seen[idx] || (alpha[idx] ?? 0) >= 0.5) return;
    seen[idx] = 1;
    queue[tail++] = idx;
  };
  for (let x = 0; x < w; x++) {
    seedBorder(x);
    seedBorder((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seedBorder(y * w);
    seedBorder(y * w + w - 1);
  }
  while (head < tail) {
    const idx = queue[head++] ?? 0;
    const x = idx % w;
    const y = Math.floor(idx / w);
    const neighbours = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const nb of neighbours) {
      if (nb < 0 || seen[nb] || (alpha[nb] ?? 0) >= 0.5) continue;
      seen[nb] = 1;
      queue[tail++] = nb;
    }
  }
  // Remaining unseen transparent components are enclosed holes.
  for (let start = 0; start < n; start++) {
    if (seen[start] || (alpha[start] ?? 0) >= 0.5) continue;
    const hole: number[] = [];
    let qHead = 0;
    seen[start] = 1;
    queue[tail] = start;
    let qTail = tail + 1;
    while (qHead < qTail - tail) {
      const idx = queue[tail + qHead++] ?? 0;
      hole.push(idx);
      const x = idx % w;
      const y = Math.floor(idx / w);
      const neighbours = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];
      for (const nb of neighbours) {
        if (nb < 0 || seen[nb] || (alpha[nb] ?? 0) >= 0.5) continue;
        seen[nb] = 1;
        queue[qTail++] = nb;
      }
    }
    if (hole.length > maxHole) continue;
    // A larger hole whose colour is the backdrop itself is a
    // real gap (between the feet, under an arm), not eaten
    // subject — leave it transparent.
    if (hole.length > 256) {
      let distSum = 0;
      for (const idx of hole) {
        const p = idx * 4;
        distSum += colorDistance(
          src[p] ?? 0, src[p + 1] ?? 0, src[p + 2] ?? 0,
          bg[0], bg[1], bg[2],
        );
      }
      if (distSum / hole.length < 16) continue;
    }
    for (const idx of hole) alpha[idx] = 1;
  }
}

// Cutout peel passes (split from cutout.ts, v1.6.57): sticker
// outline, ground shadow and interior-hole protection. Pure
// alpha-in/alpha-out; serialised into the Blob worker by
// cutout-worker.ts, so helpers must stay self-contained
// (clampNum / colorDistance are serialised alongside).
import { clampNum } from "./primitives";
import { colorDistance } from "./cutout-color";

/** Peel the white sticker outline + grey shadow ring off the
 *  subject. Floods from every background pixel (alpha < 0.05)
 *  through bright, low-saturation pixels — white outline, pale
 *  anti-alias fringe, grey shadow — and zeroes them. Saturated
 *  subject colours stop the flood, and enclosed whites (eye
 *  whites, tears, cream dots) are never reached. Strength widens
 *  the brightness / saturation window. Safety net: if the peel
 *  would eat more than 35% of the opaque pixels the subject
 *  itself is probably white/grey, so the peel is reverted. */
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

/** Peel the ground shadow under the subject's feet. The soft
 *  ellipse a studio render drops under the feet is a low-
 *  saturation grey gradient: on a white backdrop its darker core
 *  reads as "subject" to the colour-distance flood, and in an
 *  already-transparent PNG it survives as dark semi-transparent
 *  residue (grey RGB, partial alpha) that no brightness window
 *  catches. Floods from the background through shadow-like
 *  pixels — saturation at most ~34 and either semi-transparent
 *  or not near-black — but only inside the lower part of the
 *  subject's bounding box, where a ground shadow can live.
 *  Saturated feet/fur stop the flood; enclosed greys (eyes,
 *  nose) are never reached. Safety net: peeling more than 20%
 *  of the opaque pixels means the subject itself is grey, so
 *  the peel is reverted. */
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

/** Interior solid protection （内部实心）: fill small transparent
 *  holes fully enclosed by the subject (eye whites eaten by the
 *  flood, dust holes in fur) back to opaque. Holes connected to
 *  the border and large enclosed gaps (between legs, arm loops)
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

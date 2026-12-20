// Cutout pixel engine (v1.2.0 split from lib/core.ts): pure
// RGBA-in / alpha-out background removal. No DOM — the canvas
// wrappers live in the export hooks. Unit-tested via core re-export.

export function clampNum(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export interface CutoutOptions {
  /** Colour distance treated as backdrop; -1 = auto from border spread. */
  tolerance: number;
  /** Alpha blur in px, 0..3. */
  feather: number;
  /** Alpha erosion in px （收边去白圈）, 0..4. */
  shrink: number;
  /** Halo colour removal strength, 0..1. Also drives how pale /
   *  desaturated a pixel may be and still count as sticker outline. */
  decontaminate: number;
  /** Peel the white sticker outline （贴纸描边） and its grey shadow
   *  ring: bright low-saturation pixels connected to the background
   *  are removed with it, enclosed whites stay. */
  stripOutline: boolean;
}

export interface CutoutResult {
  width: number;
  height: number;
  /** Decontaminated RGBA; the alpha channel is ignored, use `alpha`. */
  rgba: Uint8ClampedArray;
  /** Final alpha per pixel, 0..1. */
  alpha: Float32Array;
  /** Estimated backdrop colour. */
  bg: [number, number, number];
  /** Source already carried a transparent background. */
  alreadyTransparent: boolean;
  /** Share of pixels that stay mostly opaque, 0..1. */
  coverage: number;
  suggestedTolerance: number;
  toleranceUsed: number;
}

export const CUTOUT_DEFAULTS: CutoutOptions = {
  tolerance: -1,
  feather: 1,
  shrink: 2,
  decontaminate: 1,
  stripOutline: true,
};

export function medianOf(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 255;
}

/** Perceptual-ish colour distance (redmean / 3, so a grey step of
 *  36 reads as ~36, matching the old tolerance slider's scale). */
export function colorDistance(
  r: number,
  g: number,
  b: number,
  tr: number,
  tg: number,
  tb: number,
): number {
  const rm = (r + tr) / 2;
  const dr = r - tr;
  const dg = g - tg;
  const db = b - tb;
  return (
    Math.sqrt(
      (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db,
    ) / 3
  );
}

export function erodeAlpha(
  alpha: Float32Array,
  w: number,
  h: number,
  radius: number,
): Float32Array {
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = clampNum(x + dx, 0, w - 1);
        const v = alpha[row + xx] ?? 0;
        if (v < m) m = v;
      }
      tmp[row + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = clampNum(y + dy, 0, h - 1);
        const v = tmp[yy * w + x] ?? 0;
        if (v < m) m = v;
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

export function blurAlphaOnce(
  alpha: Float32Array,
  w: number,
  h: number,
): Float32Array {
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const l = alpha[row + Math.max(0, x - 1)] ?? 0;
      const c = alpha[row + x] ?? 0;
      const r = alpha[row + Math.min(w - 1, x + 1)] ?? 0;
      tmp[row + x] = (l + 2 * c + r) / 4;
    }
  }
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w;
    const row = y * w;
    const down = Math.min(h - 1, y + 1) * w;
    for (let x = 0; x < w; x++) {
      out[row + x] =
        ((tmp[up + x] ?? 0) + 2 * (tmp[row + x] ?? 0) + (tmp[down + x] ?? 0)) /
        4;
    }
  }
  return out;
}

/** Shrink （收边） then feather （羽化） the alpha edge. Fractional
 *  values blend between integer steps so sliders move smoothly. */
export function refineAlphaEdge(
  alpha: Float32Array,
  w: number,
  h: number,
  shrink: number,
  feather: number,
): Float32Array {
  let current = alpha;
  if (shrink > 0.01) {
    const whole = Math.floor(shrink);
    const frac = shrink - whole;
    const base = whole > 0 ? erodeAlpha(current, w, h, whole) : current;
    if (frac > 0.01) {
      const more = erodeAlpha(current, w, h, whole + 1);
      const blended = new Float32Array(current.length);
      for (let i = 0; i < blended.length; i++) {
        blended[i] = (base[i] ?? 0) * (1 - frac) + (more[i] ?? 0) * frac;
      }
      current = blended;
    } else {
      current = base;
    }
  }
  if (feather > 0.01) {
    const steps = feather * 2;
    const whole = Math.floor(steps);
    const frac = steps - whole;
    for (let i = 0; i < whole; i++) current = blurAlphaOnce(current, w, h);
    if (frac > 0.01) {
      const blurred = blurAlphaOnce(current, w, h);
      const blended = new Float32Array(current.length);
      for (let i = 0; i < blended.length; i++) {
        blended[i] = (current[i] ?? 0) * (1 - frac) + (blurred[i] ?? 0) * frac;
      }
      current = blended;
    }
  }
  return current;
}

/** Remove dust-sized opaque islands (background noise) while keeping
 *  the subject and any real detached parts (sparkles, props). */
export function removeSpeckles(
  alpha: Float32Array,
  w: number,
  h: number,
): void {
  const n = w * h;
  const threshold = Math.max(24, Math.floor(n * 0.00004));
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const stack = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if ((alpha[start] ?? 0) <= 0.5 || labels[start] !== -1) continue;
    const label = sizes.length;
    let size = 0;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = label;
    while (sp > 0) {
      const idx = stack[--sp] ?? 0;
      size++;
      const x = idx % w;
      const y = Math.floor(idx / w);
      const neighbours = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];
      for (const nb of neighbours) {
        if (nb < 0 || labels[nb] !== -1) continue;
        if ((alpha[nb] ?? 0) <= 0.5) continue;
        labels[nb] = label;
        stack[sp++] = nb;
      }
    }
    sizes.push(size);
  }
  if (sizes.length <= 1) return;
  let largest = 0;
  for (let i = 1; i < sizes.length; i++) {
    if ((sizes[i] ?? 0) > (sizes[largest] ?? 0)) largest = i;
  }
  for (let i = 0; i < n; i++) {
    const label = labels[i] ?? -1;
    if (label >= 0 && label !== largest && (sizes[label] ?? 0) < threshold) {
      alpha[i] = 0;
    }
  }
}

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
  const minBright = 235 - 85 * clampNum(strength, 0, 1);
  const maxSat = 12 + 30 * clampNum(strength, 0, 1);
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

export function cutoutFromPixels(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  opts: CutoutOptions,
): CutoutResult {
  const n = w * h;
  const rgba = new Uint8ClampedArray(n * 4);
  const alpha = new Float32Array(n).fill(1);
  rgba.set(src.subarray(0, n * 4));

  // Backdrop colour from the border (median, so a subject touching
  // one edge cannot skew it) plus its spread for the auto tolerance.
  const step = Math.max(1, Math.floor((w + h) / 500));
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  const sampleBorder = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if ((src[i + 3] ?? 255) < 200) return;
    borderR.push(src[i] ?? 255);
    borderG.push(src[i + 1] ?? 255);
    borderB.push(src[i + 2] ?? 255);
  };
  for (let x = 0; x < w; x += step) {
    sampleBorder(x, 0);
    sampleBorder(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    sampleBorder(0, y);
    sampleBorder(w - 1, y);
  }
  const bg: [number, number, number] = [
    medianOf(borderR),
    medianOf(borderG),
    medianOf(borderB),
  ];
  const borderDist: number[] = [];
  for (let i = 0; i < borderR.length; i++) {
    borderDist.push(
      colorDistance(borderR[i] ?? 255, borderG[i] ?? 255, borderB[i] ?? 255, bg[0], bg[1], bg[2]),
    );
  }
  borderDist.sort((a, b) => a - b);
  const spread =
    borderDist[Math.floor(borderDist.length * 0.9)] ?? 0;
  const suggestedTolerance = clampNum(Math.round(16 + spread * 1.6), 18, 70);
  const toleranceUsed =
    opts.tolerance > 0 ? opts.tolerance : suggestedTolerance;

  let transparentCount = 0;
  for (let i = 3; i < src.length; i += 16) {
    if ((src[i] ?? 255) < 250) transparentCount++;
  }
  const alreadyTransparent = transparentCount / Math.max(1, n / 4) > 0.02;

  if (alreadyTransparent) {
    for (let i = 0; i < n; i++) alpha[i] = (src[i * 4 + 3] ?? 255) / 255;
  } else {
    const dist = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      dist[i] = colorDistance(
        src[p] ?? 0,
        src[p + 1] ?? 0,
        src[p + 2] ?? 0,
        bg[0],
        bg[1],
        bg[2],
      );
    }
    const tolLo = toleranceUsed * 0.45;
    const tolHi = toleranceUsed * 1.6;
    // 0 = solid subject, 1 = uncertain band, 2 = backdrop.
    const state = new Uint8Array(n);
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;
    const enqueue = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };
    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + w - 1);
    }
    while (head < tail) {
      const idx = queue[head++] ?? 0;
      const d = dist[idx] ?? 0;
      if (d >= tolHi) continue; // solid subject: flood stops here
      state[idx] = d <= tolLo ? 2 : 1;
      const x = idx % w;
      const y = Math.floor(idx / w);
      if (x > 0) enqueue(idx - 1);
      if (x < w - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y < h - 1) enqueue(idx + w);
    }
    // Propagate nearest solid-subject colour (F) and nearest
    // backdrop colour (B) into the uncertain band, breadth-first.
    const propagate = (fromState: number): Uint8ClampedArray => {
      const colors = new Uint8ClampedArray(n * 3);
      const seen = new Uint8Array(n);
      let qHead = 0;
      let qTail = 0;
      const q = new Int32Array(n);
      const seed = (idx: number, source: number) => {
        if (seen[idx]) return;
        seen[idx] = 1;
        colors[idx * 3] = src[source * 4] ?? 0;
        colors[idx * 3 + 1] = src[source * 4 + 1] ?? 0;
        colors[idx * 3 + 2] = src[source * 4 + 2] ?? 0;
        q[qTail++] = idx;
      };
      for (let idx = 0; idx < n; idx++) {
        if (state[idx] !== 1) continue;
        const x = idx % w;
        const y = Math.floor(idx / w);
        const neighbours = [
          x > 0 ? idx - 1 : -1,
          x < w - 1 ? idx + 1 : -1,
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const nb of neighbours) {
          if (nb >= 0 && state[nb] === fromState) {
            seed(idx, nb);
            break;
          }
        }
      }
      while (qHead < qTail) {
        const idx = q[qHead++] ?? 0;
        const x = idx % w;
        const y = Math.floor(idx / w);
        const neighbours = [
          x > 0 ? idx - 1 : -1,
          x < w - 1 ? idx + 1 : -1,
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const nb of neighbours) {
          if (nb >= 0 && state[nb] === 1 && !seen[nb]) seed(nb, idx);
        }
      }
      return colors;
    };
    const fgColors = propagate(0);
    const bgColors = propagate(2);
    for (let idx = 0; idx < n; idx++) {
      const s = state[idx] ?? 0;
      if (s === 2) {
        alpha[idx] = 0;
      } else if (s === 0) {
        alpha[idx] = 1;
      } else {
        const p = idx * 4;
        const c3 = idx * 3;
        const br = bgColors[c3] ?? bg[0];
        const bgc = bgColors[c3 + 1] ?? bg[1];
        const bb = bgColors[c3 + 2] ?? bg[2];
        const fr = (fgColors[c3] ?? 0) - br;
        const fg = (fgColors[c3 + 1] ?? 0) - bgc;
        const fb = (fgColors[c3 + 2] ?? 0) - bb;
        const denom = fr * fr + fg * fg + fb * fb;
        if (denom < 100) {
          // Subject colour nearly equals backdrop: fall back to a
          // distance ramp across the band.
          alpha[idx] = clampNum(
            ((dist[idx] ?? 0) - tolLo) / Math.max(1, tolHi - tolLo),
            0,
            1,
          );
        } else {
          const dot =
            ((src[p] ?? 0) - br) * fr +
            ((src[p + 1] ?? 0) - bgc) * fg +
            ((src[p + 2] ?? 0) - bb) * fb;
          alpha[idx] = clampNum(dot / denom, 0, 1);
        }
      }
    }
  }

  if (opts.stripOutline) {
    peelStickerOutline(alpha, src, w, h, opts.decontaminate);
  }
  removeSpeckles(alpha, w, h);
  const refined = refineAlphaEdge(alpha, w, h, opts.shrink, opts.feather);
  alpha.set(refined);

  // Colour decontamination: un-blend the backdrop out of
  // semi-transparent edge pixels so no white halo remains.
  if (opts.decontaminate > 0.01) {
    const strength = clampNum(opts.decontaminate, 0, 1);
    for (let idx = 0; idx < n; idx++) {
      const a = alpha[idx] ?? 0;
      const p = idx * 4;
      if (a <= 0.001) {
        rgba[p] = 0;
        rgba[p + 1] = 0;
        rgba[p + 2] = 0;
      } else if (a < 0.999) {
        const blend = strength * clampNum(a * 3, 0, 1);
        for (let c = 0; c < 3; c++) {
          const observed = src[p + c] ?? 0;
          const unblended = (observed - (1 - a) * (bg[c] ?? 255)) / a;
          rgba[p + c] = clampNum(
            Math.round(observed * (1 - blend) + unblended * blend),
            0,
            255,
          );
        }
      }
    }
  }

  let opaque = 0;
  for (let i = 0; i < n; i++) if ((alpha[i] ?? 0) > 0.5) opaque++;
  return {
    width: w,
    height: h,
    rgba,
    alpha,
    bg,
    alreadyTransparent,
    coverage: opaque / n,
    suggestedTolerance,
    toleranceUsed,
  };
}


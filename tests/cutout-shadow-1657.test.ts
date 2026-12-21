// Cutout ground-shadow / fringe regression (v1.6.57): the soft
// shadow ellipse under a subject's feet — and the dark
// semi-transparent residue baked into already-transparent PNGs —
// must come off automatically, the gap between the feet must
// stay transparent, enclosed whites stay solid, and a grey
// subject must not be peeled away. Synthetic scenes mirror the
// deer final art: saturated brown body, pale contact-shadow
// ring (saturation ~42) enclosing near-white backdrop between
// the feet.
import { describe, expect, test } from "bun:test";
import {
  CUTOUT_DEFAULTS,
  cutoutFromPixels,
  dilateAlpha,
  refineAlphaEdge,
} from "../client/src/lib/cutout";

type Rgba = [number, number, number, number];
function makeImage(
  w: number,
  h: number,
  paint: (x: number, y: number) => Rgba,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b, a] = paint(x, y);
      src[i] = r;
      src[i + 1] = g;
      src[i + 2] = b;
      src[i + 3] = a;
    }
  }
  return src;
}
const opts = { ...CUTOUT_DEFAULTS, feather: 0, shrink: 0 };

describe("cutout ground shadow (v1.6.57)", () => {
  test("white backdrop: foot shadow ring and between-feet patch removed, body solid", () => {
    // 100x120 white; brown body 30..70 x 15..85, feet at
    // 34..44 / 56..66 x 85..100; warm contact-shadow ellipse
    // under the feet; near-white backdrop between the feet.
    const src = makeImage(100, 120, (x, y) => {
      const inBody = x >= 30 && x < 70 && y >= 15 && y < 85;
      const inFoot =
        ((x >= 34 && x < 44) || (x >= 56 && x < 66)) && y >= 85 && y < 100;
      if (inBody || inFoot) return [180, 112, 64, 255];
      const dx = (x - 50) / 34;
      const dy = (y - 102) / 10;
      if (dx * dx + dy * dy < 1) {
        // Contact shadow core: warm grey, saturation 42.
        return y < 100 ? [184, 154, 142, 255] : [216, 204, 198, 255];
      }
      if (x >= 44 && x < 56 && y >= 85 && y < 100) {
        return [240, 232, 228, 255]; // shadowed backdrop between feet
      }
      return [253, 253, 253, 255];
    });
    const r = cutoutFromPixels(src, 100, 120, opts);
    const at = (x: number, y: number) => r.alpha[y * 100 + x] ?? -1;
    expect(at(50, 50)).toBeGreaterThan(0.95); // body solid
    expect(at(39, 95)).toBeGreaterThan(0.95); // foot kept
    expect(at(50, 92)).toBeLessThan(0.05); // between feet transparent
    expect(at(50, 103)).toBeLessThan(0.05); // shadow core gone
    expect(at(24, 102)).toBeLessThan(0.05); // shadow wing gone
    expect(at(5, 5)).toBeLessThan(0.05); // backdrop gone
  });

  test("already-transparent PNG: dark grey shadow residue under feet removed", () => {
    // Transparent canvas, brown body, semi-transparent grey
    // shadow residue (the baked-in kind: grey RGB, partial
    // alpha) spreading below the feet.
    const src = makeImage(100, 120, (x, y) => {
      const inBody = x >= 30 && x < 70 && y >= 15 && y < 100;
      if (inBody) return [180, 112, 64, 254];
      const dx = (x - 50) / 36;
      const dy = (y - 104) / 11;
      if (dx * dx + dy * dy < 1) return [150, 140, 132, 150];
      if (y >= 100 && x >= 20 && x < 80) return [40, 40, 40, 30];
      return [0, 0, 0, 0];
    });
    const r = cutoutFromPixels(src, 100, 120, opts);
    const at = (x: number, y: number) => r.alpha[y * 100 + x] ?? -1;
    expect(r.alreadyTransparent).toBe(true);
    expect(at(50, 50)).toBeGreaterThan(0.99); // interior solidified
    expect(at(50, 106)).toBeLessThan(0.05); // grey residue gone
    expect(at(24, 104)).toBeLessThan(0.05); // dark faint residue gone
    expect(at(50, 95)).toBeGreaterThan(0.95); // feet kept
  });

  test("stripShadow off keeps the shadow (toggle is real)", () => {
    const src = makeImage(100, 120, (x, y) => {
      const inBody = x >= 30 && x < 70 && y >= 15 && y < 100;
      if (inBody) return [180, 112, 64, 255];
      const dx = (x - 50) / 36;
      const dy = (y - 104) / 11;
      if (dx * dx + dy * dy < 1) return [150, 140, 132, 150];
      return [0, 0, 0, 0];
    });
    const r = cutoutFromPixels(src, 100, 120, {
      ...opts,
      stripShadow: false,
      stripOutline: false,
    });
    expect(r.alpha[106 * 100 + 50] ?? 0).toBeGreaterThan(0.3);
  });

  test("enclosed white (eye) stays solid; small eaten hole refilled", () => {
    const src = makeImage(80, 80, (x, y) => {
      const inBody = x >= 15 && x < 65 && y >= 15 && y < 65;
      const inEye = x >= 36 && x < 44 && y >= 30 && y < 38;
      if (inEye) return [250, 250, 250, 255];
      if (inBody) return [180, 112, 64, 255];
      return [253, 253, 253, 255];
    });
    const r = cutoutFromPixels(src, 80, 80, opts);
    expect(r.alpha[34 * 80 + 40] ?? 0).toBeGreaterThan(0.95);
    expect(r.alpha[50 * 80 + 40] ?? 0).toBeGreaterThan(0.95);
  });

  test("grey subject is not peeled away (safety revert)", () => {
    // Whole subject is mid grey on white: shadow peel would eat
    // most of it, so the safety net must keep it.
    const src = makeImage(100, 120, (x, y) =>
      x >= 25 && x < 75 && y >= 15 && y < 105
        ? [150, 148, 146, 255]
        : [253, 253, 253, 255],
    );
    const r = cutoutFromPixels(src, 100, 120, opts);
    expect(r.alpha[60 * 100 + 50] ?? 0).toBeGreaterThan(0.95);
    expect(r.alpha[100 * 100 + 50] ?? 0).toBeGreaterThan(0.5);
  });

  test("negative shrink expands the matte, positive shrinks it", () => {
    const alpha = new Float32Array(21 * 21);
    for (let y = 8; y < 13; y++) {
      for (let x = 8; x < 13; x++) alpha[y * 21 + x] = 1;
    }
    const grown = refineAlphaEdge(alpha, 21, 21, -2, 0);
    expect(grown[10 * 21 + 6] ?? 0).toBeGreaterThan(0.95);
    const shrunk = refineAlphaEdge(alpha, 21, 21, 2, 0);
    expect(shrunk[10 * 21 + 8] ?? 1).toBeLessThan(0.05);
    expect(shrunk[10 * 21 + 10] ?? 0).toBeGreaterThan(0.95);
    const dilated = dilateAlpha(alpha, 21, 21, 1);
    expect(dilated[10 * 21 + 7] ?? 0).toBe(1);
    expect(dilated[10 * 21 + 5] ?? 1).toBe(0);
  });

  test("white fringe pixels are decontaminated toward subject colour", () => {
    // Brown square with a pale anti-aliased edge on white; the
    // surviving semi-transparent edge must not stay near-white.
    const src = makeImage(60, 60, (x, y) => {
      const d = Math.max(Math.abs(x - 30), Math.abs(y - 30));
      if (d < 14) return [160, 100, 60, 255];
      if (d < 16) return [238, 228, 220, 255];
      return [255, 255, 255, 255];
    });
    const r = cutoutFromPixels(src, 60, 60, {
      ...CUTOUT_DEFAULTS,
      shrink: 0,
      feather: 1,
    });
    let fringe = 0;
    let checked = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const a = r.alpha[i] ?? 0;
      if (a > 0.05 && a < 0.9) {
        checked++;
        if (Math.min(r.rgba[i * 4] ?? 0, r.rgba[i * 4 + 1] ?? 0, r.rgba[i * 4 + 2] ?? 0) > 225) fringe++;
      }
    }
    expect(checked).toBeGreaterThan(0);
    expect(fringe).toBe(0);
  });
});

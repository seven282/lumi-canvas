// JS-driven motion helpers. Viewport glides / pan inertia honour
// the same reduced-motion setting and signature easing as the CSS
// side (--ease-standard in styles/tokens.css).
import { clamp } from "./primitives";

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Cubic-bezier solver so rAF glides use the exact signature easing
 *  the CSS animations use: cubic-bezier(0.2, 0, 0, 1). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 5; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-4) break;
      const d = sampleDX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(clamp(t, 0, 1));
  };
}

export const easeStandard = cubicBezier(0.2, 0, 0, 1);

/** Stagger delay in --delay-stagger steps (60ms token): the one
 *  way components express entrance delays, so the rhythm stays
 *  unified instead of bare ms literals per surface. Fractional
 *  steps are half-beats (0.5 = 30ms). */
export function staggerDelay(steps: number): string {
  return `calc(var(--delay-stagger) * ${steps})`;
}

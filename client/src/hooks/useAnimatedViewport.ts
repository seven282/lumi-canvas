import type { Setter } from "../lib/app-shared";
import { clamp } from "../lib/primitives";
import { prefersReducedMotion, easeStandard } from "../lib/motion";
import type { Viewport } from "../lib/types";
import { useRef, useCallback, useEffect } from "react";

export function useAnimatedViewport(props: {
  setViewport: Setter<Viewport>;
  viewport: Viewport;
}) {
  const { setViewport, viewport } = props;
  // Glide (fit/tidy/focus/zoom/minimap) instead of teleporting;
  // duration scales with distance; direct manipulation cancels.
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  // #538 rAF-driven; shared ref also carries pan inertia.
  const viewportAnimRef = useRef<number | null>(null);
  const animCleanupRef = useRef<(() => void) | null>(null);
  const cancelViewportAnim = useCallback(() => {
    if (viewportAnimRef.current != null) {
      window.cancelAnimationFrame(viewportAnimRef.current);
      window.clearInterval(viewportAnimRef.current);
      viewportAnimRef.current = null;
    }
    animCleanupRef.current?.();
    animCleanupRef.current = null;
  }, []);
  const animateViewport = useCallback(
    (target: Viewport, baseMs = 420) => {
      cancelViewportAnim();
      const from = viewportRef.current;
      const dist = Math.hypot(target.x - from.x, target.y - from.y);
      const zoomDist = Math.abs(Math.log(target.k / from.k)) * 320;
      if (prefersReducedMotion() || (dist < 2 && zoomDist < 2)) {
        setViewport(target);
        return;
      }
      const duration = clamp(baseMs * (0.65 + Math.max(dist, zoomDist) / 900), 240, 640);
      // Hidden time does not count: pause, shift clock on return.
      let start = performance.now();
      let pausedAt: number | null =
        document.visibilityState === "hidden" ? start : null;
      const step = () => {
        if (pausedAt != null) return;
        const t = clamp((performance.now() - start) / duration, 0, 1);
        // Queue next frame first (v1.7.24): a throwing frame
        // must not stall the glide; final frame always cleans up.
        if (t < 1) viewportAnimRef.current = window.requestAnimationFrame(step);
        try {
          const e = easeStandard(t);
          // Interpolate zoom in log space so it feels even.
          const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
          setViewport({ k, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, });
        } finally {
          if (t >= 1) cancelViewportAnim();
        }
      };
      const onVisibility = () => {
        if (document.visibilityState === "hidden") {
          pausedAt = performance.now();
          if (viewportAnimRef.current != null) {
            window.cancelAnimationFrame(viewportAnimRef.current);
            viewportAnimRef.current = null;
          }
        } else if (pausedAt != null) {
          start += performance.now() - pausedAt;
          pausedAt = null;
          viewportAnimRef.current = window.requestAnimationFrame(step);
        }
      };
      document.addEventListener("visibilitychange", onVisibility);
      animCleanupRef.current = () =>
        document.removeEventListener("visibilitychange", onVisibility);
      viewportAnimRef.current = window.requestAnimationFrame(step);
    },
    [cancelViewportAnim],
  );
  useEffect(() => cancelViewportAnim, [cancelViewportAnim]);

  // Offline edit queue (persisted): edits made without network are
  // replayed on reconnect; queued deletes hide their cards locally.

  return { viewportRef, viewportAnimRef, cancelViewportAnim, animateViewport };
}

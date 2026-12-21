import { clamp } from "../lib/primitives";
import { prefersReducedMotion, easeStandard } from "../lib/motion";
import type { Viewport } from "../lib/types";
import { useRef, useCallback, useEffect, type Dispatch, type SetStateAction } from "react";

export function useAnimatedViewport(props: {
  setViewport: Dispatch<SetStateAction<Viewport>>;
  viewport: Viewport;
}) {
  const { setViewport, viewport } = props;
  // ---- Animated viewport ----
  // Fit / tidy / focus / zoom buttons / minimap glide instead of
  // teleporting, so the eye can track where cards went. Duration
  // scales with travel distance (skill: 100px base, longer = slower,
  // capped). Any direct manipulation cancels the glide instantly.
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  // #538 rAF-driven (was 16ms setInterval): frames align with paint
  // and stop entirely while hidden. The shared ref also carries the
  // pan-inertia rAF from useCanvasPointer; clearInterval stays as a
  // belt-and-braces cancel for any legacy interval id.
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
      // Hidden time does not count: pause on visibilitychange and
      // shift the start clock on return, so the glide resumes where
      // it froze instead of jumping to the end.
      let start = performance.now();
      let pausedAt: number | null =
        document.visibilityState === "hidden" ? start : null;
      const step = () => {
        if (pausedAt != null) return;
        const t = clamp((performance.now() - start) / duration, 0, 1);
        const e = easeStandard(t);
        // Interpolate zoom in log space so it feels even.
        const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
        setViewport({ k, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, });
        if (t >= 1) { cancelViewportAnim(); return; }
        viewportAnimRef.current = window.requestAnimationFrame(step);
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

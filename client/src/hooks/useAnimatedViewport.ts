// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { clamp } from "../lib/primitives";
import { prefersReducedMotion, easeStandard } from "../lib/motion";
import { type Viewport } from "../lib/types";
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
  // Interval-driven, not rAF: progress is computed from timestamps,
  // so if the WebView throttles timers/rAF the next tick still lands
  // the glide instead of leaving the viewport stranded mid-move.
  const viewportAnimRef = useRef<number | null>(null);
  const cancelViewportAnim = useCallback(() => {
    if (viewportAnimRef.current != null) {
      window.clearInterval(viewportAnimRef.current);
      viewportAnimRef.current = null;
    }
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
      const start = performance.now();
      const step = () => {
        const t = clamp((performance.now() - start) / duration, 0, 1);
        const e = easeStandard(t);
        // Interpolate zoom in log space so it feels even.
        const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
        setViewport({
          k,
          x: from.x + (target.x - from.x) * e,
          y: from.y + (target.y - from.y) * e,
        });
        if (t >= 1) cancelViewportAnim();
      };
      step();
      viewportAnimRef.current = window.setInterval(step, 16);
    },
    [cancelViewportAnim],
  );
  useEffect(() => cancelViewportAnim, [cancelViewportAnim]);

  // Offline edit queue (persisted): edits made without network are
  // replayed on reconnect; queued deletes hide their cards locally.

  return { viewportRef, viewportAnimRef, cancelViewportAnim, animateViewport };
}

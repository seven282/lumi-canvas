// Component engineering (v1.3.4): wheel/button zoom split
// verbatim from hooks/useCanvasPointer.ts — see
// docs/COMPONENTS.md. Behaviour unchanged.
import { clamp } from "../lib/primitives";
import type { Viewport } from "../lib/types";
import { useCallback, useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";

export function useCanvasZoom(props: {
  animateViewport: (target: Viewport, baseMs?: number) => void;
  cancelViewportAnim: () => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  viewportRef: RefObject<Viewport>;
}) {
  const { animateViewport, cancelViewportAnim, canvasRef, setViewport, viewportRef } = props;
  // Instant zoom for wheel/pinch (direct manipulation, no easing —
  // the hand is the easing). Cancels any glide in flight.
  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      cancelViewportAnim();
      setViewport((v) => {
        const k = clamp(v.k * factor, 0.12, 2.5);
        const wx = (sx - v.x) / v.k;
        const wy = (sy - v.y) / v.k;
        return { k, x: sx - wx * k, y: sy - wy * k };
      });
    },
    [cancelViewportAnim],
  );

  // Button zoom glides 280ms so the scale change reads as one move.
  const zoomStep = useCallback(
    (factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const sx = el.clientWidth / 2;
      const sy = el.clientHeight / 2;
      const v = viewportRef.current;
      const k = clamp(v.k * factor, 0.12, 2.5);
      const wx = (sx - v.x) / v.k;
      const wy = (sy - v.y) / v.k;
      animateViewport({ k, x: sx - wx * k, y: sy - wy * k }, 300);
    },
    [animateViewport],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);
  return { zoomStep };
}

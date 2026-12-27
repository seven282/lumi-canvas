// Canvas zoom: wheel (instant) + button/keyboard steps (glide).
// Anchor maths + clamp live in lib/zoom-selection (v1.7.27).
import type { AnimateViewportFn, CanvasRef, Setter } from "../lib/app-shared";
import { zoomViewportAt } from "../lib/zoom-selection";
import type { Viewport } from "../lib/types";
import { useCallback, useEffect, type RefObject } from "react";

export function useCanvasZoom(props: {
  animateViewport: AnimateViewportFn;
  cancelViewportAnim: () => void;
  canvasRef: CanvasRef;
  setViewport: Setter<Viewport>;
  viewportRef: RefObject<Viewport>;
}) {
  const { animateViewport, cancelViewportAnim, canvasRef, setViewport, viewportRef } = props;
  // Instant zoom for wheel (direct manipulation, no easing —
  // the hand is the easing). Cancels any glide in flight.
  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      cancelViewportAnim();
      setViewport((v) => zoomViewportAt(v, sx, sy, factor));
    },
    [cancelViewportAnim],
  );

  // Button zoom glides so the scale change reads as one move.
  const zoomStep = useCallback(
    (factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      animateViewport(
        zoomViewportAt(viewportRef.current, el.clientWidth / 2, el.clientHeight / 2, factor),
        300,
      );
    },
    [animateViewport],
  );

  // Shift+0: back to 100% around the view centre (v1.7.27).
  const zoomActual = useCallback(
    () => zoomStep(1 / viewportRef.current.k),
    [zoomStep],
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
  return { zoomStep, zoomActual };
}

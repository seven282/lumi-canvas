// rAF-coalesced drag move.
import { useCallback, useEffect, useRef } from "react";

/** rAF-coalesced drag-move application: node drag / marquee / resize used to run the full derivation on every
 *  pointermove (up to 120Hz); now only the latest position per frame is applied, like pan/pinch already were.
 *  flush() applies the pending position synchronously (pointer-up) and returns the overrides it computed, so the
 *  commit never reads stale state. */
export function useCoalescedDragMove<T>(
  apply: (clientX: number, clientY: number) => T,
) {
  const pendingRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef(0);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const flush = useCallback(() => {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    const pending = pendingRef.current;
    pendingRef.current = null;
    return pending ? applyRef.current(pending.x, pending.y) : null;
  }, []);
  const schedule = useCallback((x: number, y: number) => {
    pendingRef.current = { x, y };
    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(() => { flush(); });
    }
  }, [flush]);
  /** Drop the pending move without applying (drag cancelled, or the
   *  edge auto-scroll tick already applied the same position). */
  const clearPending = useCallback(() => {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    pendingRef.current = null;
  }, []);
  useEffect(() => clearPending, [clearPending]);
  return { schedule, flush, clearPending };
}

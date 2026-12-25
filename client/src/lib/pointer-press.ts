// Double-click second-press detection (v1.7.13).
/** Last touch tap (touch pointerdown has detail 0). */
export interface LastTap {
  t: number;
  x: number;
  y: number;
  nodeId: number | null; // card tapped, null = blank canvas
}

/** Double-click second press on this target: must not start
 *  a gesture, or a slight held move shifts card/viewport
 *  before dblclick routes. Mouse/pen: detail; touch: last tap. */
export function isSecondPress(
  e: { detail?: number; pointerType: string; clientX: number; clientY: number },
  last: LastTap | null,
  nodeId: number | null,
  now: number,
): boolean {
  if ((e.detail ?? 0) >= 2) return true;
  if (e.pointerType !== "touch" || !last || last.nodeId !== nodeId)
    return false;
  return (
    now - last.t <= 350 &&
    Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 28
  );
}


/** Window drag wiring: move/up/cancel, listeners always
 *  removed; cancel rolls back via onCancel (v1.7.13). */
export function windowPointerDrag(
  move: (e: PointerEvent) => void,
  onUp: (e: PointerEvent) => void,
  onCancel: () => void,
) {
  const done = () => {
    for (const [t, f] of [["pointermove", move], ["pointerup", up],
      ["pointercancel", cancel]] as const)
      window.removeEventListener(t, f);
  };
  const up = (e: PointerEvent) => { done(); onUp(e); };
  const cancel = () => { done(); onCancel(); };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
}

// Pinch registration (review11): any second finger — canvas,
// card or resize handle — enters pinch and rolls the in-flight
// drag back (overrides/dragging cleared, no card stuck at an
// unsaved offset). Pinch starts from the flushed viewport.
import { EMPTY_SNAP_GUIDES, type SnapGuides, type Viewport } from "../lib/types";
import type { CanvasDrag } from "./useCanvasPointerAux";
import type {
  Dispatch, PointerEvent as ReactPointerEvent, RefObject, SetStateAction,
} from "react";

export interface PinchState {
  dist: number;
  mid: { x: number; y: number };
  startViewport: Viewport;
}

export function makePinchRegister(args: {
  pointersRef: RefObject<Map<number, { x: number; y: number }>>;
  pinchRef: RefObject<PinchState | null>;
  dragRef: RefObject<CanvasDrag | null>;
  viewport: Viewport;
  viewportRef: RefObject<Viewport>;
  cancelLongPress: () => void;
  stopEdgeScroll: () => void;
  clearDragPending: () => void;
  flushViewport: () => void;
  setOverrides: Dispatch<SetStateAction<
    Record<number, { x: number; y: number; w: number; h: number }>>>;
  setDraggingId: Dispatch<SetStateAction<number | null>>;
  setPanning: Dispatch<SetStateAction<boolean>>;
  setMarquee: Dispatch<SetStateAction<
    { x1: number; y1: number; x2: number; y2: number } | null>>;
  setSnapGuides: Dispatch<SetStateAction<SnapGuides>>;
}) {
  return (e: ReactPointerEvent<HTMLDivElement>): boolean => {
    args.pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (args.pointersRef.current.size !== 2) return false;
    args.cancelLongPress();
    args.stopEdgeScroll();
    args.clearDragPending();
    const drag = args.dragRef.current;
    if (drag && drag.dragIds.length > 0) {
      args.setOverrides((prev) => {
        const next = { ...prev };
        for (const id of drag.dragIds) delete next[id];
        return next;
      });
    }
    args.dragRef.current = null;
    args.setDraggingId(null);
    args.setPanning(false);
    args.setMarquee(null);
    args.setSnapGuides(EMPTY_SNAP_GUIDES);
    args.flushViewport();
    const [a, b] = [...args.pointersRef.current.values()];
    if (a && b) {
      args.pinchRef.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        startViewport: args.viewportRef.current ?? args.viewport,
      };
    }
    return true;
  };
}

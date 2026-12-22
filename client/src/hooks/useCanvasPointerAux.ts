// Pointer aux hooks: touch long-press menu
import type { MenuKey } from "./useCanvasUiState";
import type { ContextMenuState, AddNodeFn, UpdateNodeMutation, BatchUpdateNodesMutation, SetSelectedId, SetIdState, SetBoolState, Setter, BoardChromeProps } from "../lib/app-shared";
import { edgeScrollSpeed, smoothVelocity } from "../lib/layout-smart";
import type { CanvasNode, SnapGuides, Viewport, NodeMap } from "../lib/types";
import type { LockedGuide } from "../lib/canvas-groups";
import type { UseMutationResult } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, type Dispatch, type PointerEvent as ReactPointerEvent, type RefObject, type SetStateAction } from "react";

/** In-flight pointer drag shared by the canvas pointer hooks. */
export interface CanvasDrag {
  type: "pan" | "node" | "resize" | "marquee";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startViewport: Viewport;
  nodeId?: number;
  startNode?: { x: number; y: number; w: number; h: number };
  /** Every card moving with this drag (multi-select / frame group). */
  dragIds: number[];
  startPositions: Record<number, { x: number; y: number; w: number; h: number }>;
  baseSelection: number[];
  additive: boolean;
  moved: boolean;
  lastClientX: number;
  lastClientY: number;
  lastMoveAt: number;
  velX: number;
  velY: number;
  /** World offset accumulated by edge auto-scroll while dragging. */
  autoDx: number;
  autoDy: number;
  /** Pan started via hand tool / space / middle button: a click
   *  without movement must not deselect (Figma hand behaviour). */
  viaHand?: boolean;
  gap?: number; // preferred snap gap, read once at drag start (#615)
}

/** Props of useCanvasPointer. */
export interface CanvasPointerProps extends BoardChromeProps {
  addNode: AddNodeFn;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  batchUpdateNodes: BatchUpdateNodesMutation;
  cancelViewportAnim: () => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  closeMenus: (except?: MenuKey | undefined) => void;
  connectFromId: number | null;
  createEdge: UseMutationResult<{ id: number; }, Error, { boardId: number; fromId: number; toId: number; label?: string | undefined; }, unknown>;
  handToolRef: RefObject<boolean>;
  lockedGuides: LockedGuide[];
  nodeById: NodeMap;
  overrides: Record<number, { x: number; y: number; w: number; h: number; }>;
  readOnly: boolean;
  selectedIds: number[];
  setConnectFromId: SetIdState;
  setContextMenu: Setter<ContextMenuState | null>;
  setDraggingId: SetIdState;
  setLayoutAnimating: SetBoolState;
  setMarquee: Dispatch<SetStateAction<{ x1: number; y1: number; x2: number; y2: number; } | null>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setPanning: SetBoolState;
  setPointerWorld: Dispatch<SetStateAction<{ x: number; y: number; } | null>>;
  setSelectedEdgeId: SetIdState;
  setSelectedIdState: SetIdState;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setSnapGuides: Setter<SnapGuides>;
  setTextToolArmed: SetBoolState;
  setViewport: Setter<Viewport>;
  spaceDownRef: RefObject<boolean>;
  textToolArmed: boolean;
  updateNode: UpdateNodeMutation;
  viewport: Viewport;
  viewportAnimRef: RefObject<number | null>;
  viewportRef: RefObject<Viewport>;
}

export function useLongPressMenu(args: {
  dragRef: RefObject<CanvasDrag | null>;
  readOnly: boolean;
  screenToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  selectedIds: number[];
  setContextMenu: Setter<ContextMenuState | null>;
  setDraggingId: SetIdState;
  setMarquee: Dispatch<
    SetStateAction<{ x1: number; y1: number; x2: number; y2: number } | null>
  >;
  setPanning: SetBoolState;
  setSelectedEdgeId: SetIdState;
  setSelectedId: SetSelectedId;
  setSelectedIdState: SetIdState;
}) {
  const {
    dragRef, readOnly, screenToWorld, selectedIds, setContextMenu,
    setDraggingId, setMarquee, setPanning, setSelectedEdgeId,
    setSelectedId, setSelectedIdState,
  } = args;
  const longPressRef = useRef<{ timer: number; x: number; y: number; fired: boolean; } | null>(null);

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  }, []);

  // Long-press (touch) opens the same menu as right-click, on cards
  // and on blank canvas. Movement or a second finger cancels it.
  const startLongPress = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode | null,
  ) => {
    if (e.pointerType !== "touch" || readOnly) return;
    cancelLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const timer = window.setTimeout(() => {
      const lp = longPressRef.current;
      if (!lp) return;
      lp.fired = true;
      dragRef.current = null;
      setPanning(false);
      setDraggingId(null);
      setMarquee(null);
      try {
        navigator.vibrate?.(12);
      } catch {
        /* ignore */
      }
      const w = screenToWorld(startX, startY);
      if (node) {
        if (!selectedIds.includes(node.id)) setSelectedId(node.id);
        else setSelectedIdState(node.id);
        setSelectedEdgeId(null);
      }
      setContextMenu({
        x: startX,
        y: startY,
        worldX: w.x,
        worldY: w.y,
        nodeId: node?.id ?? null,
        edgeId: null,
        createOnly: false,
      });
    }, 550);
    longPressRef.current = { timer, x: startX, y: startY, fired: false };
  };

  return { longPressRef, cancelLongPress, startLongPress };
}

export function useEdgeAutoScroll(args: {
  dragRef: RefObject<CanvasDrag | null>;
  canvasRef: RefObject<HTMLDivElement | null>;
  setViewport: Setter<Viewport>;
  applyNodeDrag: (clientX: number, clientY: number) => void;
}) {
  const { dragRef, canvasRef, setViewport, applyNodeDrag } = args;
  const edgeScrollRef = useRef<number | null>(null);

  // so cards can be carried further than one screen on a phone. requestAnimationFrame + eased target speed +
  // to a stop instead of lurching.
  const edgeVelRef = useRef({ vx: 0, vy: 0, last: 0 });
  const stopEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) {
      window.cancelAnimationFrame(edgeScrollRef.current);
      edgeScrollRef.current = null;
    }
    edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
  }, []);
  const ensureEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) return;
    edgeVelRef.current = { vx: 0, vy: 0, last: performance.now() };
    const tick = (now: number) => {
      const drag = dragRef.current;
      const el = canvasRef.current;
      if (!drag || drag.type !== "node" || !el) {
        edgeScrollRef.current = null;
        edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
        return;
      }
      const dt = Math.min(50, Math.max(1, now - edgeVelRef.current.last));
      edgeVelRef.current.last = now;
      const rect = el.getBoundingClientRect();
      const marginX = 56;
      const marginTop = 88;
      const marginBottom = 112;
      const cx = drag.lastClientX;
      const cy = drag.lastClientY;
      let targetX = 0;
      let targetY = 0;
      if (cx < rect.left + marginX)
        targetX = -edgeScrollSpeed(rect.left + marginX - cx, marginX, 18);
      else if (cx > rect.right - marginX)
        targetX = edgeScrollSpeed(cx - (rect.right - marginX), marginX, 18);
      if (cy < rect.top + marginTop)
        targetY = -edgeScrollSpeed(rect.top + marginTop - cy, marginTop, 18);
      else if (cy > rect.bottom - marginBottom)
        targetY = edgeScrollSpeed(cy - (rect.bottom - marginBottom), marginBottom, 18);
      const vel = edgeVelRef.current;
      vel.vx = smoothVelocity(vel.vx, targetX, dt);
      vel.vy = smoothVelocity(vel.vy, targetY, dt);
      // Speeds are px per 60fps frame; scale by real frame time.
      const stepX = (vel.vx * dt) / 16.7;
      const stepY = (vel.vy * dt) / 16.7;
      if (Math.abs(stepX) > 0.01 || Math.abs(stepY) > 0.01) {
        const k = drag.startViewport.k;
        drag.autoDx += stepX / k;
        drag.autoDy += stepY / k;
        drag.moved = true;
        setViewport((v) => ({ ...v, x: v.x - stepX, y: v.y - stepY }));
        applyNodeDrag(cx, cy);
      }
      edgeScrollRef.current = window.requestAnimationFrame(tick);
    };
    edgeScrollRef.current = window.requestAnimationFrame(tick);
  }, [applyNodeDrag]);
  useEffect(() => stopEdgeScroll, [stopEdgeScroll]);

  return { stopEdgeScroll, ensureEdgeScroll };
}

/** Pan-drag record factory. */
export function makePanDrag(args: {
  pointerId: number;
  clientX: number;
  clientY: number;
  viaHand: boolean;
  startViewport: Viewport;
  baseSelection: number[];
}): CanvasDrag {
  return {
    type: "pan",
    viaHand: args.viaHand,
    pointerId: args.pointerId,
    startClientX: args.clientX,
    startClientY: args.clientY,
    startViewport: args.startViewport,
    dragIds: [],
    startPositions: {},
    baseSelection: args.baseSelection,
    additive: false,
    moved: false,
    lastClientX: args.clientX,
    lastClientY: args.clientY,
    lastMoveAt: performance.now(),
    velX: 0,
    velY: 0,
    autoDx: 0,
    autoDy: 0,
  };
}
/** Capture on the canvas; old WebViews throw on released pointers. */
export function capturePointer(el: HTMLElement | null, id: number) {
  try { el?.setPointerCapture(id); } catch { /* released */ } }

/** Escape/pointercancel plan (v1.6.92): [clearConnect,
 *  restoreViewport, overrideIds, selection] to roll back, null
 *  when idle (Escape then closes panels). Node/resize clear
 *  drag overrides, pan/node restore viewport, marquee restores
 *  pre-drag selection, armed connect just disarms. */
export type GestureCancelPlan = [boolean, boolean, number[], number[] | null];
export function gestureCancelPlan(
  drag: Pick<CanvasDrag, "type" | "dragIds" | "baseSelection"> | null,
  connectArmed: boolean,
  pinching = false,
): GestureCancelPlan | null {
  if (pinching) return [false, true, [], null];
  if (!drag) return connectArmed ? [true, false, [], null] : null;
  return [
    false,
    drag.type === "pan" || drag.type === "node",
    drag.dragIds,
    drag.type === "marquee" ? drag.baseSelection : null,
  ];
}

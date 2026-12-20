// Pointer aux hooks (v1.3.9 review split): touch long-press menu
// and edge auto-scroll, split verbatim out of useCanvasPointer.ts
// so every source file stays under the 700-line cap. Both share the
// main hook's drag ref; behaviour unchanged.
import type { MenuKey } from "./useCanvasUiState";
import { type ContextMenuState } from "../lib/app-shared";
import { edgeScrollSpeed, smoothVelocity } from "../lib/layout-smart";
import { type CanvasNode, type SnapGuides, type Viewport } from "../lib/types";
import { type LockedGuide } from "../lib/canvas-groups";
import { type UseMutationResult } from "@tanstack/react-query";
import {
useCallback,
useEffect,
useRef,
type Dispatch,
type PointerEvent as ReactPointerEvent,
type RefObject,
type SetStateAction,
} from "react";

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
}

/** Props of useCanvasPointer (v1.4.0: moved here so the main
 *  hook file stays under the 600-line cap). */
export interface CanvasPointerProps {
  activeBoardId: number | null;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  cancelViewportAnim: () => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  closeMenus: (except?: MenuKey | undefined) => void;
  connectFromId: number | null;
  createEdge: UseMutationResult<{ id: number; }, Error, { boardId: number; fromId: number; toId: number; label?: string | undefined; }, unknown>;
  handToolRef: RefObject<boolean>;
  lockedGuides: LockedGuide[];
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  overrides: Record<number, { x: number; y: number; w: number; h: number; }>;
  readOnly: boolean;
  selectedIds: number[];
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setDraggingId: Dispatch<SetStateAction<number | null>>;
  setLayoutAnimating: Dispatch<SetStateAction<boolean>>;
  setMarquee: Dispatch<SetStateAction<{ x1: number; y1: number; x2: number; y2: number; } | null>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setPanning: Dispatch<SetStateAction<boolean>>;
  setPointerWorld: Dispatch<SetStateAction<{ x: number; y: number; } | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelectedIdState: Dispatch<SetStateAction<number | null>>;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setSnapGuides: Dispatch<SetStateAction<SnapGuides>>;
  setTextToolArmed: Dispatch<SetStateAction<boolean>>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  spaceDownRef: RefObject<boolean>;
  textToolArmed: boolean;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
  viewport: Viewport;
  viewportAnimRef: RefObject<number | null>;
  viewportRef: RefObject<Viewport>;
}

export function useLongPressMenu(args: {
  dragRef: RefObject<CanvasDrag | null>;
  readOnly: boolean;
  screenToWorld: (clientX: number, clientY: number) => { x: number; y: number };
  selectedIds: number[];
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setDraggingId: Dispatch<SetStateAction<number | null>>;
  setMarquee: Dispatch<
    SetStateAction<{ x1: number; y1: number; x2: number; y2: number } | null>
  >;
  setPanning: Dispatch<SetStateAction<boolean>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelectedIdState: Dispatch<SetStateAction<number | null>>;
}) {
  const {
    dragRef, readOnly, screenToWorld, selectedIds, setContextMenu,
    setDraggingId, setMarquee, setPanning, setSelectedEdgeId,
    setSelectedId, setSelectedIdState,
  } = args;
  const longPressRef = useRef<{
    timer: number;
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);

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
  setViewport: Dispatch<SetStateAction<Viewport>>;
  applyNodeDrag: (clientX: number, clientY: number) => void;
}) {
  const { dragRef, canvasRef, setViewport, applyNodeDrag } = args;
  const edgeScrollRef = useRef<number | null>(null);

  // so cards can be carried further than one screen on a phone.
  // requestAnimationFrame + eased target speed + velocity smoothing:
  // entering the edge zone starts gentle, pushing deeper goes faster,
  // leaving the zone glides to a stop instead of lurching.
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

/** Pan-drag record factory (v1.4.0 split from useCanvasPointer). */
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

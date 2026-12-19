// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ContextMenuState } from "../lib/app-shared";
import { clamp, edgeScrollSpeed, smoothVelocity, snapGapCandidates } from "../lib/core";
import { preferredGap, recordGapUse } from "../lib/prefs";
import { prefersReducedMotion } from "../lib/motion";
import { isLayerLocked, frameMembers } from "../lib/node-utils";
import { measureTextHeight, textStyleOf } from "../lib/text-style";
import { expandSelectionToGroups, groupIdOf, type LockedGuide } from "../lib/canvas-groups";
import { EMPTY_SNAP_GUIDES, type CanvasNode, type SnapGuides, type Viewport } from "../lib/types";
import { type UseMutationResult } from "@tanstack/react-query";
import { useRef, useCallback, useEffect, type PointerEvent as ReactPointerEvent, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useCanvasPointer(props: {
  activeBoardId: number | null;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  cancelViewportAnim: () => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  closeMenus: (except?: string | undefined) => void;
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
}) {
  const {
    activeBoardId, addNode, animateViewport, batchUpdateNodes, cancelViewportAnim, canvasRef,
    closeMenus, connectFromId, createEdge, handToolRef, lockedGuides, nodeById, nodes,
    overrides, readOnly, selectedIds, setConnectFromId, setContextMenu, setDraggingId,
    setLayoutAnimating, setMarquee, setOverrides, setPanning, setPointerWorld, setSelectedEdgeId,
    setSelectedId, setSelectedIdState, setSelection, setSnapGuides, setTextToolArmed, setViewport,
    showNotice, spaceDownRef, textToolArmed, updateNode, viewport, viewportAnimRef,
    viewportRef,
  } = props;
  // ---- pointer interaction: pan / drag node / resize / pinch ----
  const dragRef = useRef<{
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
  } | null>(null);
  const longPressRef = useRef<{
    timer: number;
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);
  const edgeScrollRef = useRef<number | null>(null);
  // Last spacing-snap label recorded into gap memory, so one drag
  // holding a snap records the gap once, not per pointer move.
  const recordedSnapRef = useRef<string | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    dist: number;
    mid: { x: number; y: number };
    startViewport: Viewport;
  } | null>(null);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const sx = clientX - (rect?.left ?? 0);
      const sy = clientY - (rect?.top ?? 0);
      return {
        x: (sx - viewport.x) / viewport.k,
        y: (sy - viewport.y) / viewport.k,
        sx,
        sy,
      };
    },
    [viewport],
  );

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

  const startPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    setPanning(true);
    dragRef.current = {
      type: "pan",
      viaHand:
        handToolRef.current || spaceDownRef.current || e.button === 1,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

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

  const applyNodeDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag || drag.type !== "node") return;
      const k = drag.startViewport.k;
      const snapped = snapDelta(
        drag,
        (clientX - drag.startClientX) / k + drag.autoDx,
        (clientY - drag.startClientY) / k + drag.autoDy,
      );
      setSnapGuides({
        x: snapped.guideX, y: snapped.guideY,
        labelX: snapped.labelX, labelY: snapped.labelY,
        atX: snapped.atX, atY: snapped.atY, measures: snapped.measures,
      });
      // Spacing memory: a held 间距 snap teaches the preferred gap.
      const snapLabel = [snapped.labelX, snapped.labelY].find((l) =>
        l?.startsWith("间距 "),
      );
      if (snapLabel && snapLabel !== recordedSnapRef.current) {
        recordedSnapRef.current = snapLabel;
        recordGapUse(Number(snapLabel.slice(3)));
      } else if (!snapLabel) {
        recordedSnapRef.current = null;
      }
      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of drag.dragIds) {
          const start = drag.startPositions[id];
          if (!start) continue;
          next[id] = {
            x: Math.round(start.x + snapped.dx),
            y: Math.round(start.y + snapped.dy),
            w: start.w,
            h: start.h,
          };
        }
        return next;
      });
    },
    // snapDelta reads current nodes; recreated each render is fine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes],
  );

  // Dragging a card against the screen edge auto-scrolls the canvas,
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

  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button === 2) return; // context menu
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    setContextMenu(null);
    closeMenus();
    cancelViewportAnim();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      cancelLongPress();
      stopEdgeScroll();
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        pinchRef.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          startViewport: viewport,
        };
      }
      dragRef.current = null;
      setPanning(false);
      setMarquee(null);
      return;
    }
    // Figma-style: mouse drag on blank = marquee select; hand tool /
    // space / middle button / touch drag = pan. Shift adds to selection.
    const wantPan =
      readOnly ||
      handToolRef.current ||
      spaceDownRef.current ||
      e.button === 1 ||
      e.pointerType === "touch" ||
      e.pointerType === "pen";
    if (wantPan) {
      startPan(e);
      startLongPress(e, null);
      return;
    }
    const w = screenToWorld(e.clientX, e.clientY);
    dragRef.current = {
      type: "marquee",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: e.shiftKey ? selectedIds : [],
      additive: e.shiftKey,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y });
  };

  const onNodePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    if (e.pointerType === "mouse" && e.button === 2) return;
    e.stopPropagation();
    setContextMenu(null);
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    if (readOnly) {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      startLongPress(e, node);
      return;
    }
    if (connectFromId != null && connectFromId !== node.id) {
      if (activeBoardId != null) {
        createEdge.mutate({
          boardId: activeBoardId,
          fromId: connectFromId,
          toId: node.id,
        });
      }
      setConnectFromId(null);
      setSelectedId(node.id);
      return;
    }
    // Shift/Cmd-click toggles membership in the multi-selection.
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (selectedIds.includes(node.id)) {
        setSelection(selectedIds.filter((id) => id !== node.id));
        return;
      }
      setSelection([...selectedIds, node.id], node.id);
    } else if (!selectedIds.includes(node.id)) {
      // 编组： clicking one member selects the whole group.
      if (groupIdOf(node)) {
        setSelection(expandSelectionToGroups(nodes, [node.id]), node.id);
      } else {
        setSelectedId(node.id);
      }
    } else {
      setSelectedIdState(node.id);
    }
    setSelectedEdgeId(null);
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，点顶栏锁图标解锁");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already released */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Drag set: the whole multi-selection, plus frame members (locked layers stay).
    const baseIds =
      selectedIds.includes(node.id) || e.shiftKey || e.metaKey || e.ctrlKey
        ? [...new Set([...selectedIds, node.id])]
        : [node.id];
    const dragIdSet = new Set(expandSelectionToGroups(nodes, baseIds));
    for (const id of baseIds) {
      const n = nodeById.get(id);
      if (n?.kind === "frame") {
        for (const m of frameMembers(n, nodes)) dragIdSet.add(m.id);
      }
    }
    const dragIds = [...dragIdSet].filter((id) => {
      const n = nodeById.get(id);
      return n != null && !isLayerLocked(n);
    });
    const startPositions: Record<
      number,
      { x: number; y: number; w: number; h: number }
    > = {};
    for (const id of dragIds) {
      const n = nodeById.get(id);
      if (n) startPositions[id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
    dragRef.current = {
      type: "node",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds,
      startPositions,
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    startLongPress(e, node);
    // No auto bring-to-front: layer order is explicit (top bar /
    // layer list), like Figma — clicking must not reshuffle z.
  };

  const onResizePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    e.stopPropagation();
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，先解锁再调整大小");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragRef.current = {
      type: "resize",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds: [node.id],
      startPositions: {
        [node.id]: { x: node.x, y: node.y, w: node.w, h: node.h },
      },
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

  /** Alignment + spacing snapping: adjust a drag delta so moving
   *  edges/centres line up with other cards, or the gap to a neighbour
   *  lands on a common spacing (8/16/24/32/40/48/64). Returns guide
   *  lines with labels plus live gap measurements to nearest
   *  neighbours, Figma-style. */
  const snapDelta = (
    drag: NonNullable<typeof dragRef.current>,
    rawDx: number,
    rawDy: number,
  ): {
    dx: number; dy: number;
    guideX: number | null; guideY: number | null;
    labelX: string | null; labelY: string | null;
    atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  } => {
    const positions = Object.values(drag.startPositions);
    const empty: {
      dx: number; dy: number; guideX: number | null; guideY: number | null;
      labelX: string | null; labelY: string | null; atX: number; atY: number;
      measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
    } = {
      dx: rawDx, dy: rawDy, guideX: null, guideY: null,
      labelX: null, labelY: null, atX: 0, atY: 0, measures: [],
    };
    if (positions.length === 0) return empty;
    const minX = Math.min(...positions.map((p) => p.x)) + rawDx;
    const maxX = Math.max(...positions.map((p) => p.x + p.w)) + rawDx;
    const minY = Math.min(...positions.map((p) => p.y)) + rawDy;
    const maxY = Math.max(...positions.map((p) => p.y + p.h)) + rawDy;
    const anchorsX = [minX, (minX + maxX) / 2, maxX];
    const anchorsY = [minY, (minY + maxY) / 2, maxY];
    const threshold = 8 / drag.startViewport.k;
    const dragSet = new Set(drag.dragIds);
    const best: {
      x: { adjust: number; guide: number; label: string; bias: number } | null;
      y: { adjust: number; guide: number; label: string; bias: number } | null;
    } = { x: null, y: null };
    // The remembered gap competes with a head start (bias < 1), so
    // near-ties land on the spacing this user actually uses.
    const gapCandidates = snapGapCandidates(preferredGap());
    const remembered = gapCandidates[0];
    const considerX = (adjust: number, guide: number, label: string, bias = 1) => {
      if (
        Math.abs(adjust) <= threshold &&
        (!best.x || Math.abs(adjust) * bias < Math.abs(best.x.adjust) * best.x.bias)
      ) {
        best.x = { adjust, guide, label, bias };
      }
    };
    const considerY = (adjust: number, guide: number, label: string, bias = 1) => {
      if (
        Math.abs(adjust) <= threshold &&
        (!best.y || Math.abs(adjust) * bias < Math.abs(best.y.adjust) * best.y.bias)
      ) {
        best.y = { adjust, guide, label, bias };
      }
    };
    // Locked reference guides （参考线锁定） snap with priority
    // (bias < 1 wins near-ties against card alignment).
    for (const guide of lockedGuides) {
      if (guide.axis === "x") {
        for (const anchor of anchorsX) {
          considerX(guide.pos - anchor, guide.pos, "锁定参考线", 0.5);
        }
      } else {
        for (const anchor of anchorsY) {
          considerY(guide.pos - anchor, guide.pos, "锁定参考线", 0.5);
        }
      }
    }
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
        for (const anchor of anchorsX) considerX(cand - anchor, cand, "对齐");
      }
      for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
        for (const anchor of anchorsY) considerY(cand - anchor, cand, "对齐");
      }
      // Spacing snap: neighbour on the same row/column band.
      const rowOverlap = o.y < maxY && o.y + o.h > minY;
      const colOverlap = o.x < maxX && o.x + o.w > minX;
      if (rowOverlap) {
        for (const gap of gapCandidates) {
          const bias = gap === remembered ? 0.7 : 1;
          considerX(o.x + o.w + gap - minX, o.x + o.w, `间距 ${gap}`, bias);
          considerX(o.x - gap - maxX, o.x, `间距 ${gap}`, bias);
        }
      }
      if (colOverlap) {
        for (const gap of gapCandidates) {
          const bias = gap === remembered ? 0.7 : 1;
          considerY(o.y + o.h + gap - minY, o.y + o.h, `间距 ${gap}`, bias);
          considerY(o.y - gap - maxY, o.y, `间距 ${gap}`, bias);
        }
      }
    }
    const dx = rawDx + (best.x?.adjust ?? 0);
    const dy = rawDy + (best.y?.adjust ?? 0);
    const bx1 = minX + (best.x?.adjust ?? 0);
    const bx2 = maxX + (best.x?.adjust ?? 0);
    const by1 = minY + (best.y?.adjust ?? 0);
    const by2 = maxY + (best.y?.adjust ?? 0);
    // Live gap measurements to the nearest neighbour on each side.
    const measures: typeof empty.measures = [];
    const near: {
      left: { gap: number; edge: number; midY: number } | null;
      right: { gap: number; edge: number; midY: number } | null;
      top: { gap: number; edge: number; midX: number } | null;
      bottom: { gap: number; edge: number; midX: number } | null;
    } = { left: null, right: null, top: null, bottom: null };
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      const rowOverlap = o.y < by2 && o.y + o.h > by1;
      const colOverlap = o.x < bx2 && o.x + o.w > bx1;
      if (rowOverlap) {
        const midY = (Math.max(o.y, by1) + Math.min(o.y + o.h, by2)) / 2;
        const gapL = bx1 - (o.x + o.w);
        if (gapL >= 0 && gapL < 480 && (!near.left || gapL < near.left.gap)) near.left = { gap: gapL, edge: o.x + o.w, midY };
        const gapR = o.x - bx2;
        if (gapR >= 0 && gapR < 480 && (!near.right || gapR < near.right.gap)) near.right = { gap: gapR, edge: o.x, midY };
      }
      if (colOverlap) {
        const midX = (Math.max(o.x, bx1) + Math.min(o.x + o.w, bx2)) / 2;
        const gapT = by1 - (o.y + o.h);
        if (gapT >= 0 && gapT < 480 && (!near.top || gapT < near.top.gap)) near.top = { gap: gapT, edge: o.y + o.h, midX };
        const gapB = o.y - by2;
        if (gapB >= 0 && gapB < 480 && (!near.bottom || gapB < near.bottom.gap)) near.bottom = { gap: gapB, edge: o.y, midX };
      }
    }
    const { left, right, top, bottom } = near;
    if (left && left.gap > 0.5) measures.push({ x1: left.edge, y1: left.midY, x2: bx1, y2: left.midY, label: `${Math.round(left.gap)}`, vertical: false });
    if (right && right.gap > 0.5) measures.push({ x1: bx2, y1: right.midY, x2: right.edge, y2: right.midY, label: `${Math.round(right.gap)}`, vertical: false });
    if (top && top.gap > 0.5) measures.push({ x1: top.midX, y1: top.edge, x2: top.midX, y2: by1, label: `${Math.round(top.gap)}`, vertical: true });
    if (bottom && bottom.gap > 0.5) measures.push({ x1: bottom.midX, y1: by2, x2: bottom.midX, y2: bottom.edge, label: `${Math.round(bottom.gap)}`, vertical: true });
    return {
      dx, dy,
      guideX: best.x?.guide ?? null,
      guideY: best.y?.guide ?? null,
      labelX: best.x?.label ?? null,
      labelY: best.y?.label ?? null,
      atX: (bx1 + bx2) / 2,
      atY: (by1 + by2) / 2,
      measures,
    };
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (connectFromId != null) {
      const rect = canvasRef.current?.getBoundingClientRect();
      setPointerWorld({
        x: (e.clientX - (rect?.left ?? 0) - viewport.x) / viewport.k,
        y: (e.clientY - (rect?.top ?? 0) - viewport.y) / viewport.k,
      });
    }
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const rect = canvasRef.current?.getBoundingClientRect();
        const midX = (a.x + b.x) / 2 - (rect?.left ?? 0);
        const midY = (a.y + b.y) / 2 - (rect?.top ?? 0);
        const start = pinchRef.current.startViewport;
        const startMidX = pinchRef.current.mid.x - (rect?.left ?? 0);
        const startMidY = pinchRef.current.mid.y - (rect?.top ?? 0);
        const k = clamp(
          start.k * (dist / Math.max(1, pinchRef.current.dist)),
          0.12,
          2.5,
        );
        const wx = (startMidX - start.x) / start.k;
        const wy = (startMidY - start.y) / start.k;
        setViewport({ k, x: midX - wx * k, y: midY - wy * k });
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (
      longPressRef.current &&
      Math.hypot(
        e.clientX - longPressRef.current.x,
        e.clientY - longPressRef.current.y,
      ) > 12
    ) {
      cancelLongPress();
    }
    const now = performance.now();
    const dt = now - drag.lastMoveAt;
    if (dt > 0) {
      const vx = (e.clientX - drag.lastClientX) / dt;
      const vy = (e.clientY - drag.lastClientY) / dt;
      drag.velX = drag.velX * 0.7 + vx * 0.3;
      drag.velY = drag.velY * 0.7 + vy * 0.3;
      drag.lastClientX = e.clientX;
      drag.lastClientY = e.clientY;
      drag.lastMoveAt = now;
    }
    if (drag.type === "pan") {
      setViewport({
        ...drag.startViewport,
        x: drag.startViewport.x + dx,
        y: drag.startViewport.y + dy,
      });
    } else if (drag.type === "marquee") {
      const rect = canvasRef.current?.getBoundingClientRect();
      const startWorld = {
        x: (drag.startClientX - (rect?.left ?? 0) - drag.startViewport.x) /
          drag.startViewport.k,
        y: (drag.startClientY - (rect?.top ?? 0) - drag.startViewport.y) /
          drag.startViewport.k,
      };
      const cur = screenToWorld(e.clientX, e.clientY);
      const box = { x1: startWorld.x, y1: startWorld.y, x2: cur.x, y2: cur.y };
      setMarquee(box);
      const minX = Math.min(box.x1, box.x2);
      const maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2);
      const maxY = Math.max(box.y1, box.y2);
      const hit = nodes
        .filter(
          (n) =>
            n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + n.h > minY,
        )
        .map((n) => n.id);
      setSelection([...drag.baseSelection, ...hit]);
    } else if (drag.type === "node") {
      applyNodeDrag(e.clientX, e.clientY);
      ensureEdgeScroll();
    } else if (drag.type === "resize" && drag.nodeId != null && drag.startNode) {
      const k = drag.startViewport.k;
      const node = nodeById.get(drag.nodeId);
      const maxW = node?.kind === "frame" ? 3000 : 900;
      const maxH = node?.kind === "frame" ? 3000 : 1100;
      const minW = node?.kind === "text" || node?.kind === "shape" ? 48 : 170;
      const minH = node?.kind === "text" || node?.kind === "shape" ? 32 : 130;
      let w = clamp(drag.startNode.w + dx / k, minW, maxW);
      let h =
        node?.kind === "text"
          ? measureTextHeight(
              node.data.text ?? "",
              w,
              textStyleOf(node.data),
            )
          : clamp(drag.startNode.h + dy / k, minH, maxH);
      // Snap the right/bottom edges to neighbouring cards.
      const threshold = 8 / k;
      let guideX: number | null = null;
      let guideY: number | null = null;
      for (const o of nodes) {
        if (o.id === drag.nodeId) continue;
        for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
          if (Math.abs(drag.startNode.x + w - cand) <= threshold) {
            w = cand - drag.startNode.x;
            guideX = cand;
          }
        }
        for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
          if (Math.abs(drag.startNode.y + h - cand) <= threshold) {
            h = cand - drag.startNode.y;
            guideY = cand;
          }
        }
      }
      setSnapGuides({
        x: guideX, y: guideY,
        labelX: guideX != null ? "对齐" : null,
        labelY: guideY != null ? "对齐" : null,
        atX: drag.startNode.x + w, atY: drag.startNode.y + h, measures: [],
      });
      setOverrides((prev) => ({
        ...prev,
        [drag.nodeId as number]: {
          x: drag.startNode!.x,
          y: drag.startNode!.y,
          w: Math.round(clamp(w, minW, maxW)),
          h: Math.round(clamp(h, minH, maxH)),
        },
      }));
    }
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    stopEdgeScroll();
    if (longPressRef.current?.fired) {
      setPanning(false);
      cancelLongPress();
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) setDraggingId(null);
      return;
    }
    cancelLongPress();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) setDraggingId(null);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setPanning(false);
    setSnapGuides(EMPTY_SNAP_GUIDES);
    if (drag.type === "marquee") {
      setMarquee(null);
      if (!drag.moved && !drag.additive) {
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
      }
      return;
    }
    if (drag.type === "pan" && !drag.moved && !drag.viaHand) {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    }
    if (
      drag.type === "pan" &&
      drag.moved &&
      !prefersReducedMotion() &&
      performance.now() - drag.lastMoveAt < 90
    ) {
      let vx = clamp(drag.velX, -2.2, 2.2);
      let vy = clamp(drag.velY, -2.2, 2.2);
      if (Math.hypot(vx, vy) > 0.25) {
        let last = performance.now();
        const step = () => {
          const now = performance.now();
          const dt = Math.min(50, now - last);
          last = now;
          const decay = Math.exp(-dt / 190);
          vx *= decay;
          vy *= decay;
          setViewport((v) => ({ ...v, x: v.x + vx * dt, y: v.y + vy * dt }));
          if (Math.hypot(vx, vy) <= 0.02) cancelViewportAnim();
        };
        viewportAnimRef.current = window.setInterval(step, 16);
      }
    }
    if ((drag.type === "node" || drag.type === "resize") && drag.moved) {
      const updates = drag.dragIds.flatMap((id) => {
        const o = overrides[id];
        return o ? [{ id, x: o.x, y: o.y, w: o.w, h: o.h }] : [];
      });
      if (updates.length === 1 && updates[0]) {
        updateNode.mutate(updates[0]);
      } else if (updates.length > 1) {
        batchUpdateNodes.mutate({ updates });
      }
    }
  };

  return { screenToWorld, zoomStep, onCanvasPointerDown, onNodePointerDown, onResizePointerDown, onCanvasPointerMove, endPointer };
}

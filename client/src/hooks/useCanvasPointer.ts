// Canvas pointer interaction (see docs/COMPONENTS.md).
import { clamp } from "../lib/primitives";
import { snapDelta } from "../lib/canvas-snap";
import { useCanvasZoom } from "./useCanvasZoom";
import { type CanvasDrag, type CanvasPointerProps, gestureCancelPlan, makePanDrag, useEdgeAutoScroll, useLongPressMenu } from "./useCanvasPointerAux";
import { type LastTap, isSecondPress } from "../lib/pointer-press";
import { capturePointer } from "../lib/compat";
import { useCoalescedDragMove } from "./useCoalescedDragMove";
import { makePinchRegister } from "./usePinchRegister";
import { preferredGap, recordGapUse } from "../lib/prefs";
import { prefersReducedMotion } from "../lib/motion";
import { isLayerLocked, frameMembersById } from "../lib/node-utils";
import { measureTextHeight, textStyleOf } from "../lib/text-style";
import { expandSelectionToGroups, groupIdOf } from "../lib/canvas-groups";
import { EMPTY_SNAP_GUIDES, type CanvasNode, type Viewport } from "../lib/types";
import { useRef, useCallback, type PointerEvent as ReactPointerEvent } from "react";

export function useCanvasPointer(props: CanvasPointerProps) {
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
  const dragRef = useRef<CanvasDrag | null>(null);
  const lastTapRef = useRef<LastTap | null>(null);
  // Last snap label recorded; one drag records a gap once.
  const recordedSnapRef = useRef<string | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  // Capture to the pressed element, never the canvas ancestor
  // (capture retargets dblclick; v1.7.12). Move/up bubble up.
  const cap = (e: ReactPointerEvent<HTMLDivElement>) => capturePointer(e.currentTarget, e.pointerId);
  const track = (e: ReactPointerEvent<HTMLDivElement>) => pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // Double-click second press: capture + track only, no gesture.
  const secondPress = (e: ReactPointerEvent<HTMLDivElement>, nodeId: number | null) => {
    if (!isSecondPress(e, lastTapRef.current, nodeId, performance.now())) return false;
    lastTapRef.current = { t: performance.now(), x: e.clientX, y: e.clientY, nodeId };
    cap(e); track(e);
    return true;
  };
  const pinchRef = useRef<{ dist: number; mid: { x: number; y: number }; startViewport: Viewport; } | null>(null);
  const pendingViewportRef = useRef<Viewport | null>(null);
  const viewportRafRef = useRef(0);
  const flushViewport = () => {
    if (viewportRafRef.current) window.cancelAnimationFrame(viewportRafRef.current);
    viewportRafRef.current = 0;
    const pending = pendingViewportRef.current;
    pendingViewportRef.current = null;
    if (pending) setViewport(pending);
  };
  const scheduleViewport = (next: Viewport) => {
    pendingViewportRef.current = next;
    if (!viewportRafRef.current)
      viewportRafRef.current = window.requestAnimationFrame(flushViewport);
  };
  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const sx = clientX - (rect?.left ?? 0);
    const sy = clientY - (rect?.top ?? 0);
    return { x: (sx - viewport.x) / viewport.k, y: (sy - viewport.y) / viewport.k, sx, sy };
  }, [viewport]);

  const { zoomStep } = useCanvasZoom({ animateViewport, cancelViewportAnim, canvasRef, setViewport, viewportRef, });

  const makeDrag = (type: CanvasDrag["type"], e: ReactPointerEvent<HTMLDivElement>,
    extra: Partial<CanvasDrag>): CanvasDrag => ({
    type, pointerId: e.pointerId, startClientX: e.clientX, startClientY: e.clientY,
    startViewport: viewport, dragIds: [], startPositions: {}, baseSelection: [],
    additive: false, moved: false, lastClientX: e.clientX, lastClientY: e.clientY,
    lastMoveAt: performance.now(), velX: 0, velY: 0, autoDx: 0, autoDy: 0, ...extra,
  });
  const startPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    setPanning(true);
    dragRef.current = makePanDrag({
      pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY,
      viaHand: handToolRef.current || spaceDownRef.current || e.button === 1,
      startViewport: viewport, baseSelection: selectedIds,
    });
  };

  const { longPressRef, cancelLongPress, startLongPress } = useLongPressMenu({
    dragRef, readOnly, screenToWorld, selectedIds, setContextMenu,
    setDraggingId, setMarquee, setPanning, setSelectedEdgeId,
    setSelectedId, setSelectedIdState,
  });

  const applyNodeDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag || drag.type !== "node") return null;
      const k = drag.startViewport.k;
      const snapped = snapDelta(nodes, lockedGuides, drag,
        (clientX - drag.startClientX) / k + drag.autoDx,
        (clientY - drag.startClientY) / k + drag.autoDy);
      setSnapGuides({ x: snapped.guideX, y: snapped.guideY,
        labelX: snapped.labelX, labelY: snapped.labelY,
        atX: snapped.atX, atY: snapped.atY, measures: snapped.measures });
      // Spacing memory: a held 间距 snap teaches the preferred gap.
      const snapLabel = [snapped.labelX, snapped.labelY].find((l) => l?.startsWith("间距 "),);
      if (snapLabel && snapLabel !== recordedSnapRef.current) {
        recordedSnapRef.current = snapLabel;
        recordGapUse(Number(snapLabel.slice(3)));
      } else if (!snapLabel) {
        recordedSnapRef.current = null;
      }
      const moved: Record<number, { x: number; y: number; w: number; h: number }> = {};
      for (const id of drag.dragIds) {
        const start = drag.startPositions[id];
        if (start) moved[id] = { x: Math.round(start.x + snapped.dx),
          y: Math.round(start.y + snapped.dy), w: start.w, h: start.h };
      }
      setOverrides((prev) => ({ ...prev, ...moved }));
      return moved;
    },
    [nodes, lockedGuides],
  );

  // One drag-move application, ≤once/frame, flushed on pointer-up; returns overrides for the commit.
  function applyDragMove(clientX: number, clientY: number) {
    const drag = dragRef.current;
    if (!drag) return null;
    const dx = clientX - drag.startClientX;
    const dy = clientY - drag.startClientY;
    if (drag.type === "marquee") {
      const rect = canvasRef.current?.getBoundingClientRect();
      const startWorld = {
        x: (drag.startClientX - (rect?.left ?? 0) - drag.startViewport.x) / drag.startViewport.k,
        y: (drag.startClientY - (rect?.top ?? 0) - drag.startViewport.y) / drag.startViewport.k,
      };
      const cur = screenToWorld(clientX, clientY);
      const box = { x1: startWorld.x, y1: startWorld.y, x2: cur.x, y2: cur.y };
      setMarquee(box);
      const minX = Math.min(box.x1, box.x2);
      const maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2);
      const maxY = Math.max(box.y1, box.y2);
      const hit = nodes .filter((n) => n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + n.h > minY,)
        .map((n) => n.id);
      setSelection([...drag.baseSelection, ...hit]);
    } else if (drag.type === "node") {
      return applyNodeDrag(clientX, clientY);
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
          ? measureTextHeight(node.data.text ?? "", w, textStyleOf(node.data),)
          : clamp(drag.startNode.h + dy / k, minH, maxH);
      // Snap the right/bottom edges to neighbouring cards.
      const threshold = 8 / k;
      let guideX: number | null = null;
      let guideY: number | null = null;
      const edgeX = drag.startNode.x + w;
      const edgeY = drag.startNode.y + h;
      for (const o of nodes) {
        if (o.id === drag.nodeId) continue;
        const nearX = o.x - threshold <= edgeX && edgeX <= o.x + o.w + threshold;
        const nearY = o.y - threshold <= edgeY && edgeY <= o.y + o.h + threshold;
        if (!nearX && !nearY) continue;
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
      setSnapGuides({ x: guideX, y: guideY,
        labelX: guideX != null ? "对齐" : null, labelY: guideY != null ? "对齐" : null,
        atX: drag.startNode.x + w, atY: drag.startNode.y + h, measures: [] });
      const resized = { [drag.nodeId as number]: { x: drag.startNode!.x,
        y: drag.startNode!.y, w: Math.round(clamp(w, minW, maxW)),
        h: Math.round(clamp(h, minH, maxH)) } };
      setOverrides((prev) => ({ ...prev, ...resized }));
      return resized;
    }
    return null;
  }

  const dragMove = useCoalescedDragMove((x, y) => applyDragMove(x, y));
  const { stopEdgeScroll, ensureEdgeScroll } = useEdgeAutoScroll({
    dragRef, canvasRef, setViewport,
    applyNodeDrag: (x, y) => { dragMove.clearPending(); applyNodeDrag(x, y); },
  });

  const registerPointer = makePinchRegister({
    pointersRef, pinchRef, dragRef, viewport, viewportRef,
    cancelLongPress, stopEdgeScroll, clearDragPending: dragMove.clearPending,
    flushViewport, setOverrides, setDraggingId, setPanning, setMarquee,
    setSnapGuides,
  });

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
    if (secondPress(e, null)) return;
    cap(e);
    if (registerPointer(e)) return;
    // Blank mouse drag = marquee; hand/space/middle/touch = pan.
    const wantPan =
      readOnly || handToolRef.current || spaceDownRef.current || e.button === 1 || e.pointerType === "touch" ||
      e.pointerType === "pen";
    if (wantPan) {
      startPan(e);
      startLongPress(e, null);
      return;
    }
    const w = screenToWorld(e.clientX, e.clientY);
    dragRef.current = makeDrag("marquee", e, {
      baseSelection: e.shiftKey ? selectedIds : [], additive: e.shiftKey,
    });
    setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y });
  };

  const onNodePointerDown = (e: ReactPointerEvent<HTMLDivElement>, node: CanvasNode) => {
    if (e.pointerType === "mouse" && e.button === 2) return;
    e.stopPropagation();
    setContextMenu(null);
    if (pointersRef.current.size >= 1) {
      cap(e);
      if (registerPointer(e)) return;
    }
    if (!e.shiftKey && !e.metaKey && !e.ctrlKey && secondPress(e, node.id)) {
      if (!selectedIds.includes(node.id)) setSelectedId(node.id);
      else setSelectedIdState(node.id);
      setSelectedEdgeId(null);
      return;
    }
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    if (readOnly) {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      cap(e);
      track(e);
      startPan(e);
      if (dragRef.current) dragRef.current.nodeId = node.id;
      return;
    }
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      cap(e);
      track(e);
      startPan(e);
      if (dragRef.current) dragRef.current.nodeId = node.id;
      startLongPress(e, node);
      return;
    }
    if (connectFromId != null && connectFromId !== node.id) {
      if (activeBoardId != null) {
        createEdge.mutate({ boardId: activeBoardId, fromId: connectFromId, toId: node.id, });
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
    cap(e);
    track(e);
    // Drag set: the whole multi-selection, plus frame members (locked layers stay).
    const baseIds =
      selectedIds.includes(node.id) || e.shiftKey || e.metaKey || e.ctrlKey
        ? [...new Set([...selectedIds, node.id])]
        : [node.id];
    const dragIdSet = new Set(expandSelectionToGroups(nodes, baseIds));
    const frameIds = baseIds.filter((id) => nodeById.get(id)?.kind === "frame");
    if (frameIds.length > 0) {
      const byFrame = frameMembersById(nodes);
      for (const id of frameIds) for (const m of byFrame.get(id) ?? []) dragIdSet.add(m.id);
    }
    const dragIds = [...dragIdSet].filter((id) => {
      const n = nodeById.get(id); return n != null && !isLayerLocked(n);
    });
    const startPositions: Record<number, { x: number; y: number; w: number; h: number }> = {};
    for (const id of dragIds) {
      const n = nodeById.get(id);
      if (n) startPositions[id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
    dragRef.current = makeDrag("node", e, {
      nodeId: node.id, startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds, startPositions, baseSelection: selectedIds,
      gap: preferredGap(), // read once at drag start (#615)
    });
    startLongPress(e, node);
    // No auto bring-to-front; clicking must not reshuffle z.
  };

  const onResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>, node: CanvasNode) => {
    e.stopPropagation();
    if (pointersRef.current.size >= 1) {
      cap(e);
      if (registerPointer(e)) return;
    }
    if (secondPress(e, node.id)) return;
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      cap(e);
      track(e);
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
    cap(e);
    track(e);
    dragRef.current = makeDrag("resize", e, {
      nodeId: node.id, startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds: [node.id], baseSelection: selectedIds,
      startPositions: { [node.id]: { x: node.x, y: node.y, w: node.w, h: node.h } },
    });
  };

  const previewMove = useCoalescedDragMove((clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    setPointerWorld({
      x: (clientX - (rect?.left ?? 0) - viewport.x) / viewport.k,
      y: (clientY - (rect?.top ?? 0) - viewport.y) / viewport.k,
    });
  });
  // Escape/pointercancel: roll the gesture back (gestureCancelPlan)
  // instead of committing on release; false when idle.
  const cancelGesture = (): boolean => {
    const drag = dragRef.current;
    const plan = gestureCancelPlan(drag, connectFromId != null, pinchRef.current != null);
    if (!plan) return false;
    cancelLongPress();
    stopEdgeScroll();
    dragMove.clearPending();
    previewMove.clearPending();
    if (viewportRafRef.current) window.cancelAnimationFrame(viewportRafRef.current);
    viewportRafRef.current = 0;
    pendingViewportRef.current = null;
    const [clearConnect, restoreViewport, overrideIds, selection] = plan;
    if (restoreViewport)
      setViewport(pinchRef.current?.startViewport ?? drag?.startViewport ?? viewport);
    if (overrideIds.length > 0)
      setOverrides((prev) => { const next = { ...prev }; for (const id of overrideIds) delete next[id]; return next; });
    if (selection) setSelection(selection);
    if (clearConnect) { setConnectFromId(null); setPointerWorld(null); }
    dragRef.current = null;
    pinchRef.current = null;
    setPanning(false);
    setDraggingId(null);
    setMarquee(null);
    setSnapGuides(EMPTY_SNAP_GUIDES);
    return true;
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (connectFromId != null) previewMove.schedule(e.clientX, e.clientY);
    if (pointersRef.current.has(e.pointerId)) track(e);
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
        const k = clamp(start.k * (dist / Math.max(1, pinchRef.current.dist)), 0.12, 2.5,);
        const wx = (startMidX - start.x) / start.k;
        const wy = (startMidY - start.y) / start.k;
        scheduleViewport({ k, x: midX - wx * k, y: midY - wy * k });
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (longPressRef.current && Math.hypot(
      e.clientX - longPressRef.current.x, e.clientY - longPressRef.current.y) > 12)
      cancelLongPress();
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
    if (drag.type === "pan")
      scheduleViewport({ ...drag.startViewport, x: drag.startViewport.x + dx, y: drag.startViewport.y + dy });
    else {
      dragMove.schedule(e.clientX, e.clientY);
      if (drag.type === "node") ensureEdgeScroll();
    }
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === "pointercancel" || e.type === "lostpointercapture") {
      // Cancel, never commit; after a normal pointerup no drag
      // is active and this is a no-op (never disarms connect).
      const active =
        dragRef.current?.pointerId === e.pointerId ||
        pinchRef.current != null;
      pointersRef.current.delete(e.pointerId);
      if (active && (dragRef.current || pinchRef.current))
        cancelGesture();
      else if (e.type === "pointercancel") {
        cancelLongPress(); setPanning(false);
      }
      if (pointersRef.current.size === 0) setDraggingId(null);
      return;
    }
    flushViewport();
    stopEdgeScroll();
    // Apply final position; overrides drive the commit.
    const activeDrag = dragRef.current;
    if (activeDrag?.moved && activeDrag.type !== "pan") {
      dragMove.schedule(e.clientX, e.clientY);
    }
    const flushed = dragMove.flush();
    const effectiveOverrides = flushed ? { ...overrides, ...flushed } : overrides;
    const longPressFired = longPressRef.current?.fired;
    cancelLongPress();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) setDraggingId(null);
    if (longPressFired) { setPanning(false); return; }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.pointerType === "touch" && !drag.moved)
      lastTapRef.current = { t: performance.now(), x: e.clientX, y: e.clientY, nodeId: drag.nodeId ?? null };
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
      drag.type === "pan" && drag.moved && !prefersReducedMotion() && performance.now() - drag.lastMoveAt < 90
    ) {
      let vx = clamp(drag.velX, -2.2, 2.2);
      let vy = clamp(drag.velY, -2.2, 2.2);
      if (Math.hypot(vx, vy) > 0.25) {
        // #538 rAF inertia; dt capped so resume does not jump.
        let last = performance.now();
        const step = () => {
          const now = performance.now();
          const dt = Math.min(50, now - last);
          last = now;
          const decay = Math.exp(-dt / 190);
          vx *= decay;
          vy *= decay;
          setViewport((v) => ({ ...v, x: v.x + vx * dt, y: v.y + vy * dt }));
          if (Math.hypot(vx, vy) <= 0.02) { cancelViewportAnim(); return; }
          viewportAnimRef.current = window.requestAnimationFrame(step);
        };
        viewportAnimRef.current = window.requestAnimationFrame(step);
      }
    }
    if ((drag.type === "node" || drag.type === "resize") && drag.moved) {
      const updates = drag.dragIds.flatMap((id) => {
        const o = effectiveOverrides[id];
        return o ? [{ id, x: o.x, y: o.y, w: o.w, h: o.h }] : [];
      });
      if (updates.length === 1 && updates[0]) {
        updateNode.mutate(updates[0]);
      } else if (updates.length > 1) {
        batchUpdateNodes.mutate({ updates });
      }
    }
  };

  return { screenToWorld, zoomStep, onCanvasPointerDown, onNodePointerDown, onResizePointerDown, onCanvasPointerMove, endPointer, cancelGesture };
}

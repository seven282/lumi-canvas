import { api } from "../api";
import { perfAssessment } from "../lib/reliability";
import { hasCardImage } from "../lib/card-layers";
import { KIND_META } from "../lib/kind-meta";
import { preloadDecoded } from "../lib/image-cache";
import { edgeDisplayLabel, isHidden } from "../lib/node-utils";
import { routeEdge } from "../lib/edge-routing";
import { type CanvasEdge, type CanvasNode, type Kind, type Viewport } from "../lib/types";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import { useCallback, useEffect, useMemo, useRef, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useCanvasDerived(props: {
  activeBoardId: number | null;
  canvasSize: { w: number; h: number; };
  connectFromId: number | null;
  draggingId: number | null;
  edges: CanvasEdge[];
  highlightId: number | null;
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  opening: boolean;
  perfHintBoardRef: RefObject<number | null>;
  pointerWorld: { x: number; y: number; } | null;
  readOnly: boolean;
  selectedEdgeId: number | null;
  selectedIds: number[];
  setEdgeInsertId: Dispatch<SetStateAction<number | null>>;
  setEdgeLabelDraft: Dispatch<SetStateAction<string>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  smoothMode: boolean;
  toggleSmoothMode: (on: boolean) => void;
  viewport: Viewport;
}) {
  const {
    activeBoardId, canvasSize, connectFromId, draggingId, edges, highlightId,
    invalidateBoard, patchBoard, markFreshNode, nodeById, nodes, opening, perfHintBoardRef,
    pointerWorld, readOnly, selectedEdgeId, selectedIds, setEdgeInsertId, setEdgeLabelDraft,
    setSelectedEdgeId, setSelectedId, showNotice, smoothMode, toggleSmoothMode, viewport,
  } = props;
  // Obstacles for edge routing, computed once per node set (v1.5.4):
  // edgePath used to filter ALL nodes for EVERY edge on EVERY render
  // (O(E x N) allocations per drag frame). routeEdge's corridor test
  // already excludes the two endpoints, so one shared list is exact.
  // During a drag the obstacle set is frozen at drag start
  // (review #364): recomputing it per frame changed its
  // identity, which recreated edgePath and re-routed every
  // visible edge. Detours refresh on drop, as the path cache
  // already documented.
  const obstaclesRef = useRef<CanvasNode[]>([]);
  const edgeObstacles = useMemo(() => {
    if (draggingId == null) {
      obstaclesRef.current = nodes.filter((n) => !isHidden(n));
    }
    return obstaclesRef.current;
  }, [nodes, draggingId]);
  // Edge-path cache (item 11): the edge layer asks for the same
  // path 3x per render (hit area, stroke, label/insert), and
  // routeEdge scans every obstacle. Cache per (edge, endpoint
  // geometry); the whole map resets when the node set identity
  // changes, so obstacle moves can never serve a stale route.
  const edgePathCacheRef = useRef<{
    nodes: CanvasNode[];
    map: Map<string, ReturnType<typeof routeEdge>>;
  }>({ nodes: [], map: new Map() });
  const edgePath = useCallback(
    (edge: CanvasEdge) => {
      const a = nodeById.get(edge.fromId);
      const b = nodeById.get(edge.toId);
      if (!a || !b) return null;
      const cache = edgePathCacheRef.current;
      // Review11: during a drag the node array identity changes
      // per frame; clearing here re-routed every edge O(E x N).
      // Endpoint geometry is in the key, so dragged-endpoint
      // edges recompute and the rest hit; obstacle detours
      // refresh on drop when the cache resets.
      if (cache.nodes !== nodes) {
        cache.nodes = nodes;
        if (draggingId == null) cache.map.clear();
      }
      const key = [
        edge.id, a.x, a.y, a.w, a.h, b.x, b.y, b.w, b.h,
      ].join(":");
      let routed = cache.map.get(key);
      if (!routed) {
        // 连线自动避让： detour around cards sitting between the ends
        // so the line and its label stay in empty canvas.
        routed = routeEdge(a, b, edgeObstacles);
        if (cache.map.size > 4000) cache.map.clear();
        cache.map.set(key, routed);
      }
      return {
        d: routed.d,
        midX: routed.midX,
        midY: routed.midY,
        x2: routed.x2,
        y2: routed.y2,
        dir: routed.dir,
      };
    },
    [nodeById, nodes, edgeObstacles, draggingId],
  );

  const selectedEdge =
    selectedEdgeId != null
      ? (edges.find((e) => e.id === selectedEdgeId) ?? null)
      : null;
  useEffect(() => {
    if (selectedEdge) {
      setEdgeLabelDraft(
        edgeDisplayLabel(
          selectedEdge,
          nodeById.get(selectedEdge.fromId),
          nodeById.get(selectedEdge.toId),
        ),
      );
    }
  }, [selectedEdgeId]);
  const selectedEdgeGeom = selectedEdge ? edgePath(selectedEdge) : null;
  const connectFrom =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const connectPreview = (() => {
    if (!connectFrom || !pointerWorld) return null;
    const x1 = connectFrom.x + connectFrom.w;
    const y1 = connectFrom.y + connectFrom.h / 2;
    const x2 = pointerWorld.x;
    const y2 = pointerWorld.y;
    const bend = Math.max(44, Math.abs(x2 - x1) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
      x2,
      y2,
    };
  })();

  // Viewport culling: with many cards, off-screen cards/edges are not
  // rendered at all (selected/dragging/connecting always stay).
  const cullMargin = smoothMode ? 220 : nodes.length > 160 ? 260 : 480;
  const visibleRect = {
    x1: -viewport.x / viewport.k - cullMargin,
    y1: -viewport.y / viewport.k - cullMargin,
    x2: (canvasSize.w - viewport.x) / viewport.k + cullMargin,
    y2: (canvasSize.h - viewport.y) / viewport.k + cullMargin,
  };
  const culling = nodes.length > (smoothMode ? 12 : 24);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const nodeVisible = (n: CanvasNode) =>
    !culling ||
    selectedSet.has(n.id) ||
    n.id === draggingId ||
    n.id === connectFromId ||
    n.id === highlightId ||
    (n.x + n.w >= visibleRect.x1 &&
      n.x <= visibleRect.x2 &&
      n.y + n.h >= visibleRect.y1 &&
      n.y <= visibleRect.y2);
  // Quantized viewport (item 11): visibleNodes/Edges used to be
  // fresh arrays every render, defeating every downstream useMemo
  // on each pan frame. The cull rect is snapped outward to a
  // 160-world-unit grid, so panning inside one cell reuses the
  // exact same arrays; crossing a cell recomputes once. The
  // quantized rect is a superset of the exact rect (plus the cull
  // margin), so nothing on screen is ever culled early.
  const CELL = 160;
  const qRect = {
    x1: Math.floor(visibleRect.x1 / CELL) * CELL,
    y1: Math.floor(visibleRect.y1 / CELL) * CELL,
    x2: Math.ceil(visibleRect.x2 / CELL) * CELL,
    y2: Math.ceil(visibleRect.y2 / CELL) * CELL,
  };
  const qKey = `${qRect.x1}:${qRect.y1}:${qRect.x2}:${qRect.y2}`;
  const visibleNodes = useMemo(
    () =>
      nodes
        .filter((n) => !isHidden(n))
        .filter(
          (n) =>
            !culling ||
            selectedSet.has(n.id) ||
            n.id === draggingId ||
            n.id === connectFromId ||
            n.id === highlightId ||
            (n.x + n.w >= qRect.x1 &&
              n.x <= qRect.x2 &&
              n.y + n.h >= qRect.y1 &&
              n.y <= qRect.y2),
        ),
    // qRect is captured via qKey (its quantized identity).
    [nodes, culling, selectedSet, draggingId, connectFromId, highlightId, qKey],
  );
  // Decode-ahead: warm thumbnails in the ring just outside the
  // culled viewport so panning into them paints without a decode
  // stall. Debounced + capped; smooth mode skips it (memory first).
  const ringKey = [
    Math.round(visibleRect.x1 / 200), Math.round(visibleRect.y1 / 200),
    Math.round(visibleRect.x2 / 200), Math.round(visibleRect.y2 / 200),
    nodes.length,
  ].join(":");
  useEffect(() => {
    if (smoothMode || !culling) return;
    const timer = window.setTimeout(() => {
      const ring = 700;
      const urls = nodes
        .filter((n) => !isHidden(n) && !nodeVisible(n))
        .filter((n) =>
          n.x + n.w >= visibleRect.x1 - ring && n.x <= visibleRect.x2 + ring &&
          n.y + n.h >= visibleRect.y1 - ring && n.y <= visibleRect.y2 + ring)
        .map((n) => n.thumbUrl ?? n.imageUrl ?? "")
        .filter(Boolean)
        .slice(0, 24);
      preloadDecoded(urls);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [ringKey, smoothMode]);
  const perfNow = useMemo(() => perfAssessment({
    nodeCount: nodes.length,
    imageCount: nodes.filter((n) => hasCardImage(n)).length,
    visibleCount: visibleNodes.length,
    heapUsedMb: (() => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return mem ? mem.usedJSHeapSize / 1048576 : null;
    })(),
    heapLimitMb: (() => {
      const mem = (performance as unknown as { memory?: { jsHeapSizeLimit: number } }).memory;
      return mem ? mem.jsHeapSizeLimit / 1048576 : null;
    })(),
    deviceMemoryGb: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null,
  }), [nodes, visibleNodes.length]);
  useEffect(() => {
    if (activeBoardId == null || opening || perfNow.level !== "high") return;
    if (perfHintBoardRef.current === activeBoardId) return;
    perfHintBoardRef.current = activeBoardId;
    if (!smoothMode) {
      showNotice("这个画布卡和图片很多，开启流畅模式会更跟手", {
        kind: "info",
        actionLabel: "开启流畅模式",
        onAction: () => toggleSmoothMode(true),
      });
    }
  }, [activeBoardId, opening, perfNow.level]);
  // nodeById identity changes per drag frame; reading it via
  // ref keeps visibleEdges from recomputing O(E) per frame
  // (review #364). Hidden state cannot change mid-drag, and
  // visibleNodes identity drives real visibility changes.
  const nodeByIdRef = useRef(nodeById);
  nodeByIdRef.current = nodeById;
  const visibleEdges = useMemo(() => {
    const byId = nodeByIdRef.current;
    if (!culling) {
      return edges.filter((edge) => {
        const ha = byId.get(edge.fromId);
        const hb = byId.get(edge.toId);
        return !((ha && isHidden(ha)) || (hb && isHidden(hb)));
      });
    }
    // An edge is visible when either end survived culling; reuse
    // the memoized visible set instead of re-testing geometry.
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    return edges.filter((edge) => {
      const ha = byId.get(edge.fromId);
      const hb = byId.get(edge.toId);
      if ((ha && isHidden(ha)) || (hb && isHidden(hb))) return false;
      return visibleIds.has(edge.fromId) || visibleIds.has(edge.toId);
    });
  }, [edges, culling, visibleNodes]);

  // Jimeng edge "+" : insert a new card between the two ends of a
  // connection — the old edge is replaced by two edges through it.
  const insertOnEdge = async (edge: CanvasEdge, kind: Kind) => {
    if (activeBoardId == null || readOnly) return;
    const g = edgePath(edge);
    if (!g) return;
    setEdgeInsertId(null);
    const meta = KIND_META[kind];
    try {
      // One atomic server action (v1.5.5): create + delete old edge
      // + two new edges land together, never a dangling half-insert.
      const { node: created, removedEdgeId, edges: newEdges } = await api.insertNodeOnEdge({
        boardId: activeBoardId,
        edgeId: edge.id,
        kind,
        title: meta.defaultTitle,
        x: Math.round(g.midX - meta.w / 2),
        y: Math.round(g.midY - meta.h / 2),
        w: meta.w,
        h: meta.h,
        color: meta.color,
        data: { ...(meta.defaultData ?? {}) },
      });
      setSelectedId(created.id);
      setSelectedEdgeId(null);
      markFreshNode(created.id);
      if (!patchBoard(
        (old) => applyNodeEdgePatch(old, {
          nodes: [created], edges: newEdges, removeEdgeIds: [removedEdgeId],
        }),
        1,
      )) invalidateBoard("no-cache-fallback");
      showNotice(`已在连线中间插入${meta.label}卡`);
    } catch {
      showNotice("插入失败，请再试一次", { kind: "error" });
      // Retained full refetch (151): the atomic insert either
      // landed whole or not at all, but a lost response cannot
      // tell which — reconcile from the server.
      invalidateBoard("insert-on-edge-reconcile");
    }
  };

  return { edgePath, selectedEdge, selectedEdgeGeom, connectPreview, visibleNodes, perfNow, visibleEdges, insertOnEdge };
}

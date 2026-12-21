import { api } from "../api";
import { perfAssessment } from "../lib/reliability";
import { hasCardImage } from "../lib/card-layers";
import { KIND_META } from "../lib/kind-meta";
import { preloadDecoded } from "../lib/image-cache";
import { edgeDisplayLabel, isHidden } from "../lib/node-utils";
import { routeEdge } from "../lib/edge-routing";
import { corridorObstacles } from "../lib/canvas-png-scale";
import { type CanvasEdge, type CanvasNode, type Kind, type Viewport } from "../lib/types";
import { type PatchBoard, patchOrRefetch } from "../lib/board-patch";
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
  // Edge-routing obstacles, once per node set (one shared
  // list is exact; corridor test excludes endpoints). Frozen
  // during drag — per-frame identity changes re-routed every
  // edge. Detours refresh on drop.
  const obstaclesRef = useRef<CanvasNode[]>([]);
  const edgeObstacles = useMemo(() => {
    if (draggingId == null) {
      obstaclesRef.current = nodes
        .filter((n) => !isHidden(n))
        .sort((p, q) => p.x + p.w / 2 - (q.x + q.w / 2));
    }
    return obstaclesRef.current;
  }, [nodes, draggingId]);
  // Edge-path cache: same path asked 3x per render. Keyed by
  // (edge, endpoint geometry); resets when the node set
  // identity changes, so no stale routes.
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
      cache.nodes = nodes;
      // Review #441: corridor candidates via binary search
      // (O(log N + corridor), not O(N) per edge), and the
      // cache key carries the corridor geometry signature so
      // unrelated card moves keep cached routes while a moved
      // blocker re-routes only affected edges.
      const forward = b.x + b.w / 2 >= a.x + a.w / 2;
      const anchorX1 = forward ? a.x + a.w : a.x;
      const anchorX2 = forward ? b.x : b.x + b.w;
      const corridor = corridorObstacles(
        edgeObstacles,
        Math.min(anchorX1, anchorX2),
        Math.max(anchorX1, anchorX2),
      ).filter((n) => n.id !== a.id && n.id !== b.id);
      const signature = corridor
        .map((n) => `${n.id},${n.x},${n.y},${n.w},${n.h}`)
        .join(";");
      const key = [
        edge.id, a.x, a.y, a.w, a.h, b.x, b.y, b.w, b.h, signature,
      ].join(":");
      let routed = cache.map.get(key);
      if (!routed) {
        routed = routeEdge(a, b, corridor);
        if (cache.map.size > 4000) {
          // Evict oldest quarter, never clear the whole cache.
          let evict = 1000;
          for (const oldKey of cache.map.keys()) {
            cache.map.delete(oldKey);
            if (--evict <= 0) break;
          }
        }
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
  // Quantized viewport: cull rect snapped outward to a
  // 160-unit grid, so panning inside a cell reuses the same
  // arrays. Superset of the exact rect — nothing culled early.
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
  // Decode-ahead thumbnails outside the viewport; debounced,
  // capped, skipped in smooth mode.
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
  // nodeById via ref: identity changes per drag frame and
  // must not recompute visibleEdges O(E) each frame.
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
      patchOrRefetch(patchBoard, invalidateBoard, {
          nodes: [created], edges: newEdges, removeEdgeIds: [removedEdgeId],
        });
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

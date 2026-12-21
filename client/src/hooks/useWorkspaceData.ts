import { api } from "../api";
import { type OfflineQueueEntry, parseOfflineQueue } from "../lib/reliability";
import { writeSavedBoardId } from "../lib/prefs";
import { offlineCacheCapFor, parseOfflineCache, shouldLoadOfflineCache, type OfflineCache } from "../lib/offline-cache";
import { fetchViewportSlice, isBigBoard, mergeViewportSlice, recordViewportPerf, sliceToBoardData, visibleWorldRect } from "../lib/viewport-merge";
import type { Board, BoardData, CanvasEdge, CanvasNode, NodeMap, Viewport } from "../lib/types";
import { usePresence } from "./usePresence";
import { fetchAllPages } from "../lib/paging";
import { reconcileNodeIndex, reconcileNodes, type NodesCache } from "../lib/node-index";
import { clearDecodeCache } from "../lib/image-cache";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef, useCallback, useMemo, useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";
import type { ShowNotice, SetBoolState, SetIdState } from "../lib/app-shared";

/** Background sync-status poll interval. */
export const SYNC_POLL_MS = 60_000;

/** Board query freshness: no refetch on focus/remount — cross-device changes surface via the 60s sync poll +
 *  conflict banner; local mutations invalidate/patch ["board", id] explicitly (bypasses staleTime). */
export const BOARD_QUERY_OPTIONS = { staleTime: 45_000, refetchOnWindowFocus: false, } as const;

export function useWorkspaceData(props: {
  boardId: number | null;
  boardOpenMs: number | null;
  boardOpenStartRef: RefObject<{ boardId: number | null; at: number; }>;
  connectFromId: number | null;
  isOnline: boolean;
  mutating: number;
  openPanel: { kind: "inspector" | "generate"; nodeId: number; } | null;
  overrides: Record<number, { x: number; y: number; w: number; h: number; }>;
  readOnlyManual: boolean;
  selectedId: number | null;
  selectedIds: number[];
  setBoardId: SetIdState;
  setBoardOpenMs: SetIdState;
  setOpenPanel: Dispatch<SetStateAction<{ kind: "inspector" | "generate"; nodeId: number; } | null>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setShowGuide: SetBoolState;
  showAiChat: boolean;
  showAssets: boolean;
  showBoards: boolean;
  showBookmarks: boolean;
  showExportMenu: boolean;
  showHelp: boolean;
  showMoreTools: boolean;
  showNotice: ShowNotice;
  showTopMore: boolean;
  viewport: Viewport;
  canvasSize: { w: number; h: number };
  setViewport: Dispatch<SetStateAction<Viewport>>;
}) {
  const {
    boardId, boardOpenMs, boardOpenStartRef, connectFromId, isOnline, mutating,
    openPanel, overrides, readOnlyManual, selectedId, selectedIds, setBoardId,
    setBoardOpenMs, setOpenPanel, setOverrides, showAiChat, showAssets,
    showBoards, showBookmarks, showExportMenu, showHelp, showMoreTools, showNotice,
    showTopMore, viewport, canvasSize, setViewport,
  } = props;
  const viewRef = useRef({ viewport, canvasSize });
  viewRef.current = { viewport, canvasSize };
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueEntry[]>(() => {
    try {
      return parseOfflineQueue(window.localStorage.getItem("canvas-offline-queue-v1"),);
    } catch {
      return [];
    }
  });
  const offlineQueueRef = useRef(offlineQueue);
  offlineQueueRef.current = offlineQueue;
  const persistQueue = useCallback((next: OfflineQueueEntry[]) => {
    offlineQueueRef.current = next;
    setOfflineQueue(next);
    try {
      window.localStorage.setItem("canvas-offline-queue-v1", JSON.stringify(next),);
    } catch {
      /* quota: queue stays in memory for this session */
    }
  }, []);
  const pendingDeleteIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteNode" && typeof e.args.id === "number")
        ids.add(e.args.id);
      if (e.action === "deleteNodes" && Array.isArray(e.args.ids))
        for (const id of e.args.ids)
          if (typeof id === "number") ids.add(id);
    }
    return ids;
  }, [offlineQueue]);
  const pendingDeleteEdgeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteEdge" && typeof e.args.id === "number")
        ids.add(e.args.id);
    }
    return ids;
  }, [offlineQueue]);

  const workspace = useQuery({
    queryKey: ["workspace"],
    // Walk every page — first page only hid later projects.
    queryFn: async () => {
      const { items, total } = await fetchAllPages(async (limit, offset) => {
        const page = await api.getWorkspace({ limit, offset });
        return { items: page.boards, total: page.total };
      });
      return { boards: items, total };
    },
    // nodeCount/rev patch locally per edit; the list refetches only on create/rename/delete/import (explicit
    // invalidateWorkspace). 45s stops focus refetch storms.
    staleTime: 45_000,
    // Fail into the retry UI quickly, not long backoff.
    retry: 1,
  });
  // lazy (online opens never parse the 2.5MB payload) and the parsed copy is released once live data lands.
  const [offlineCache, setOfflineCache] = useState<OfflineCache | null>(null);
  const [offlineCacheSavedAt, setOfflineCacheSavedAt] = useState(0);
  const cacheLoadTriedRef = useRef(false);
  const needOfflineCache = shouldLoadOfflineCache({
    isOnline,
    workspaceError: workspace.isError,
    boardError: false,
  });
  useEffect(() => {
    if (!needOfflineCache) {
      cacheLoadTriedRef.current = false;
      return;
    }
    if (offlineCache != null || cacheLoadTriedRef.current) return;
    cacheLoadTriedRef.current = true;
    try {
      const parsed = parseOfflineCache(window.localStorage.getItem("canvas-offline-cache"),);
      if (parsed) {
        setOfflineCache(parsed);
        setOfflineCacheSavedAt(parsed.savedAt);
      }
    } catch {
      /* storage unavailable: no cache, error screen as before */
    }
  }, [needOfflineCache, offlineCache]);
  const cacheUsable =
    offlineCache != null && (workspace.isError || !isOnline);
  const boards: Board[] =
    workspace.data?.boards ?? (cacheUsable ? offlineCache.boards : []);
  const activeBoard =
    boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const activeBoardId = activeBoard?.id ?? null;

  useEffect(() => {
    if (activeBoardId != null) {
      writeSavedBoardId(activeBoardId);
      // 472: size for cold-start slice-first.
      try { window.localStorage.setItem("canvas-board-count",
        `${activeBoardId}:${activeBoard?.nodeCount ?? 0}`); } catch { /* best-effort */ }
      if (boardId !== activeBoardId) setBoardId(activeBoardId);
    }
  }, [activeBoardId, boardId, activeBoard?.nodeCount]);

  // Cold start in parallel: getBoard starts from the saved id alongside getWorkspace; a stale id switches to the
  // first board once the list lands.
  const queryBoardId = activeBoardId ?? boardId;
  const queryClient = useQueryClient();
  // 大板全量视口化: viewport only, pan increments, far evict; no background fill.
  const boardQuery = useQuery({
    queryKey: ["board", queryBoardId],
    queryFn: async ({ signal }) => {
      const id = queryBoardId ?? 0;
      let known = activeBoard?.id === id ? activeBoard.nodeCount : null;
      if (known == null) {
        try {
          const [sid, count] = (window.localStorage.getItem("canvas-board-count") ?? "").split(":");
          if (Number(sid) === id && Number.isFinite(Number(count))) known = Number(count);
        } catch { /* storage unavailable: anchor probe below */ }
      }
      if (known != null && !isBigBoard(known)) return api.getBoard({ boardId: id });
      const cached = queryClient.getQueryData<BoardData>(["board", id]);
      const { viewport: vp, canvasSize: size } = viewRef.current;
      if (cached && !cached.truncated) return api.getBoard({ boardId: id });
      if (cached?.truncated) {
        // Viewport refetch: visible rect merge, never whole board.
        const rect = visibleWorldRect(vp, size);
        const { slice, complete } = await fetchViewportSlice(
          (offset, excludeEdgeIds) => api.getBoardViewport(
            { boardId: id, ...rect, limit: 500, offset, excludeEdgeIds }),
          4, signal);
        if (slice.rev < cached.rev) return cached;
        return mergeViewportSlice(cached, slice, rect, complete);
      }
      // Anchor card reports total; small boards take whole path.
      const anchor = await api.getBoardViewport({ boardId: id,
        minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000,
        limit: 1, offset: 0, recentFirst: true });
      if (!isBigBoard(anchor.totalNodes)) return api.getBoard({ boardId: id });
      const first = anchor.nodes[0];
      const k = Math.min(1, Math.max(0.35, vp.k || 1));
      const centred: Viewport = first
        ? { k, x: size.w / 2 - (first.x + first.w / 2) * k,
            y: size.h / 2 - (first.y + first.h / 2) * k }
        : vp;
      if (first) setViewport(centred);
      const rect = visibleWorldRect(centred, size);
      const { slice } = await fetchViewportSlice(
        (offset, excludeEdgeIds) => api.getBoardViewport(
          { boardId: id, ...rect, limit: 500, offset, excludeEdgeIds }),
        4, signal);
      recordViewportPerf({ firstScreenCards: slice.nodes.length });
      return sliceToBoardData(slice);
    },
    enabled: queryBoardId != null,
    ...BOARD_QUERY_OPTIONS,
    retry: 1,
  });
  // Board failed but workspace loaded: pull the cache in now.
  useEffect(() => {
    if (!boardQuery.isError || offlineCache != null) return;
    if (cacheLoadTriedRef.current) return;
    cacheLoadTriedRef.current = true;
    try {
      const parsed = parseOfflineCache(window.localStorage.getItem("canvas-offline-cache"),);
      if (parsed) {
        setOfflineCache(parsed);
        setOfflineCacheSavedAt(parsed.savedAt);
      }
    } catch {
      /* storage unavailable */
    }
  }, [boardQuery.isError, offlineCache]);
  // Live data landed: release the parsed cache copy.
  useEffect(() => {
    if (isOnline && workspace.data && boardQuery.data && offlineCache != null) {
      setOfflineCacheSavedAt(offlineCache.savedAt);
      setOfflineCache(null);
      cacheLoadTriedRef.current = false;
    }
  }, [isOnline, workspace.data, boardQuery.data, offlineCache]);
  // Board open timing (real measured ms, shown in 运行状态）.
  useEffect(() => {
    if (boardOpenStartRef.current.boardId !== activeBoardId) {
      boardOpenStartRef.current = { boardId: activeBoardId, at: performance.now() };
      setBoardOpenMs(null);
      // Forget the previous board's decoded bitmaps on switch.
      clearDecodeCache();
    }
  }, [activeBoardId]);
  useEffect(() => {
    if (activeBoardId != null && boardQuery.data && boardOpenMs == null) {
      setBoardOpenMs(Math.round(performance.now() - boardOpenStartRef.current.at));
    }
  }, [activeBoardId, boardQuery.data]);
  // never let a partial board pass as complete.
  const truncatedWarnedRef = useRef<number | null>(null);
  useEffect(() => {
    const data = boardQuery.data;
    if (!data?.truncated || activeBoardId == null) return;
    if (truncatedWarnedRef.current === activeBoardId) return;
    truncatedWarnedRef.current = activeBoardId;
    showNotice(
      `大项目已按视口加载（共 ${data.totalNodes} 张卡，当前 ${data.nodes.length} 张）：平移缩放自动增量加载，导出/全选时分页拉全。`,
      { kind: "info" },
    );
  }, [boardQuery.data, activeBoardId, showNotice]);
  const syncQuery = useQuery({
    queryKey: ["sync", activeBoardId],
    queryFn: () => api.getSyncStatus({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null && isOnline,
    // #511 backoff: failed polls slow down (60s→2m→4m→8m cap),
    // success returns to the normal cadence.
    refetchInterval: (query) => Math.min(SYNC_POLL_MS * 2 ** Math.min(query.state.fetchFailureCount, 3), 480_000),
    retry: 0,
  });
  const [syncDismissedAt, setSyncDismissedAt] = useState("");
  const prevMutatingRef = useRef(mutating);
  useEffect(() => {
    const was = prevMutatingRef.current;
    prevMutatingRef.current = mutating;
    if (was === 0 || mutating !== 0 || !isOnline || activeBoardId == null) return;
    const t = window.setTimeout(() => void syncQuery.refetch(), 600);
    return () => window.clearTimeout(t);
  }, [mutating, isOnline, activeBoardId]);
  const localNewestMs = useMemo(
    () =>
      (boardQuery.data?.nodes ?? []).reduce((m, n) => Math.max(m, Date.parse(n.updatedAt) || 0), 0,),
    [boardQuery.data],
  );
  const serverNewestMs = syncQuery.data ? Date.parse(syncQuery.data.updatedAt) || 0 : 0;
  const syncConflict =
    !!syncQuery.data && mutating === 0 && !!boardQuery.data && serverNewestMs > localNewestMs + 3000 &&
    syncQuery.data.updatedAt !== syncDismissedAt;
  const rawOpenError =
    workspace.isError || (boardQuery.isError && !workspace.isPending);
  const usingCache =
    offlineCache != null && !boardQuery.data && offlineCache.boardId === activeBoardId &&
    (rawOpenError || !isOnline);
  const opening =
    !usingCache &&
    (workspace.isPending || (activeBoardId != null && boardQuery.isPending));
  const openError = rawOpenError && !usingCache;
  const readOnly = readOnlyManual || usingCache;
  const [slowOpen, setSlowOpen] = useState(false);
  useEffect(() => {
    if (!opening) {
      setSlowOpen(false);
      return;
    }
    const t = window.setTimeout(() => setSlowOpen(true), 6000);
    return () => window.clearTimeout(t);
  }, [opening]);
  const retryOpen = useCallback(() => {
    void workspace.refetch();
    if (activeBoardId != null) void boardQuery.refetch();
  }, [activeBoardId]);
  const effectiveBoardData =
    boardQuery.data ?? (usingCache ? offlineCache.boardData : undefined);
  const serverNodes = useMemo(() => effectiveBoardData?.nodes ?? [], [effectiveBoardData],);
  const edges: CanvasEdge[] = useMemo(
    () =>
      (effectiveBoardData?.edges ?? []).filter(
        (e) =>
          !pendingDeleteEdgeIds.has(e.id) && !pendingDeleteIds.has(e.fromId) && !pendingDeleteIds.has(e.toId),
      ),
    [effectiveBoardData, pendingDeleteEdgeIds, pendingDeleteIds],
  );

  // current.
  const cacheCapNotifiedRef = useRef(false);
  const cacheWrittenRevRef = useRef<string>("");
  useEffect(() => {
    if (!workspace.data || !boardQuery.data || activeBoardId == null) return;
    if (boardQuery.data.truncated) return; // 472 slice must not pose as whole
    const revKey = `${activeBoardId}:${boardQuery.data.rev}:${workspace.data.boards.length}`;
    if (cacheWrittenRevRef.current === revKey) return;
    const boardsSnapshot = workspace.data.boards;
    const boardSnapshot = boardQuery.data;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const write = async () => {
      // 476: never serialize while hidden; visible again re-schedules below.
      if (cacheWrittenRevRef.current === revKey) return;
      if (document.visibilityState === "hidden") return;
      try {
        // Review17 #573: chunked serialization yielding to the
        // main thread every 200 cards instead of one long
        // JSON.stringify task on big boards.
        const slimNodes: unknown[] = [];
        for (let i = 0; i < boardSnapshot.nodes.length; i++) {
          const n = boardSnapshot.nodes[i]!;
          slimNodes.push({
            ...n,
            thumbUrl: null,
            data: Object.fromEntries(
              Object.entries(n.data).filter(([, v]) => typeof v !== "string" || v.length <= 4000,),
            ),
          });
          if (i % 200 === 199) await new Promise((r) => setTimeout(r, 0));
        }
        if (cacheWrittenRevRef.current === revKey) return;
        const slimBoard = { ...boardSnapshot, nodes: slimNodes };
        const serialized = JSON.stringify({
          boards: boardsSnapshot,
          boardId: activeBoardId,
          boardData: slimBoard,
          savedAt: Date.now(),
        });
        if (serialized.length > offlineCacheCapFor(coarse)) {
          cacheWrittenRevRef.current = revKey;
          window.localStorage.removeItem("canvas-offline-cache");
          if (!cacheCapNotifiedRef.current) {
            cacheCapNotifiedRef.current = true;
            showNotice(
              "这个画布太大，离线缓存已停用（不影响在线编辑和保存）",
              { kind: "info" },
            );
          }
          return;
        }
        window.localStorage.setItem("canvas-offline-cache", serialized);
        cacheWrittenRevRef.current = revKey;
      } catch {
        /* quota: cache is best-effort */
      }
    };
    let idleId = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(() => void write(), { timeout: 2000 });
      } else {
        void write();
      }
    }, coarse ? 5000 : 800);
    const onVisible = () => { if (document.visibilityState === "visible") void write(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (idleId && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [workspace.data, boardQuery.data, activeBoardId, showNotice]);

  // Back online: refresh everything so cache mode lifts itself.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !wasOnlineRef.current) {
      void workspace.refetch();
      if (activeBoardId != null) void boardQuery.refetch();
      showNotice("网络恢复了，画布已同步，可以继续编辑");
    }
    wasOnlineRef.current = isOnline;
  }, [isOnline]);

  // Incremental visible list: drag frames patch overridden entries only (lib/node-index reconcileNodes).
  const nodesCacheRef = useRef<NodesCache | null>(null);
  const nodes = useMemo(() => {
    nodesCacheRef.current = reconcileNodes(nodesCacheRef.current, serverNodes, overrides, pendingDeleteIds,);
    return nodesCacheRef.current.nodes;
  }, [serverNodes, overrides, pendingDeleteIds]);
  // Incremental index: patch one entry per drag frame; unchanged sets keep the previous map identity.
  const nodeIndexRef = useRef<NodeMap>(new Map());
  const nodeById = useMemo(() => {
    nodeIndexRef.current = reconcileNodeIndex(nodeIndexRef.current, nodes);
    return nodeIndexRef.current;
  }, [nodes]);
  const selected = selectedId != null ? (nodeById.get(selectedId) ?? null) : null;

  const boardsPresence = usePresence(showBoards);
  const exportPresence = usePresence(showExportMenu);
  const topMorePresence = usePresence(showTopMore);
  const moreToolsPresence = usePresence(showMoreTools);
  const bookmarksPresence = usePresence(showBookmarks);
  const assetsPresence = usePresence(showAssets, 200);
  const helpPresence = usePresence(showHelp, 210);
  const inspectorPresence = usePresence(
    openPanel?.kind === "inspector" && selected != null && selectedIds.length <= 1 && !readOnly,
    200,
  );
  const generatePresence = usePresence(openPanel?.kind === "generate" && selected != null && !readOnly, 200,);
  const aiPresence = usePresence(showAiChat, 200);
  // Panel lifetime follows selection: deselect/multi closes; property panel retargets, generate/AI close.
  useEffect(() => {
    setOpenPanel((panel) => {
      if (!panel) return panel;
      if (selectedId == null || selectedIds.length > 1) return null;
      if (panel.nodeId === selectedId) return panel;
      return panel.kind === "inspector"
        ? { kind: "inspector", nodeId: selectedId }
        : null;
    });
  }, [selectedId, selectedIds.length]);
  // One right-side panel at a time; AI chat closes 属性/生成.
  useEffect(() => { if (showAiChat) setOpenPanel((panel) => (panel ? null : panel)); }, [showAiChat]);
  const bannerPresence = usePresence(connectFromId != null);
  const lastSelectedRef = useRef<CanvasNode | null>(null);
  if (selected) lastSelectedRef.current = selected;
  const inspectorNode = selected ?? lastSelectedRef.current;
  const connectFromNode =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const lastConnectRef = useRef<CanvasNode | null>(null);
  if (connectFromNode) lastConnectRef.current = connectFromNode;
  const bannerNode = connectFromNode ?? lastConnectRef.current;

  // Prune drag overrides once the server copy matches them.
  useEffect(() => {
    const serverById = new Map(serverNodes.map((n) => [n.id, n]));
    setOverrides((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const idStr of ids) {
        const id = Number(idStr);
        const o = prev[id];
        const s = serverById.get(id);
        if (!o || !s || (s.x === o.x && s.y === o.y && s.w === o.w && s.h === o.h)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [serverNodes]);

  return { offlineCacheSavedAt, offlineQueue, offlineQueueRef, persistQueue, boards, activeBoard, activeBoardId, boardQuery, syncQuery, setSyncDismissedAt, syncConflict, usingCache, opening, openError, readOnly, slowOpen, retryOpen, serverNodes, edges, nodes, nodeById, selected, boardsPresence, exportPresence, topMorePresence, moreToolsPresence, bookmarksPresence, assetsPresence, helpPresence, inspectorPresence, generatePresence, aiPresence, bannerPresence, inspectorNode, bannerNode };
}

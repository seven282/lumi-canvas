import { api } from "../api";
import { type OfflineQueueEntry, parseOfflineQueue } from "../lib/reliability";
import { writeSavedBoardId } from "../lib/prefs";
import {
  parseOfflineCache,
  shouldLoadOfflineCache,
  type OfflineCache,
} from "../lib/offline-cache";
import { type Board, type CanvasEdge, type CanvasNode } from "../lib/types";
import { usePresence } from "./usePresence";
import { fetchAllPages } from "../lib/paging";
import { reconcileNodeIndex, reconcileNodes, type NodesCache } from "../lib/node-index";
import { clearDecodeCache } from "../lib/image-cache";
import { useQuery } from "@tanstack/react-query";
import { useState, useRef, useCallback, useMemo, useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";

/** Background sync-status poll interval (review 168). */
export const SYNC_POLL_MS = 60_000;

/** Board query freshness (fix 274): the whole board (up to 5000
 *  cards) must not refetch on window focus / panel remount —
 *  cross-device changes surface via the 60s sync poll +
 *  conflict banner, and every local mutation path invalidates
 *  or patches ["board", id] explicitly, which bypasses
 *  staleTime. Exported so tests lock the configuration. */
export const BOARD_QUERY_OPTIONS = {
  staleTime: 45_000,
  refetchOnWindowFocus: false,
} as const;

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
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setBoardOpenMs: Dispatch<SetStateAction<number | null>>;
  setOpenPanel: Dispatch<SetStateAction<{ kind: "inspector" | "generate"; nodeId: number; } | null>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  showAiChat: boolean;
  showAssets: boolean;
  showBoards: boolean;
  showBookmarks: boolean;
  showExportMenu: boolean;
  showHelp: boolean;
  showMoreTools: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showTopMore: boolean;
}) {
  const {
    boardId, boardOpenMs, boardOpenStartRef, connectFromId, isOnline, mutating,
    openPanel, overrides, readOnlyManual, selectedId, selectedIds, setBoardId,
    setBoardOpenMs, setOpenPanel, setOverrides, setShowGuide, showAiChat, showAssets,
    showBoards, showBookmarks, showExportMenu, showHelp, showMoreTools, showNotice,
    showTopMore,
  } = props;
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueEntry[]>(() => {
    try {
      return parseOfflineQueue(
        window.localStorage.getItem("canvas-offline-queue-v1"),
      );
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
      window.localStorage.setItem(
        "canvas-offline-queue-v1",
        JSON.stringify(next),
      );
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
    // Fix 276: walk every page — the default first page (200)
    // made projects past it invisible and unreachable.
    queryFn: async () => {
      const { items, total } = await fetchAllPages(async (limit, offset) => {
        const page = await api.getWorkspace({ limit, offset });
        return { items: page.boards, total: page.total };
      });
      return { boards: items, total };
    },
    // Review 151: nodeCount/rev are patched locally on every
    // structural edit, so the list only needs a refetch when a
    // project is created/renamed/deleted/imported — those paths
    // invalidate ["workspace"] explicitly (invalidateWorkspace),
    // which bypasses staleTime. 45s stops focus/remount refetches
    // from re-running the server-side per-board node count.
    staleTime: 45_000,
    // Fail into the retry UI quickly instead of spinning through long
    // backoff retries, which reads as "打不开".
    retry: 1,
  });
  // Offline cache: the last successfully loaded workspace + board are
  // kept in localStorage, so a network drop still shows the canvas
  // (read-only) instead of an error screen. Review 153: parsing is
  // lazy — a normal online open never reads/parses the up-to-2.5MB
  // payload, and the parsed copy is released once live data lands
  // (only its savedAt metadata is kept), so it does not sit in
  // memory next to the live board for the whole session.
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
      const parsed = parseOfflineCache(
        window.localStorage.getItem("canvas-offline-cache"),
      );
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
      if (boardId !== activeBoardId) setBoardId(activeBoardId);
    }
  }, [activeBoardId, boardId]);

  // Review11: cold start in parallel — the saved board id is
  // known before the workspace list lands, so getBoard starts
  // alongside getWorkspace instead of after every page. Once
  // the list lands activeBoardId validates ownership; a stale
  // saved id just switches the query key to the first board.
  const queryBoardId = activeBoardId ?? boardId;
  const boardQuery = useQuery({
    queryKey: ["board", queryBoardId],
    queryFn: () => api.getBoard({ boardId: queryBoardId ?? 0 }),
    enabled: queryBoardId != null,
    ...BOARD_QUERY_OPTIONS,
    retry: 1,
  });
  // Board request failed while the workspace loaded: pull the
  // cache in now (the workspace-error/offline path above already
  // covers the other cases).
  useEffect(() => {
    if (!boardQuery.isError || offlineCache != null) return;
    if (cacheLoadTriedRef.current) return;
    cacheLoadTriedRef.current = true;
    try {
      const parsed = parseOfflineCache(
        window.localStorage.getItem("canvas-offline-cache"),
      );
      if (parsed) {
        setOfflineCache(parsed);
        setOfflineCacheSavedAt(parsed.savedAt);
      }
    } catch {
      /* storage unavailable */
    }
  }, [boardQuery.isError, offlineCache]);
  // Live data landed: release the parsed cache copy (review 153);
  // the persisted payload stays for the next offline open and is
  // refreshed by the write effect below.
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
      // Review #352: previous board's decoded bitmaps are dead
      // weight on old phones; forget them on switch.
      clearDecodeCache();
    }
  }, [activeBoardId]);
  useEffect(() => {
    if (activeBoardId != null && boardQuery.data && boardOpenMs == null) {
      setBoardOpenMs(Math.round(performance.now() - boardOpenStartRef.current.at));
    }
  }, [activeBoardId, boardQuery.data]);
  // Opening covers both requests: if the workspace list fails, the board
  // query never runs, so its own flags alone would spin forever with no
  // way out. Surface either failure (and a slow-open hint) instead.
  // Truncated board warning (item 106): the server caps the
  // payload at the board limits and says so; never let a
  // partial board pass as complete. Once per board per open.
  const truncatedWarnedRef = useRef<number | null>(null);
  useEffect(() => {
    const data = boardQuery.data;
    if (!data?.truncated || activeBoardId == null) return;
    if (truncatedWarnedRef.current === activeBoardId) return;
    truncatedWarnedRef.current = activeBoardId;
    showNotice(
      `这个项目太大了（共 ${data.totalNodes} 张卡 / ${data.totalEdges} 条连线），只加载了前 ${data.nodes.length} 张卡。先拆分项目再继续编辑，避免没加载的卡被覆盖。`,
      { kind: "error" },
    );
  }, [boardQuery.data, activeBoardId, showNotice]);
  const syncQuery = useQuery({
    queryKey: ["sync", activeBoardId],
    queryFn: () => api.getSyncStatus({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null && isOnline,
    refetchInterval: SYNC_POLL_MS,
    retry: 0,
  });
  const [syncDismissedAt, setSyncDismissedAt] = useState("");
  // Review 168: 60s background poll (was 20s), plus one prompt
  // check right after our own edits settle so a conflict banner
  // still appears quickly without constant polling.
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
      (boardQuery.data?.nodes ?? []).reduce(
        (m, n) => Math.max(m, Date.parse(n.updatedAt) || 0),
        0,
      ),
    [boardQuery.data],
  );
  const serverNewestMs = syncQuery.data ? Date.parse(syncQuery.data.updatedAt) || 0 : 0;
  const syncConflict =
    !!syncQuery.data &&
    mutating === 0 &&
    !!boardQuery.data &&
    serverNewestMs > localNewestMs + 3000 &&
    syncQuery.data.updatedAt !== syncDismissedAt;
  const rawOpenError =
    workspace.isError || (boardQuery.isError && !workspace.isPending);
  const usingCache =
    offlineCache != null &&
    !boardQuery.data &&
    offlineCache.boardId === activeBoardId &&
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
  // First open ever: three-step guide. Skipping or finishing marks
  // it done forever; help can reopen it any time.
  const guideCheckedRef = useRef(false);
  useEffect(() => {
    if (opening || openError || guideCheckedRef.current) return;
    guideCheckedRef.current = true;
    try {
      if (window.localStorage.getItem("canvas-guide-v1") !== "done") {
        setShowGuide(true);
      }
    } catch {
      /* storage unavailable: no guide, no nagging */
    }
  }, [opening, openError]);
  const retryOpen = useCallback(() => {
    void workspace.refetch();
    if (activeBoardId != null) void boardQuery.refetch();
  }, [activeBoardId]);
  const effectiveBoardData =
    boardQuery.data ?? (usingCache ? offlineCache.boardData : undefined);
  const serverNodes = useMemo(
    () => effectiveBoardData?.nodes ?? [],
    [effectiveBoardData],
  );
  const edges: CanvasEdge[] = useMemo(
    () =>
      (effectiveBoardData?.edges ?? []).filter(
        (e) =>
          !pendingDeleteEdgeIds.has(e.id) &&
          !pendingDeleteIds.has(e.fromId) &&
          !pendingDeleteIds.has(e.toId),
      ),
    [effectiveBoardData, pendingDeleteEdgeIds, pendingDeleteIds],
  );

  // Keep the offline cache fresh whenever real data lands.
  // Debounced (v1.5.4) + idle-scheduled with slimmed fields and a
  // hard size cap (item 17): whole-board JSON.stringify on the
  // edit path janked big boards, and an over-quota write failed
  // silently leaving a stale cache that looked current. Now:
  // thumbUrl dropped (imageUrl suffices read-only), oversized
  // data values (e.g. uiDesign blobs) dropped, serialization in
  // requestIdleCallback (setTimeout fallback for old WebViews),
  // and anything over the cap removes the cache + tells the user
  // once instead of pretending.
  const cacheCapNotifiedRef = useRef(false);
  useEffect(() => {
    if (!workspace.data || !boardQuery.data || activeBoardId == null) return;
    const boardsSnapshot = workspace.data.boards;
    const boardSnapshot = boardQuery.data;
    const write = () => {
      try {
        const slimBoard = {
          ...boardSnapshot,
          nodes: boardSnapshot.nodes.map((n) => ({
            ...n,
            thumbUrl: null,
            data: Object.fromEntries(
              Object.entries(n.data).filter(
                ([, v]) => typeof v !== "string" || v.length <= 4000,
              ),
            ),
          })),
        };
        const serialized = JSON.stringify({
          boards: boardsSnapshot,
          boardId: activeBoardId,
          boardData: slimBoard,
          savedAt: Date.now(),
        });
        if (serialized.length > 2_500_000) {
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
      } catch {
        /* quota: cache is best-effort */
      }
    };
    let idleId = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(write, { timeout: 2000 });
      } else {
        write();
      }
    }, 800);
    return () => {
      window.clearTimeout(timer);
      if (idleId && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [workspace.data, boardQuery.data, activeBoardId]);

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

  // Incremental visible list (#364): drag frames patch only the
  // overridden entries; see lib/node-index reconcileNodes.
  const nodesCacheRef = useRef<NodesCache | null>(null);
  const nodes = useMemo(() => {
    nodesCacheRef.current = reconcileNodes(
      nodesCacheRef.current, serverNodes, overrides, pendingDeleteIds,
    );
    return nodesCacheRef.current.nodes;
  }, [serverNodes, overrides, pendingDeleteIds]);
  // Incremental index (review #364): drag frames patch one
  // entry instead of rebuilding the whole map; unchanged
  // entry sets keep the previous map identity.
  const nodeIndexRef = useRef<Map<number, CanvasNode>>(new Map());
  const nodeById = useMemo(() => {
    nodeIndexRef.current = reconcileNodeIndex(nodeIndexRef.current, nodes);
    return nodeIndexRef.current;
  }, [nodes]);
  const selected = selectedId != null ? (nodeById.get(selectedId) ?? null) : null;

  // Panels stay mounted ~190ms after closing so they can exit toward
  // where they came from instead of vanishing. The inspector and
  // connect banner keep their last content during that window.
  const boardsPresence = usePresence(showBoards);
  const exportPresence = usePresence(showExportMenu);
  const topMorePresence = usePresence(showTopMore);
  const moreToolsPresence = usePresence(showMoreTools);
  const bookmarksPresence = usePresence(showBookmarks);
  const assetsPresence = usePresence(showAssets, 200);
  const helpPresence = usePresence(showHelp, 210);
  const inspectorPresence = usePresence(
    openPanel?.kind === "inspector" &&
      selected != null &&
      selectedIds.length <= 1 &&
      !readOnly,
    200,
  );
  const generatePresence = usePresence(
    openPanel?.kind === "generate" && selected != null && !readOnly,
    200,
  );
  const aiPresence = usePresence(showAiChat, 200);
  // Panel lifetime follows the selection: deselect / multi-select
  // closes it; the property panel retargets to the newly clicked
  // card (it was opened by choice), generate/AI close (task panels
  // for one card — a landed result selects the new card).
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
  // One right-side panel at a time (v1.5.6): opening the AI chat
  // closes 属性/生成 instead of stacking two panels over the canvas.
  useEffect(() => {
    if (showAiChat) setOpenPanel((panel) => (panel ? null : panel));
  }, [showAiChat]);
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

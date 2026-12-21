// Component engineering (v1.3.3): duplicates + focus split verbatim from
// useBoardActions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { clamp } from "../lib/primitives";
import { hasCardImage } from "../lib/card-layers";
import { mergeDuplicateData } from "../lib/reliability";
import { nextSearchHitId } from "../lib/search-hits";
import { imageAverageHash, hashDistance } from "../lib/image-hash-annotations";
import { KIND_META } from "../lib/kind-meta";
import { isHidden } from "../lib/node-utils";
import { type CanvasNode, type DuplicateGroup } from "../lib/types";
import { duplicateGroupInfo } from "../lib/asset-compare";
import { applyNodeEdgePatch } from "../lib/board-patch";
import { type CanvasEdge } from "../lib/types";
import { DUPLICATE_NEAR_DISTANCE } from "../lib/constants";
import { useCallback, useEffect } from "react";
import type { BoardActionsProps } from "./useBoardActions";
import type { useBoardMutations } from "./useBoardMutations";
import type { useBoardLayout } from "./useBoardLayout";

export function useBoardFocus(props: BoardActionsProps & { mutations: ReturnType<typeof useBoardMutations>; fitAll: ReturnType<typeof useBoardLayout>["fitAll"] }) {
  const {
    activeBoardId, animateViewport, boardQuery, canvasRef, cardSearchNav, duplicateMerging, edges,
    fittedBoardsRef, invalidateBoard, patchBoard, nodeById, nodes, pendingFocusRef, selectedId, setBoardId,
    setCardSearchNav, setConnectFromId, setDuplicateBusy, setDuplicateGroups, setDuplicateMerging,
    setHighlightId, setRecentCards, setSelectedEdgeId, setSelectedId, setShowAssets, setShowSearch,
    setShowTopMore, setStaggerBoardId, showNotice, viewport,
  } = props;
  const { updateNode } = props.mutations;
  const { fitAll } = props;

  // Duplicate-image detection: exact shared blobs first, then a
  // perceptual hash so the same picture uploaded twice is caught too.
  const detectDuplicates = useCallback(async () => {
    const imageNodes = nodes.filter((n) => hasCardImage(n));
    if (imageNodes.length < 2) {
      showNotice("图片卡还不到两张，没有可检测的重复");
      return;
    }
    setDuplicateBusy(true);
    setShowTopMore(false);
    try {
      const parent = new Map<number, number>();
      const find = (id: number): number => {
        const p = parent.get(id) ?? id;
        if (p === id) return id;
        const root = find(p);
        parent.set(id, root);
        return root;
      };
      const union = (a: number, b: number) =>
        parent.set(find(a), find(b));
      for (const n of imageNodes) parent.set(n.id, n.id);
      const byBlob = new Map<string, CanvasNode[]>();
      for (const n of imageNodes) {
        if (!n.imageBlobKey) continue;
        byBlob.set(n.imageBlobKey, [
          ...(byBlob.get(n.imageBlobKey) ?? []),
          n,
        ]);
      }
      const sharedBlobIds = new Set<number>();
      for (const group of byBlob.values()) {
        if (group.length > 1) for (const n of group) sharedBlobIds.add(n.id);
        for (let i = 1; i < group.length; i++) {
          const first = group[0];
          const cur = group[i];
          if (first && cur) union(first.id, cur.id);
        }
      }
      const hashes = new Map<number, string>();
      for (let i = 0; i < imageNodes.length; i++) {
        const n = imageNodes[i];
        if (!n) continue;
        showNotice(`正在检测重复图片 ${i + 1}/${imageNodes.length}…`);
        const hash = await imageAverageHash(n.thumbUrl ?? n.imageUrl ?? "");
        if (hash) hashes.set(n.id, hash);
      }
      const hashed = imageNodes.filter((n) => hashes.has(n.id));
      const pairDistances: { a: number; b: number; d: number }[] = [];
      for (let i = 0; i < hashed.length; i++) {
        for (let j = i + 1; j < hashed.length; j++) {
          const a = hashed[i];
          const b = hashed[j];
          if (!a || !b) continue;
          const d = hashDistance(hashes.get(a.id) ?? "", hashes.get(b.id) ?? "");
          if (d <= DUPLICATE_NEAR_DISTANCE) {
            union(a.id, b.id);
            pairDistances.push({ a: a.id, b: b.id, d });
          }
        }
      }
      const groups = new Map<number, CanvasNode[]>();
      for (const n of imageNodes) {
        const root = find(n.id);
        groups.set(root, [...(groups.get(root) ?? []), n]);
      }
      // Classify each group （重复检测升级）: same file / same
      // picture / near-duplicate, with a similarity figure.
      const dupes: DuplicateGroup[] = [...groups.values()]
        .filter((g) => g.length > 1)
        .map((nodes) => {
          const ids = new Set(nodes.map((n) => n.id));
          const distances = pairDistances
            .filter((p) => ids.has(p.a) && ids.has(p.b))
            .map((p) => p.d);
          const info = duplicateGroupInfo({
            hasSharedBlob: nodes.some((n) => sharedBlobIds.has(n.id)),
            minHashDistance: distances.length ? Math.min(...distances) : null,
          });
          return { nodes, ...info };
        })
        .sort((a, b) => b.similarity - a.similarity);
      setDuplicateGroups(dupes);
      showNotice(
        dupes.length > 0
          ? `发现 ${dupes.length} 组重复图片，面板里可清理`
          : "没有发现重复图片",
      );
    } finally {
      setDuplicateBusy(false);
    }
  }, [nodes, showNotice]);

  const logClient = useCallback(
    (action: string, detail: string) => {
      void api
        .logClientActivity({ boardId: activeBoardId, action, detail })
        // This IS the reporting channel: a failed log write has
        // nowhere further to report to and must never break the
        // action it was logging.
        .catch(() => undefined);
    },
    [activeBoardId],
  );

  // Merge a duplicate group into the keeper card: tags/fields merged,
  // edges from the extras rewired onto the keeper (deduped, no
  // self-loops), then the extra cards go to the trash. Nothing the
  // extras carried is silently lost.
  const mergeDuplicateGroup = useCallback(
    async (group: CanvasNode[], keeperId: number) => {
      const keeper = group.find((n) => n.id === keeperId) ?? group[0];
      if (!keeper || activeBoardId == null || duplicateMerging) return;
      const extras = group.filter((n) => n.id !== keeper.id);
      if (extras.length === 0) return;
      setDuplicateMerging(true);
      try {
        const merged = mergeDuplicateData(keeper.data, extras.map((n) => n.data));
        const { updatedAt: keeperUpdatedAt } = await api.updateNode({ id: keeper.id, data: merged });
        // Local patch bookkeeping (151): rewired edges in,
        // incident edges + extra cards out, keeper data merged.
        const rewired: CanvasEdge[] = [];
        let revDelta = 1;
        const extraIds = new Set(extras.map((n) => n.id));
        const existing = new Set(
          edges
            .filter((e) => !extraIds.has(e.fromId) && !extraIds.has(e.toId))
            .map((e) => `${e.fromId}->${e.toId}`),
        );
        for (const e of edges) {
          if (!extraIds.has(e.fromId) && !extraIds.has(e.toId)) continue;
          const fromId = extraIds.has(e.fromId) ? keeper.id : e.fromId;
          const toId = extraIds.has(e.toId) ? keeper.id : e.toId;
          if (fromId !== toId && !existing.has(`${fromId}->${toId}`)) {
            existing.add(`${fromId}->${toId}`);
            const { edge, created } = await api.createEdge({ boardId: activeBoardId, fromId, toId, label: e.label ?? "" });
            rewired.push(edge);
            if (created) revDelta += 1;
          }
          await api.deleteEdge({ id: e.id });
          revDelta += 1;
        }
        await api.deleteNodes({ ids: extras.map((n) => n.id), boardId: activeBoardId });
        revDelta += 1;
        setDuplicateGroups((prev) =>
          prev ? prev.filter((g) => g.nodes !== group) : prev,
        );
        const patched = patchBoard(
          (old) => applyNodeEdgePatch(old, {
            removeNodeIds: extras.map((n) => n.id),
            edges: rewired,
            nodePatches: new Map([[keeper.id, {
              data: merged, updatedAt: keeperUpdatedAt,
            }]]),
          }),
          revDelta,
        );
        if (!patched) invalidateBoard("no-cache-fallback");
        logClient("合并重复图片", `保留「${keeper.title || "未命名"}」，合并 ${extras.length} 张`);
        showNotice(`已合并到「${keeper.title || "未命名"}」：标签、字段和连线都保留，多余 ${extras.length} 张进了回收站`);
      } catch {
        showNotice("合并失败，卡片还在，请再试一次", { kind: "error" });
        // Retained full refetch (151): a mid-merge failure may
        // have landed some steps; only the server knows which.
        invalidateBoard("merge-partial-failure");
      } finally {
        setDuplicateMerging(false);
      }
    },
    [activeBoardId, duplicateMerging, edges, invalidateBoard, patchBoard, logClient, showNotice],
  );

  const focusNode = useCallback(
    (node: CanvasNode) => {
      if (isHidden(node)) {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, hidden: "" },
        });
      }
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const k = clamp(viewport.k, 0.7, 1.1);
      animateViewport({
        k,
        x: rect.width / 2 - (node.x + node.w / 2) * k,
        // On phones the property sheet covers the bottom ~62%, so
        // centre the card (and its top bar) in the visible strip.
        y:
          (window.innerWidth < 640 ? rect.height * 0.2 : rect.height / 2) -
          (node.y + node.h / 2) * k,
      });
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      setHighlightId(node.id);
      window.setTimeout(
        () => setHighlightId((cur) => (cur === node.id ? null : cur)),
        1900,
      );
    },
    [viewport.k, animateViewport, setSelectedId, updateNode],
  );

  // 最近使用: every card the user lands on is remembered (newest
  // first, deduped) for the search palette's empty-query view.
  useEffect(() => {
    if (selectedId == null || activeBoardId == null) return;
    const node = nodeById.get(selectedId);
    if (!node) return;
    setRecentCards((prev) => {
      const next = [
        {
          boardId: activeBoardId,
          nodeId: node.id,
          title: node.title || KIND_META[node.kind].label,
          kind: node.kind,
          ts: Date.now(),
        },
        ...prev.filter(
          (r) => !(r.boardId === activeBoardId && r.nodeId === node.id),
        ),
      ].slice(0, 12);
      try {
        window.localStorage.setItem(
          "canvas-recent-cards",
          JSON.stringify(next),
        );
      } catch {
        /* best-effort */
      }
      return next;
    });
  }, [selectedId, activeBoardId]);

  // Cross-board jump from global search: switch board, then focus
  // the card once its board data has landed.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.boardId !== activeBoardId) return;
    const node = nodeById.get(pending.nodeId);
    if (!node) return;
    pendingFocusRef.current = null;
    const t = window.setTimeout(() => focusNode(node), 80);
    return () => window.clearTimeout(t);
  }, [activeBoardId, nodeById, focusNode]);

  const jumpToCard = useCallback(
    (boardId: number, nodeId: number) => {
      setShowSearch(false);
      if (boardId === activeBoardId) {
        const node = nodeById.get(nodeId);
        if (node) focusNode(node);
        return;
      }
      pendingFocusRef.current = { boardId, nodeId };
      setBoardId(boardId);
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    },
    [activeBoardId, nodeById, focusNode, setSelectedId],
  );

  // Step to the previous / next card-search hit: smooth-focus it
  // (focusNode animates the viewport and highlights the card). On
  // phones the asset panel covers the canvas, so close it first and
  // let the floating capsule carry on the navigation.
  const stepCardSearch = (delta: number) => {
    if (!cardSearchNav || cardSearchNav.boardId !== activeBoardId) return;
    const liveIds = cardSearchNav.hitIds.filter((id) => nodeById.has(id));
    const nextId = nextSearchHitId(liveIds, cardSearchNav.currentId, delta);
    setCardSearchNav({ ...cardSearchNav, hitIds: liveIds, currentId: nextId });
    if (nextId == null) return;
    const node = nodeById.get(nextId);
    if (!node) return;
    if (window.innerWidth < 640) {
      setShowAssets(false);
      window.setTimeout(() => focusNode(node), 230);
    } else {
      focusNode(node);
    }
  };

  // First open of a board with cards: frame them all (instantly —
  // the cards themselves stagger in, 35ms apart, capped so the
  // whole cascade stays inside the 500ms stagger budget).
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending) return;
    if (fittedBoardsRef.current.has(activeBoardId)) return;
    fittedBoardsRef.current.add(activeBoardId);
    if (nodes.length > 0) {
      setStaggerBoardId(activeBoardId);
      const t = window.setTimeout(() => setStaggerBoardId(null), 900);
      const raf = requestAnimationFrame(() => fitAll(false));
      return () => {
        window.clearTimeout(t);
        cancelAnimationFrame(raf);
      };
    }
  }, [activeBoardId, boardQuery.isPending]);

  return { detectDuplicates, logClient, mergeDuplicateGroup, focusNode, jumpToCard, stepCardSearch };
}

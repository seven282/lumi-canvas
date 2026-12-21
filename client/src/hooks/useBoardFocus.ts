// Duplicates + focus, split from useBoardActions.ts.
import { api } from "../api";
import { clamp } from "../lib/primitives";
import { hasCardImage } from "../lib/card-layers";
import { mergeDuplicateData } from "../lib/reliability";
import { nextSearchHitId } from "../lib/search-hits";
import { imageAverageHash, hashDistance } from "../lib/image-hash-annotations";
import { KIND_META } from "../lib/kind-meta";
import { isHidden } from "../lib/node-utils";
import type { CanvasNode, DuplicateGroup, CanvasEdge } from "../lib/types";
import { duplicateGroupInfo } from "../lib/asset-compare";
import { applyNodeEdgePatch } from "../lib/board-patch";
import { DUPLICATE_NEAR_DISTANCE } from "../lib/constants";
import { useCallback, useEffect } from "react";
import type { BoardActionsProps } from "./board-actions-props";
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

  // Duplicate detection: shared blobs, then perceptual hash.
  const detectDuplicates = useCallback(async () => {
    const imageNodes = nodes.filter((n) => hasCardImage(n));
    const scope = boardQuery.data?.truncated ? "（只检测已加载视口）" : "";
    if (imageNodes.length < 2) {
      showNotice(`图片卡还不到两张，没有可检测的重复${scope}`);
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
        byBlob.set(n.imageBlobKey, [...(byBlob.get(n.imageBlobKey) ?? []), n,]);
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
      // Classify: same file / picture / near-duplicate.
      const dupes: DuplicateGroup[] = [...groups.values()]
        .filter((g) => g.length > 1)
        .map((nodes) => {
          const ids = new Set(nodes.map((n) => n.id));
          const distances = pairDistances .filter((p) => ids.has(p.a) && ids.has(p.b)) .map((p) => p.d);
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
          ? `发现 ${dupes.length} 组重复图片，面板里可清理${scope}`
          : `没有发现重复图片${scope}`,
      );
    } finally {
      setDuplicateBusy(false);
    }
  }, [nodes, showNotice, boardQuery.data?.truncated]);

  const logClient = useCallback(
    (action: string, detail: string) => {
      void api
        .logClientActivity({ boardId: activeBoardId, action, detail })
        // Failed log write must never break the action.
        .catch(() => undefined);
    },
    [activeBoardId],
  );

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
        setDuplicateGroups((prev) => prev ? prev.filter((g) => g.nodes !== group) : prev,);
        const patched = patchBoard(
          (old) => applyNodeEdgePatch(old, {
            removeNodeIds: extras.map((n) => n.id),
            edges: rewired,
            nodePatches: new Map([[keeper.id, { data: merged, updatedAt: keeperUpdatedAt, }]]),
          }),
          revDelta,
        );
        if (!patched) invalidateBoard("no-cache-fallback");
        logClient("合并重复图片", `保留「${keeper.title || "未命名"}」，合并 ${extras.length} 张`);
        showNotice(`已合并到「${keeper.title || "未命名"}」：标签、字段和连线都保留，多余 ${extras.length} 张进了回收站`);
      } catch {
        showNotice("合并失败，卡片还在，请再试一次", { kind: "error" });
        invalidateBoard("merge-partial-failure");
      } finally {
        setDuplicateMerging(false);
      }
    },
    [activeBoardId, duplicateMerging, edges, invalidateBoard, patchBoard, logClient, showNotice],
  );

  const focusBox = useCallback(
    (box: Pick<CanvasNode, "x" | "y" | "w" | "h">, id: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const k = clamp(viewport.k, 0.7, 1.1);
      animateViewport({ k,
        x: rect.width / 2 - (box.x + box.w / 2) * k,
        y: (window.innerWidth < 640 ? rect.height * 0.2 : rect.height / 2) -
          (box.y + box.h / 2) * k });
      setSelectedId(id);
      setSelectedEdgeId(null);
      setHighlightId(id);
      window.setTimeout(() => setHighlightId((cur) => (cur === id ? null : cur)), 1900,);
    },
    [viewport.k, animateViewport, setSelectedId],
  );
  const focusNode = useCallback(
    (node: CanvasNode) => {
      if (isHidden(node))
        updateNode.mutate({ id: node.id, data: { ...node.data, hidden: "" }, });
      focusBox(node, node.id);
    },
    [focusBox, updateNode],
  );

  // 最近使用 for the search palette's empty-query view.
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
        ...prev.filter((r) => !(r.boardId === activeBoardId && r.nodeId === node.id),),
      ].slice(0, 12);
      try {
        window.localStorage.setItem("canvas-recent-cards", JSON.stringify(next),);
      } catch {
        /* best-effort */
      }
      return next;
    });
  }, [selectedId, activeBoardId]);

  // Search jump via geometry so pan sync loads non-resident card.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.boardId !== activeBoardId || boardQuery.isPending) return;
    const node = nodeById.get(pending.nodeId);
    if (node) {
      pendingFocusRef.current = null;
      const t = window.setTimeout(() => focusNode(node), 80);
      return () => window.clearTimeout(t);
    }
    if (pending.box && !pending.moved) {
      pending.moved = true;
      focusBox(pending.box, pending.nodeId);
    } else if (!pending.box) {
      pendingFocusRef.current = null;
      showNotice("这张卡不在已加载视口，搜到后点资产结果可定位", { kind: "info" });
    }
  }, [activeBoardId, nodeById, focusNode, focusBox, boardQuery.isPending, showNotice]);

  const jumpToCard = useCallback(
    (boardId: number, nodeId: number, box?: Pick<CanvasNode, "x" | "y" | "w" | "h">) => {
      setShowSearch(false);
      if (boardId === activeBoardId) {
        const node = nodeById.get(nodeId);
        if (node) focusNode(node);
        else if (box) {
          pendingFocusRef.current = { boardId, nodeId, box, moved: true };
          focusBox(box, nodeId);
        } else showNotice("这张卡不在已加载视口，搜到后点资产结果可定位", { kind: "info" });
        return;
      }
      pendingFocusRef.current = { boardId, nodeId, box };
      setBoardId(boardId);
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    },
    [activeBoardId, nodeById, focusNode, focusBox, setSelectedId, showNotice],
  );

  // Step search hits with smooth focus; on phones close the asset panel first, capsule carries navigation.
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

  // First open: frame all cards; stagger-in capped at 500ms.
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending) return;
    if (fittedBoardsRef.current.has(activeBoardId)) return;
    fittedBoardsRef.current.add(activeBoardId);
    if (nodes.length > 0) {
      setStaggerBoardId(activeBoardId);
      const t = window.setTimeout(() => setStaggerBoardId(null), 900);
      const raf = boardQuery.data?.truncated ? 0
        : requestAnimationFrame(() => fitAll(false));
      return () => {
        window.clearTimeout(t);
        cancelAnimationFrame(raf);
      };
    }
  }, [activeBoardId, boardQuery.isPending]);

  return { detectDuplicates, logClient, mergeDuplicateGroup, focusNode, jumpToCard, stepCardSearch };
}

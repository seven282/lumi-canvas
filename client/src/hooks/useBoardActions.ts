// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type CardSearchNav } from "../components/panels/AssetPanels";
import { serializeDesign, defaultDesign } from "../lib/ui-design";
import { clamp, hasCardImage, mergeDuplicateData, nextSearchHitId } from "../lib/core";
import { imageAverageHash, hashDistance } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { prefersReducedMotion } from "../lib/motion";
import { frameMembers, isLayerLocked, isHidden } from "../lib/node-utils";
import { textStyleOf, measureTextHeight, type TextStyle, textStyleData } from "../lib/text-style";
import { type CanvasEdge, type CanvasNode, type DuplicateGroup, type Kind, type Viewport } from "../lib/types";
import { duplicateGroupInfo } from "../lib/asset-compare";
import { DUPLICATE_NEAR_DISTANCE } from "../lib/constants";
import { useQuery, useMutation, type UseQueryResult, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useBoardActions(props: {
  activeBoardId: number | null;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  boardQuery: UseQueryResult<{ nodes: CanvasNode[]; edges: CanvasEdge[]; }, Error>;
  canvasRef: RefObject<HTMLDivElement | null>;
  cardSearchNav: CardSearchNav | null;
  connectFromId: number | null;
  duplicateMerging: boolean;
  edges: CanvasEdge[];
  fittedBoardsRef: RefObject<Set<number>>;
  flushInspector: () => Promise<boolean>;
  invalidateBoard: () => void;
  lastSavedUpdatedAtRef: RefObject<Map<number, string>>;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  pendingFocusRef: RefObject<{ boardId: number; nodeId: number; } | null>;
  queryClient: QueryClient;
  runEdit: <T>(action: "updateNode" | "deleteNode" | "createEdge" | "deleteEdge" | "updateEdgeLabel" | "batchUpdateNodes" | "deleteNodes", args: Record<string, unknown>, label: string, fn: () => Promise<T>, queuedResult: T) => Promise<T>;
  selectedId: number | null;
  selectedIds: number[];
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setCardSearchNav: Dispatch<SetStateAction<CardSearchNav | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setDuplicateBusy: Dispatch<SetStateAction<boolean>>;
  setDuplicateGroups: Dispatch<SetStateAction<DuplicateGroup[] | null>>;
  setDuplicateMerging: Dispatch<SetStateAction<boolean>>;
  setEditingTextId: Dispatch<SetStateAction<number | null>>;
  setFreshEdgeId: Dispatch<SetStateAction<number | null>>;
  setGeneratingId: Dispatch<SetStateAction<number | null>>;
  setHighlightId: Dispatch<SetStateAction<number | null>>;
  setLayoutAnimating: Dispatch<SetStateAction<boolean>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setRecentCards: Dispatch<SetStateAction<{ boardId: number; nodeId: number; title: string; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; ts: number; }[]>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  setShowTopMore: Dispatch<SetStateAction<boolean>>;
  setStaggerBoardId: Dispatch<SetStateAction<number | null>>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  showError: (text: string, retry?: (() => void) | undefined) => void;
  showHistory: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  undo: () => void;
  undoDelete: (ids: number[]) => void;
  viewport: Viewport;
}) {
  const {
    activeBoardId, animateViewport, boardQuery, canvasRef, cardSearchNav, connectFromId,
    duplicateMerging, edges, fittedBoardsRef, flushInspector, invalidateBoard, lastSavedUpdatedAtRef,
    markFreshNode, nodeById, nodes, pendingFocusRef, queryClient, runEdit,
    selectedId, selectedIds, setBoardId, setCardSearchNav, setConnectFromId, setDuplicateBusy,
    setDuplicateGroups, setDuplicateMerging, setEditingTextId, setFreshEdgeId, setGeneratingId, setHighlightId,
    setLayoutAnimating, setOverrides, setRecentCards, setSelectedEdgeId, setSelectedId, setSelection,
    setShowAssets, setShowSearch, setShowTopMore, setStaggerBoardId, setViewport, showError,
    showHistory, showNotice, syncQuery, undo, undoDelete, viewport,
  } = props;
  const snapshotsQuery = useQuery({
    queryKey: ["snapshots", activeBoardId],
    queryFn: () => api.listSnapshots({ boardId: activeBoardId ?? 0 }),
    enabled: showHistory && activeBoardId != null,
    retry: 1,
  });

  const createNode = useMutation({
    mutationFn: (args: Parameters<typeof api.createNode>[0]) => api.createNode(args),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      if (node.kind === "text") setEditingTextId(node.id);
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("新建卡片失败，内容没丢", () => createNode.mutate(args)),
  });
  const updateNode = useMutation({
    mutationFn: (args: Parameters<typeof api.updateNode>[0]) =>
      runEdit(
        "updateNode",
        args as Record<string, unknown>,
        "保存卡片",
        () => api.updateNode(args),
        { ok: true as const, updatedAt: args.expectedUpdatedAt ?? "" },
      ),
    onSuccess: (result, args) => {
      if (result.updatedAt) {
        lastSavedUpdatedAtRef.current.set(args.id, result.updatedAt);
      }
      invalidateBoard();
    },
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => {
            void boardQuery.refetch();
            void syncQuery.refetch();
          },
        });
        return;
      }
      showError(message || "保存失败，内容还在", () =>
        updateNode.mutate(args),
      );
    },
  });
  const deleteNode = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteNode", { id }, "删除卡片", () => api.deleteNode({ id }), {
        ok: true as const,
      }),
    onSuccess: (_d, id) => {
      if (selectedId === id) setSelectedId(null);
      if (connectFromId === id) setConnectFromId(null);
      showNotice("已移入回收站", {
        actionLabel: "撤销",
        onAction: () => undoDelete([id]),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除失败", () => deleteNode.mutate(id)),
  });
  const duplicateNode = useMutation({
    mutationFn: (id: number) => api.duplicateNode({ id }),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      markFreshNode(node.id);
      showNotice("已复制一张");
      invalidateBoard();
    },
    onError: (_e, id) => showError("复制失败", () => duplicateNode.mutate(id)),
  });
  const removeNodeImage = useMutation({
    mutationFn: (id: number) => api.clearImage({ nodeId: id }),
    onSuccess: () => {
      showNotice("图片已移除");
      invalidateBoard();
    },
    onError: () => showNotice("移除失败，请再试一次"),
  });
  const saveNodeTemplate = useCallback(
    async (node: CanvasNode) => {
      await flushInspector();
      try {
        await api.saveTemplate({ nodeId: node.id, name: node.title.trim() });
        showNotice("已存为模板，在左侧「更多工具 → 卡片模板」里可跨项目复用");
      } catch {
        showNotice("存为模板失败，请再试一次");
      }
    },
    [flushInspector, showNotice],
  );
  const createEdge = useMutation({
    mutationFn: (args: Parameters<typeof api.createEdge>[0]) =>
      runEdit(
        "createEdge",
        args as Record<string, unknown>,
        "连线",
        () => api.createEdge(args),
        { id: -1 },
      ),
    onSuccess: ({ id }) => {
      // The new edge draws itself from source to target, then the
      // draw class comes off so selection dashes work normally.
      setFreshEdgeId(id);
      window.setTimeout(
        () => setFreshEdgeId((cur) => (cur === id ? null : cur)),
        520,
      );
      if (id > 0) showNotice("连上了");
      invalidateBoard();
    },
    onError: (_e, args) => showError("连线失败", () => createEdge.mutate(args)),
  });
  const deleteEdge = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteEdge", { id }, "删除连线", () => api.deleteEdge({ id }), {
        ok: true as const,
      }),
    onSuccess: () => {
      setSelectedEdgeId(null);
      showNotice("连线已删除", {
        actionLabel: "撤销",
        onAction: () => undo(),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除连线失败", () => deleteEdge.mutate(id)),
  });
  const uploadImage = useMutation({
    mutationFn: (args: Parameters<typeof api.uploadImage>[0]) => api.uploadImage(args),
    onSuccess: () => {
      showNotice("参考图已放上卡片");
      invalidateBoard();
    },
    onError: (e, args) =>
      showError(e instanceof Error ? e.message : "上传失败", () =>
        uploadImage.mutate(args),
      ),
  });

  const generateFromCard = useMutation({
    mutationFn: (args: Parameters<typeof api.generateFromCard>[0]) =>
      api.generateFromCard(args),
    onMutate: (args) => setGeneratingId(args.sourceNodeId),
    onSuccess: ({ node, referenceUsed }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      showNotice(`生成好了，新卡「${node.title}」已落到画布上${referenceUsed ? "（已带参考图）" : ""}`);
      invalidateBoard();
      window.setTimeout(
        () => revealSpot(node.x, node.y, node.w, node.h),
        60,
      );
    },
    onError: (e, args) =>
      showError(
        e instanceof Error ? e.message : "生成失败，请换个描述再试",
        () => generateFromCard.mutate(args),
      ),
    onSettled: () => setGeneratingId(null),
  });

  const batchUpdateNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.batchUpdateNodes>[0]) =>
      runEdit(
        "batchUpdateNodes",
        args as Record<string, unknown>,
        "批量保存",
        () => api.batchUpdateNodes(args),
        { ok: true as const },
      ),
    onSuccess: invalidateBoard,
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => void boardQuery.refetch(),
        });
        return;
      }
      showError("批量移动保存失败", () => batchUpdateNodes.mutate(args));
    },
  });
  const deleteNodes = useMutation({
    mutationFn: (ids: number[]) =>
      runEdit(
        "deleteNodes",
        { ids },
        "批量删除",
        () => api.deleteNodes({ ids }),
        { deleted: ids.length },
      ),
    onSuccess: (_d, ids) => {
      setSelection(selectedIds.filter((id) => !ids.includes(id)));
      if (connectFromId != null && ids.includes(connectFromId)) {
        setConnectFromId(null);
      }
      showNotice(`已把 ${ids.length} 张卡移入回收站`, {
        actionLabel: "撤销",
        onAction: () => undoDelete(ids),
      });
      invalidateBoard();
    },
    onError: (_e, ids) =>
      showError("批量删除失败", () => deleteNodes.mutate(ids)),
  });
  const cloneNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.cloneNodes>[0]) =>
      api.cloneNodes(args),
    onSuccess: ({ nodes: created }) => {
      setSelection(created.map((n) => n.id));
      setSelectedEdgeId(null);
      showNotice(`已复制 ${created.length} 张卡`);
      invalidateBoard();
    },
    onError: (_e, args) => showError("复制失败", () => cloneNodes.mutate(args)),
  });
  const updateEdgeLabel = useMutation({
    mutationFn: (args: Parameters<typeof api.updateEdgeLabel>[0]) =>
      runEdit(
        "updateEdgeLabel",
        args as Record<string, unknown>,
        "连线标签",
        () => api.updateEdgeLabel(args),
        { ok: true as const },
      ),
    onSuccess: () => {
      showNotice("连线标签已保存");
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("标签保存失败", () => updateEdgeLabel.mutate(args)),
  });
  const createSnapshot = useMutation({
    mutationFn: (name: string) =>
      api.createSnapshot({
        boardId: activeBoardId ?? 0,
        name,
        kind: "manual",
        minIntervalMinutes: 0,
      }),
    onSuccess: () => {
      showNotice("版本已保存");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, name) =>
      showError("保存版本失败", () => createSnapshot.mutate(name)),
  });
  const restoreSnapshot = useMutation({
    mutationFn: (id: number) => api.restoreSnapshot({ id }),
    onSuccess: ({ nodeCount }) => {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
      showNotice(`已恢复到这个版本（${nodeCount} 张卡），恢复前的状态也自动备份了`);
      invalidateBoard();
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (e, id) =>
      showError(e instanceof Error ? e.message : "恢复失败", () =>
        restoreSnapshot.mutate(id),
      ),
  });
  const deleteSnapshot = useMutation({
    mutationFn: (id: number) => api.deleteSnapshot({ id }),
    onSuccess: () => {
      showNotice("版本已删除");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, id) =>
      showError("删除版本失败", () => deleteSnapshot.mutate(id)),
  });

  const centerWorld = useCallback((): { x: number; y: number } => {
    const el = canvasRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = (rect?.width ?? 800) / 2;
    const cy = (rect?.height ?? 600) / 2;
    return {
      x: (cx - viewport.x) / viewport.k,
      y: (cy - viewport.y) / viewport.k,
    };
  }, [viewport]);

  // New cards used to land within 30px of each other at the viewport
  // centre, so a few taps on the dock buried every card under the next.
  // Find the nearest spot to the centre that overlaps nothing.
  const findFreeSpot = useCallback(
    (w: number, h: number, center: { x: number; y: number }) => {
      const gap = 28;
      const overlaps = (x: number, y: number) =>
        nodes.some(
          (n) =>
            n.kind !== "frame" &&
            x < n.x + n.w + gap &&
            x + w + gap > n.x &&
            y < n.y + n.h + gap &&
            y + h + gap > n.y,
        );
      const baseX = center.x - w / 2;
      const baseY = center.y - h / 2;
      if (!overlaps(baseX, baseY)) return { x: baseX, y: baseY };
      const step = 64;
      for (let ring = 1; ring <= 28; ring++) {
        const offsets: { dx: number; dy: number }[] = [];
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) === ring) {
              offsets.push({ dx: i * step, dy: j * step });
            }
          }
        }
        offsets.sort(
          (a, b) => a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy),
        );
        for (const o of offsets) {
          if (!overlaps(baseX + o.dx, baseY + o.dy)) {
            return { x: baseX + o.dx, y: baseY + o.dy };
          }
        }
      }
      return { x: baseX, y: baseY };
    },
    [nodes],
  );

  // If the free spot fell outside the visible area (behind the header
  // or the bottom dock counts as outside), pan so the new card is seen.
  const revealSpot = useCallback(
    (x: number, y: number, w: number, h: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const sx = x * viewport.k + viewport.x;
      const sy = y * viewport.k + viewport.y;
      const bottomInset = rect.width < 640 ? 150 : 24;
      if (
        sx < 16 ||
        sy < 84 ||
        sx + w * viewport.k > rect.width - 16 ||
        sy + h * viewport.k > rect.height - bottomInset
      ) {
        // Glide to the new card so the user sees where it landed.
        animateViewport({
          k: viewport.k,
          x: rect.width / 2 - (x + w / 2) * viewport.k,
          y: rect.height / 2 - (y + h / 2) * viewport.k,
        });
      }
    },
    [viewport, animateViewport],
  );

  const addNode = useCallback(
    (
      kind: Kind,
      at?: { x: number; y: number },
      opts?: { data?: Record<string, string>; w?: number; h?: number; title?: string },
    ) => {
      if (activeBoardId == null) return;
      const meta = KIND_META[kind];
      const w = opts?.w ?? meta.w;
      const h = opts?.h ?? meta.h;
      const spot = at
        ? kind === "text"
          ? { x: at.x, y: at.y }
          : { x: at.x - w / 2, y: at.y - h / 2 }
        : findFreeSpot(w, h, centerWorld());
      if (!at) revealSpot(spot.x, spot.y, w, h);
      const shotCount = nodes.filter((n) => n.kind === "shot").length;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      const title =
        opts?.title ??
        (kind === "shot"
          ? `镜头 ${String(shotCount + 1).padStart(2, "0")}`
          : kind === "frame"
            ? `分组 ${frameCount + 1}`
            : meta.defaultTitle);
      createNode.mutate({
        boardId: activeBoardId,
        kind,
        title,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
        w,
        h,
        color: meta.color,
        data: {
          ...(meta.defaultData ?? {}),
          ...(kind === "ui" && !opts?.data?.uiDesign
            ? { uiDesign: serializeDesign(defaultDesign("phone", "ios-light")) }
            : {}),
          ...(opts?.data ?? {}),
        },
        ...(kind === "frame" ? { z: 0 } : {}),
      });
    },
    [activeBoardId, centerWorld, createNode, findFreeSpot, nodes, revealSpot],
  );

  // Inline text editing commit: empty new text removes itself
  // (Figma behaviour); title follows the first line so asset list /
  // search stay meaningful; height re-derives from content.
  const commitTextEdit = useCallback(
    (node: CanvasNode, raw: string) => {
      setEditingTextId((cur) => (cur === node.id ? null : cur));
      const text = raw.replace(/\s+$/, "");
      const hadText = (node.data.text ?? "").trim().length > 0;
      if (text.trim().length === 0 && !hadText) {
        deleteNode.mutate(node.id);
        showNotice("文字为空，已移除");
      } else if (text.trim().length === 0) {
        showNotice("文字不能为空，已保留原文");
      } else if (text !== (node.data.text ?? "")) {
        const style = textStyleOf(node.data);
        updateNode.mutate({
          id: node.id,
          title: (text.split("\n")[0] ?? "文字").slice(0, 80) || "文字",
          data: { ...node.data, text },
          h: measureTextHeight(text, node.w, style),
        });
      }
    },
    [deleteNode, updateNode, showNotice],
  );

  const updateTextStyle = useCallback(
    (node: CanvasNode, patch: Partial<TextStyle>) => {
      const style = { ...textStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...textStyleData(style) },
        h: measureTextHeight(node.data.text ?? "", node.w, style),
      });
    },
    [updateNode],
  );

  const fitAll = useCallback(
    (animate = true) => {
    const el = canvasRef.current;
    if (!el || nodes.length === 0) {
      if (animate) animateViewport({ x: 40, y: 30, k: 1 });
      else setViewport({ x: 40, y: 30, k: 1 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) return;
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...nodes.map((n) => n.y + n.h));
    // Frame inside the chrome: header pills on top, dock + zoom below.
    const narrow = rect.width < 640;
    const sideInset = narrow ? 76 : 88;
    const topInset = 84;
    const bottomInset = narrow ? 96 : 72;
    const k = clamp(
      Math.min(
        (rect.width - sideInset * 2) / (maxX - minX),
        (rect.height - topInset - bottomInset) / (maxY - minY),
      ),
      0.12,
      1.4,
    );
    const target = {
      k,
      x: rect.width / 2 - ((minX + maxX) / 2) * k,
      y:
        topInset +
        (rect.height - topInset - bottomInset) / 2 -
        ((minY + maxY) / 2) * k,
    };
    if (animate) animateViewport(target);
    else setViewport(target);
    },
    [nodes, animateViewport],
  );

  const tidyLayout = useCallback(
    (mode: "type" | "grid" | "rows" = "type") => {
    const framedIds = new Set<number>();
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      for (const m of frameMembers(f, nodes)) framedIds.add(m.id);
    }
    const lockedCount = nodes.filter(
      (n) => n.kind !== "frame" && isLayerLocked(n),
    ).length;
    const tidyNodes = nodes.filter(
      (n) =>
        n.kind !== "frame" &&
        n.kind !== "shape" &&
        !framedIds.has(n.id) &&
        !isLayerLocked(n),
    );
    if (tidyNodes.length === 0) {
      showNotice(
        nodes.length === 0
          ? "画布还是空的，先建一张卡"
          : lockedCount > 0
            ? "卡片都锁定了，先解锁再排齐"
            : "卡片都在分组框里，分组内不参与排齐",
      );
      return;
    }
    if (nodes.length === 0) {
      showNotice("画布还是空的，先建一张卡");
      return;
    }
    const order: Kind[] = [
      "text",
      "ui",
      "subject",
      "character",
      "audio",
      "lottie",
      "image",
      "ipadapter",
      "instantid",
      "prompt",
      "shot",
      "comment",
      "note",
    ];
    const byKindThenTitle = [...tidyNodes].sort(
      (a, b) =>
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
    );
    const planned = new Map<number, { x: number; y: number }>();
    if (mode === "grid") {
      // Even grid, reading order by type then title (镜头 01, 02, 03…).
      const cols = Math.max(1, Math.ceil(Math.sqrt(byKindThenTitle.length)));
      const cellW = Math.max(...byKindThenTitle.map((n) => n.w)) + 48;
      const cellH = Math.max(...byKindThenTitle.map((n) => n.h)) + 48;
      byKindThenTitle.forEach((n, i) => {
        planned.set(n.id, {
          x: (i % cols) * cellW,
          y: Math.floor(i / cols) * cellH,
        });
      });
    } else if (mode === "rows") {
      // One row per type: 人物一排、表情/参考图一排、镜头一排…
      let y = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let x = 0;
        const rowH = Math.max(...group.map((n) => n.h));
        for (const n of group) {
          planned.set(n.id, { x, y });
          x += n.w + 48;
        }
        y += rowH + 72;
      }
    } else {
      let x = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let y = 0;
        const colW = Math.max(...group.map((n) => n.w));
        for (const n of group) {
          planned.set(n.id, { x, y });
          y += n.h + 44;
        }
        x += colW + 84;
      }
    }
    // Cards glide to their slots (overrides + left/top transition)
    // while the server saves the same positions; the eye can follow
    // each card instead of the whole board teleporting.
    const moved = tidyNodes.filter((n) => {
      const pos = planned.get(n.id);
      return pos && (pos.x !== n.x || pos.y !== n.y);
    });
    const applyTidy = () => {
      setOverrides((prev) => {
        const next = { ...prev };
        for (const n of moved) {
          const pos = planned.get(n.id);
          if (pos) next[n.id] = { x: pos.x, y: pos.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({
        updates: moved.flatMap((n) => {
          const pos = planned.get(n.id);
          return pos ? [{ id: n.id, x: pos.x, y: pos.y }] : [];
        }),
      });
    };
    if (moved.length > 0 && !prefersReducedMotion()) {
      setLayoutAnimating(true);
      window.setTimeout(() => setLayoutAnimating(false), 560);
      // One beat with the transition class on, then move: changing
      // left/top in the same frame as adding the transition would
      // teleport instead of glide.
      window.setTimeout(applyTidy, 40);
    } else {
      applyTidy();
    }
    const el = canvasRef.current;
    if (el) {
      const maxX = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.x ?? n.x) + n.w));
      const maxY = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.y ?? n.y) + n.h));
      const narrow = el.clientWidth < 640;
      const sideInset = narrow ? 76 : 88;
      const topInset = 84;
      const bottomInset = narrow ? 96 : 72;
      const k = clamp(
        Math.min(
          (el.clientWidth - sideInset * 2) / maxX,
          (el.clientHeight - topInset - bottomInset) / maxY,
        ),
        0.12,
        1.2,
      );
      animateViewport({
        k,
        x: el.clientWidth / 2 - (maxX / 2) * k,
        y:
          topInset +
          (el.clientHeight - topInset - bottomInset) / 2 -
          (maxY / 2) * k,
      });
    }
    showNotice(
      (mode === "grid"
        ? "已网格排版：按类型和名称顺序"
        : mode === "rows"
          ? "已按类型横排：人物一排、镜头一排"
          : "已按类型排齐：人物在左，镜头在右") +
        (lockedCount > 0 ? `；${lockedCount} 张锁定卡没动` : ""),
    );
    },
    [nodes, batchUpdateNodes, showNotice, animateViewport],
  );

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
        await api.updateNode({ id: keeper.id, data: merged });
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
            await api.createEdge({ boardId: activeBoardId, fromId, toId, label: e.label ?? "" });
          }
          await api.deleteEdge({ id: e.id });
        }
        await api.deleteNodes({ ids: extras.map((n) => n.id) });
        setDuplicateGroups((prev) =>
          prev ? prev.filter((g) => g.nodes !== group) : prev,
        );
        invalidateBoard();
        logClient("合并重复图片", `保留「${keeper.title || "未命名"}」，合并 ${extras.length} 张`);
        showNotice(`已合并到「${keeper.title || "未命名"}」：标签、字段和连线都保留，多余 ${extras.length} 张进了回收站`);
      } catch {
        showNotice("合并失败，卡片还在，请再试一次", { kind: "error" });
        invalidateBoard();
      } finally {
        setDuplicateMerging(false);
      }
    },
    [activeBoardId, duplicateMerging, edges, invalidateBoard, logClient, showNotice],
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

  return { snapshotsQuery, createNode, updateNode, deleteNode, duplicateNode, removeNodeImage, saveNodeTemplate, createEdge, deleteEdge, uploadImage, generateFromCard, batchUpdateNodes, deleteNodes, cloneNodes, updateEdgeLabel, createSnapshot, restoreSnapshot, deleteSnapshot, centerWorld, findFreeSpot, revealSpot, addNode, commitTextEdit, updateTextStyle, fitAll, tidyLayout, detectDuplicates, logClient, mergeDuplicateGroup, focusNode, jumpToCard, stepCardSearch };
}

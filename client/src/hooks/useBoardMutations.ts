// Component engineering (v1.3.3): board mutations split verbatim from
// useBoardActions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { patchBoardData, removeBoardEdges, removeBoardNodes, upsertBoardEdges, upsertBoardNodes } from "../lib/board-patch";
import type { BoardData, CanvasNode } from "../lib/types";
import { useMutation } from "@tanstack/react-query";
import { useSnapshotMutations } from "./useSnapshotMutations";
import { useCallback } from "react";
import type { BoardActionsProps } from "./useBoardActions";
export function useBoardMutations(props: BoardActionsProps) {
  const {
    activeBoardId, boardQuery, connectFromId, flushInspector, invalidateBoard, lastSavedUpdatedAtRef,
    markFreshNode, nodes, queryClient, runEdit, selectedId, selectedIds, setConnectFromId,
    setEditingTextId, setFreshEdgeId, setGeneratingId, setSelectedEdgeId, setSelectedId, setSelection,
    showError, showHistory, showNotice, syncQuery, undo, undoDelete,
    animateViewport, canvasRef, viewport,
  } = props;
  // Local cache patch (item 13, lib/board-patch): patch cached
  // board + invalidate only workspace counts.
  const patchBoardNodes = (patches: Map<number, Partial<CanvasNode>>): boolean => {
    if (activeBoardId == null) return false;
    let patched = false;
    queryClient.setQueryData<BoardData>(["board", activeBoardId], (old) => {
      const next = patchBoardData(old, patches);
      if (next) patched = true;
      return next ?? old;
    });
    if (patched) void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    return patched;
  };
  // Local patch instead of whole-board refetch (item 48);
  // falls back to invalidateBoard with no cached board.
  const applyBoardPatch = (
    fn: (old: BoardData | undefined) => BoardData | null,
    // Mirror server touchBoard rev bump (item 40) for undo.
    revDelta = 0,
  ): boolean => {
    if (activeBoardId == null) return false;
    let patched = false;
    queryClient.setQueryData<BoardData>(["board", activeBoardId], (old) => {
      const next = fn(old);
      if (next) patched = true;
      return next ? { ...next, rev: next.rev + revDelta } : old;
    });
    if (patched) void queryClient.invalidateQueries({ queryKey: ["workspace"] });
    return patched;
  };
  const { snapshotsQuery, createSnapshot, restoreSnapshot, deleteSnapshot } =
    useSnapshotMutations({
      activeBoardId, boardQuery, invalidateBoard, queryClient,
      setConnectFromId, setSelectedEdgeId, setSelectedId,
      showError, showHistory, showNotice,
    });

  const createNode = useMutation({
    mutationFn: (args: Parameters<typeof api.createNode>[0]) => api.createNode(args),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      if (node.kind === "text") setEditingTextId(node.id);
      if (!applyBoardPatch((old) => upsertBoardNodes(old, [node]), 1)) {
        invalidateBoard();
      }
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
      const { id, expectedUpdatedAt: _expected, ...rest } = args;
      const patch: Partial<CanvasNode> = { ...rest, ...(result.updatedAt ? { updatedAt: result.updatedAt } : {}) };
      if (!patchBoardNodes(new Map([[id, patch]]))) invalidateBoard();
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
        ok: true as const, deleted: true,
      }),
    onSuccess: (_d, id) => {
      if (selectedId === id) setSelectedId(null);
      if (connectFromId === id) setConnectFromId(null);
      showNotice("已移入回收站", {
        actionLabel: "撤销",
        onAction: () => undoDelete([id]),
      });
      if (!applyBoardPatch((old) => removeBoardNodes(old, [id]))) {
        invalidateBoard();
      }
    },
    onError: (_e, id) => showError("删除失败", () => deleteNode.mutate(id)),
  });
  const duplicateNode = useMutation({
    mutationFn: (id: number) => api.duplicateNode({ id }),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      markFreshNode(node.id);
      showNotice("已复制一张");
      if (!applyBoardPatch((old) => upsertBoardNodes(old, [node]))) {
        invalidateBoard();
      }
    },
    onError: (_e, id) => showError("复制失败", () => duplicateNode.mutate(id)),
  });
  const removeNodeImage = useMutation({
    mutationFn: (id: number) => api.clearImage({ nodeId: id }),
    onSuccess: (_d, id) => {
      showNotice("图片已移除");
      if (!patchBoardNodes(new Map([[id, {
        imageUrl: null, thumbUrl: null, imageBlobKey: null, thumbBlobKey: null,
      }]]))) invalidateBoard();
    },
    onError: () => showNotice("移除失败，请再试一次"),
  });
  const saveNodeTemplate = useCallback(
    async (node: CanvasNode) => {
      await flushInspector();
      try {
        if (node.kind === "subject") {
          const { auxCount } = await api.saveSubjectAsset({ nodeId: node.id });
          showNotice(`已整包存入主体资产库（主图 + 辅助图 ${auxCount} 张 + 音色），在资产「主体」页签跨项目放入`);
        } else {
          await api.saveTemplate({ nodeId: node.id, name: node.title.trim() });
          showNotice("已存为模板，在左侧「更多工具 → 卡片模板」里可跨项目复用");
        }
      } catch {
        showNotice(node.kind === "subject" ? "存为主体资产包失败，请再试一次" : "存为模板失败，请再试一次");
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
    onSuccess: ({ id }, args) => {
      // The new edge draws itself from source to target, then the
      // draw class comes off so selection dashes work normally.
      setFreshEdgeId(id);
      window.setTimeout(
        () => setFreshEdgeId((cur) => (cur === id ? null : cur)),
        520,
      );
      if (id > 0) showNotice("连上了");
      // Patch locally only when the label is known client-side;
      // a server-defaulted label needs the refetch to show right.
      const patched = id > 0 && args.label != null &&
        applyBoardPatch((old) => upsertBoardEdges(old, [{
          id, fromId: args.fromId, toId: args.toId, label: args.label ?? "",
        }]));
      if (!patched) invalidateBoard();
    },
    onError: (_e, args) => showError("连线失败", () => createEdge.mutate(args)),
  });
  const deleteEdge = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteEdge", { id }, "删除连线", () => api.deleteEdge({ id }), {
        ok: true as const, deleted: true,
      }),
    onSuccess: (_d, id) => {
      setSelectedEdgeId(null);
      showNotice("连线已删除", {
        actionLabel: "撤销",
        onAction: () => undo(),
      });
      if (!applyBoardPatch((old) => removeBoardEdges(old, [id]))) {
        invalidateBoard();
      }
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
      showNotice(`生成好了，新卡「${node.title}」已落到画布上${referenceUsed ? "（参考已转描述）" : ""}`);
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
    onSuccess: (result, args) => {
      const updatedAt = (result as { updatedAt?: string }).updatedAt;
      const patches = new Map<number, Partial<CanvasNode>>();
      for (const u of args.updates) {
        const { id, expectedUpdatedAt: _expected, ...rest } = u;
        const patch: Partial<CanvasNode> = { ...rest };
        if (updatedAt) {
          patch.updatedAt = updatedAt;
          lastSavedUpdatedAtRef.current.set(id, updatedAt);
        }
        patches.set(id, patch);
      }
      if (!patchBoardNodes(patches)) invalidateBoard();
    },
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error", actionLabel: "刷新看最新版",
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
        { ids, boardId: activeBoardId },
        "批量删除",
        () => api.deleteNodes({ ids, boardId: activeBoardId }),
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
      if (!applyBoardPatch((old) => removeBoardNodes(old, ids))) {
        invalidateBoard();
      }
    },
    onError: (_e, ids) =>
      showError("批量删除失败", () => deleteNodes.mutate(ids)),
  });
  const cloneNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.cloneNodes>[0]) =>
      api.cloneNodes(args),
    onSuccess: ({ nodes: created }, args) => {
      setSelection(created.map((n) => n.id));
      setSelectedEdgeId(null);
      showNotice(`已复制 ${created.length} 张卡`);
      const patched = (args.edges?.length ?? 0) === 0 &&
        applyBoardPatch((old) => upsertBoardNodes(old, created), 1);
      if (!patched) invalidateBoard();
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
    onSuccess: (_d, args) => {
      showNotice("连线标签已保存");
      const patched = applyBoardPatch((old) =>
        old
          ? {
              ...old,
              edges: old.edges.map((e) =>
                e.id === args.id ? { ...e, label: args.label } : e),
            }
          : null);
      if (!patched) invalidateBoard();
    },
    onError: (_e, args) =>
      showError("标签保存失败", () => updateEdgeLabel.mutate(args)),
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

  return { snapshotsQuery, createNode, updateNode, deleteNode, duplicateNode, removeNodeImage, saveNodeTemplate, createEdge, deleteEdge, uploadImage, generateFromCard, batchUpdateNodes, deleteNodes, cloneNodes, updateEdgeLabel, createSnapshot, restoreSnapshot, deleteSnapshot, centerWorld, findFreeSpot, revealSpot };
}

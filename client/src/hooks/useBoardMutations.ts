// Component engineering (v1.3.3): board mutations split verbatim from
// useBoardActions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { patchBoardData, patchOrRefetch, upsertBoardEdges } from "../lib/board-patch";
import type { CanvasNode } from "../lib/types";
import { findFreeSpotNear } from "../lib/layout-smart"; import { attachGeneratedThumbnail } from "../lib/generated-thumbnail";
import { useMutation } from "@tanstack/react-query";
import { useSnapshotMutations } from "./useSnapshotMutations";
import { useCallback } from "react";
import type { BoardActionsProps } from "./useBoardActions";
export function useBoardMutations(props: BoardActionsProps) {
  const {
    activeBoardId, boardQuery, connectFromId, flushInspector, invalidateBoard, patchBoard, lastSavedUpdatedAtRef,
    markFreshNode, nodes, queryClient, runEdit, selectedId, selectedIds, setConnectFromId,
    setEditingTextId, setFreshEdgeId, setGeneratingId, setSelectedEdgeId, setSelectedId, setSelection,
    showError, showHistory, showNotice, syncQuery, undo, undoDelete,
    animateViewport, canvasRef, viewport,
  } = props;
  // Local cache patch (review 151, lib/board-patch): every
  // mutation below patches the cached board + workspace counts
  // from what the server returned; invalidateBoard survives
  // only as the no-cache fallback. revDelta mirrors the server
  // rev bump (one per content write) so undo CAS stays exact.
  const patchBoardNodes = (
    patches: Map<number, Partial<CanvasNode>>,
    revDelta = 1,
  ): boolean => patchBoard((old) => patchBoardData(old, patches), revDelta);
  const applyBoardPatch = patchBoard;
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
      patchOrRefetch(patchBoard, invalidateBoard, { nodes: [node] });
    },
    onError: (_e, args) =>
      showError("新建卡片失败，内容没丢", () => createNode.mutate(args)),
  });
  // Review11 P0: the server requires a version stamp on
  // content (title/data) edits; inject the freshest known
  // stamp centrally so every caller is CAS-guarded without
  // each call site remembering. Geometry-only edits stay
  // stamp-free (drags never conflict).
  const stampOf = (id: number) =>
    lastSavedUpdatedAtRef.current.get(id) ??
    nodes.find((n) => n.id === id)?.updatedAt;
  const updateNode = useMutation({
    mutationFn: (raw: Parameters<typeof api.updateNode>[0]) => {
      const args =
        (raw.title !== undefined || raw.data) && !raw.expectedUpdatedAt
          ? { ...raw, expectedUpdatedAt: stampOf(raw.id) }
          : raw;
      return runEdit(
        "updateNode",
        args as Record<string, unknown>,
        "保存卡片",
        () => api.updateNode(args),
        { ok: true as const, updatedAt: args.expectedUpdatedAt ?? "" },
      );
    },
    onSuccess: (result, args) => {
      // Queued offline edits have not bumped the server rev yet
      // (runEdit resolves with the expected stamp, injected or
      // explicit); replay does. Check before recording the new
      // stamp so stampOf still yields the pre-save one.
      const queued =
        !result.updatedAt ||
        result.updatedAt === (args.expectedUpdatedAt ?? stampOf(args.id));
      if (result.updatedAt) {
        lastSavedUpdatedAtRef.current.set(args.id, result.updatedAt);
      }
      const { id, expectedUpdatedAt: _expected, ...rest } = args;
      const patch: Partial<CanvasNode> = { ...rest, ...(result.updatedAt ? { updatedAt: result.updatedAt } : {}) };
      patchOrRefetch(patchBoard, invalidateBoard, { nodePatches: new Map([[id, patch]]) }, queued ? 0 : 1);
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
    onSuccess: (result, id) => {
      if (selectedId === id) setSelectedId(null);
      if (connectFromId === id) setConnectFromId(null);
      if (!result.deleted) {
        // Review #428: another device already deleted it. Remove
        // the stale local copy, but do not offer a fake undo or
        // bump the cached board rev.
        showNotice("这张卡已在其他设备删除", { kind: "info" });
        patchOrRefetch(
          patchBoard, invalidateBoard, { removeNodeIds: [id] }, 0,
        );
        return;
      }
      showNotice("已移入回收站", {
        actionLabel: "撤销",
        onAction: () => undoDelete([id]),
      });
      patchOrRefetch(patchBoard, invalidateBoard, { removeNodeIds: [id] });
    },
    onError: (_e, id) => showError("删除失败", () => deleteNode.mutate(id)),
  });
  const duplicateNode = useMutation({
    mutationFn: (id: number) => api.duplicateNode({ id }),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      markFreshNode(node.id);
      showNotice("已复制一张");
      patchOrRefetch(patchBoard, invalidateBoard, { nodes: [node] });
    },
    onError: (_e, id) => showError("复制失败", () => duplicateNode.mutate(id)),
  });
  const removeNodeImage = useMutation({
    mutationFn: (id: number) => api.clearImage({ nodeId: id }),
    onSuccess: (result, id) => {
      showNotice("图片已移除");
      patchOrRefetch(patchBoard, invalidateBoard, { nodePatches: new Map([[id, {
        imageUrl: null, thumbUrl: null, imageBlobKey: null, thumbBlobKey: null,
        updatedAt: result.updatedAt,
      }]]) });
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
        {
          id: -1, created: false,
          edge: { id: -1, fromId: args.fromId, toId: args.toId, label: args.label ?? "" },
        },
      ),
    onSuccess: ({ id, edge, created }) => {
      // The new edge draws itself from source to target, then the
      // draw class comes off so selection dashes work normally.
      setFreshEdgeId(id);
      window.setTimeout(
        () => setFreshEdgeId((cur) => (cur === id ? null : cur)),
        520,
      );
      if (id > 0) showNotice("连上了");
      // The server returns the stored edge (default label
      // included), so the patch is exact; a duplicate edge or a
      // queued offline edit bumps no rev.
      const patched = id > 0 &&
        applyBoardPatch(
          (old) => upsertBoardEdges(old, [edge]),
          created ? 1 : 0,
        );
      if (!patched) invalidateBoard("no-cache-fallback");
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
      patchOrRefetch(patchBoard, invalidateBoard, { removeEdgeIds: [id] });
    },
    onError: (_e, id) => showError("删除连线失败", () => deleteEdge.mutate(id)),
  });
  const uploadImage = useMutation({
    mutationFn: (args: Parameters<typeof api.uploadImage>[0]) => api.uploadImage(args),
    onSuccess: (result, args) => {
      showNotice("参考图已放上卡片");
      patchOrRefetch(patchBoard, invalidateBoard, { nodePatches: new Map([[args.nodeId, {
        imageUrl: result.imageUrl, thumbUrl: result.thumbUrl,
        imageBlobKey: result.imageBlobKey, thumbBlobKey: result.thumbBlobKey,
        updatedAt: result.updatedAt,
      }]]) });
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
    onSuccess: ({ node, edge, referenceUsed }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      showNotice(`生成好了，新卡「${node.title}」已落到画布上${referenceUsed ? "（参考已转描述）" : ""}`);
      patchOrRefetch(patchBoard, invalidateBoard, { nodes: [node], edges: [edge] });
      attachGeneratedThumbnail(node.id, node.imageBlobKey, node.imageUrl, (patch) =>
        patchOrRefetch(patchBoard, invalidateBoard, { nodePatches: new Map([[node.id, patch]]) }));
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
    mutationFn: (raw: Parameters<typeof api.batchUpdateNodes>[0]) => {
      const args = {
        updates: raw.updates.map((u) =>
          (u.title !== undefined || u.data) && !u.expectedUpdatedAt
            ? { ...u, expectedUpdatedAt: stampOf(u.id) }
            : u,
        ),
      };
      return runEdit(
        "batchUpdateNodes",
        args as Record<string, unknown>,
        "批量保存",
        () => api.batchUpdateNodes(args),
        { ok: true as const },
      );
    },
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
      if (!patchBoardNodes(patches, updatedAt ? 1 : 0)) {
        invalidateBoard("no-cache-fallback");
      }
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
    onSuccess: (result, ids) => {
      setSelection(selectedIds.filter((id) => !ids.includes(id)));
      if (connectFromId != null && ids.includes(connectFromId)) {
        setConnectFromId(null);
      }
      if (result.deleted <= 0) {
        showNotice("这些卡已在其他设备删除", { kind: "info" });
        patchOrRefetch(
          patchBoard, invalidateBoard, { removeNodeIds: ids }, 0,
        );
        return;
      }
      const partial = result.deleted < ids.length;
      showNotice(
        partial
          ? `已把 ${result.deleted} 张卡移入回收站，其余已在其他设备删除`
          : `已把 ${result.deleted} 张卡移入回收站`,
        {
          actionLabel: "撤销",
          onAction: () => undoDelete(ids),
        },
      );
      patchOrRefetch(patchBoard, invalidateBoard, { removeNodeIds: ids });
    },
    onError: (_e, ids) =>
      showError("批量删除失败", () => deleteNodes.mutate(ids)),
  });
  const cloneNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.cloneNodes>[0]) =>
      api.cloneNodes(args),
    onSuccess: ({ nodes: created, edges: createdEdges }) => {
      setSelection(created.map((n) => n.id));
      setSelectedEdgeId(null);
      showNotice(`已复制 ${created.length} 张卡`);
      patchOrRefetch(patchBoard, invalidateBoard, { nodes: created, edges: createdEdges });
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
          : null, 1);
      if (!patched) invalidateBoard("no-cache-fallback");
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

  // New cards used to land on top of each other at the centre;
  // findFreeSpotNear (lib/layout-smart) spirals to a clear spot.
  const findFreeSpot = useCallback(
    (w: number, h: number, center: { x: number; y: number }) =>
      findFreeSpotNear(nodes, w, h, center),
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

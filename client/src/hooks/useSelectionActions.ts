import { type BoardStateSnapshot, nodeToFull, type ShowNotice, type UpdateNodeMutation, type SetSelectionFn, type SetBoolState, type Setter, type DeleteNodesMutation } from "../lib/app-shared";
import { hasCardImage } from "../lib/card-layers";
import { withoutCardLock } from "../lib/card-lock";
import { KIND_META } from "../lib/kind-meta";
import { isFavorite, isPinned, isHidden } from "../lib/node-utils";
import { groupPatches, ungroupPatches } from "../lib/canvas-groups";
import { batchStackPatches, type StackMode } from "../lib/canvas-appearance";
import { CARD_STATUSES, type CardStatusKey } from "../lib/card-status";
import { genSizeOf, genSizePatches } from "../lib/gen-size";
import type { CanvasEdge, CanvasNode, StringMap, NodeMap } from "../lib/types";
import type { UseMutationResult } from "@tanstack/react-query";
import { useMemo, useCallback, useEffect, type RefObject } from "react";

/** Selected nodes in selection order, stale ids dropped. Pure. */
export function selectedNodesOf(
  selectedIds: readonly number[],
  nodeById: ReadonlyMap<number, CanvasNode>,
): CanvasNode[] {
  return selectedIds.map((id) => nodeById.get(id)).filter((n): n is CanvasNode => n != null);
}

/** Clipboard snapshot: selected nodes + only internal edges. Pure. */
export function clipboardSnapshotOf(
  selectedNodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
): BoardStateSnapshot {
  const ids = new Set(selectedNodes.map((n) => n.id));
  return { nodes: [...selectedNodes], edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)) };
}

export function useSelectionActions(props: {
  activeBoardId: number | null;
  batchBarRef: RefObject<HTMLDivElement | null>;
  clipboardRef: RefObject<BoardStateSnapshot | null>;
  cloneNodes: UseMutationResult<{ nodes: CanvasNode[]; }, Error, { boardId: number; nodes: { id: number; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; title: string; x: number; y: number; w: number; h: number; z: number; color: string; data: StringMap; imageBlobKey: string | null; sourceId: number; thumbBlobKey?: string | null | undefined; }[]; edges?: { fromId: number; toId: number; label?: string | undefined; }[] | undefined; dx?: number | undefined; dy?: number | undefined; }, unknown>;
  deleteNode: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  deleteNodes: DeleteNodesMutation;
  edges: CanvasEdge[];
  nodeById: NodeMap;
  nodes: CanvasNode[];
  pasteCountRef: RefObject<number>;
  selectedId: number | null;
  selectedIds: number[];
  setActiveLayerId: Setter<string | null>;
  setSelection: SetSelectionFn;
  setShowBatchAlign: SetBoolState;
  setShowBatchMore: SetBoolState;
  showBatchAlign: boolean;
  showBatchMore: boolean;
  showNotice: ShowNotice;
  updateNode: UpdateNodeMutation;
}) {
  const {
    activeBoardId, batchBarRef, clipboardRef, cloneNodes, deleteNode, deleteNodes,
    edges, nodeById, nodes, pasteCountRef, selectedId, selectedIds, setActiveLayerId,
    setSelection, setShowBatchAlign, setShowBatchMore, showBatchAlign, showBatchMore, showNotice,
    updateNode,
  } = props;
  const selectedNodes = useMemo(() => selectedNodesOf(selectedIds, nodeById), [selectedIds, nodeById],);

  // Pictures in the current selection: the AI composer's reference
  // chips and the capsule's sensed-thumbnail both read this.
  const selectedImageRefs = useMemo(() => selectedNodes.filter((n) => hasCardImage(n)), [selectedNodes],);

  const copySelectionToClipboard = useCallback(() => {
    if (selectedNodes.length === 0) return false;
    clipboardRef.current = clipboardSnapshotOf(selectedNodes, edges);
    pasteCountRef.current = 0;
    return true;
  }, [selectedNodes, edges]);

  const cloneSelection = useCallback(
    (source: BoardStateSnapshot, dx: number, dy: number) => {
      if (activeBoardId == null || source.nodes.length === 0) return;
      cloneNodes.mutate({
        boardId: activeBoardId,
        nodes: source.nodes.map((n) => ({ ...nodeToFull(n), data: withoutCardLock(n.data), sourceId: n.id, })),
        edges: source.edges.map((e) => ({ fromId: e.fromId, toId: e.toId, label: e.label ?? "", })),
        dx,
        dy,
      });
    },
    [activeBoardId, cloneNodes],
  );

  const pasteClipboard = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || clip.nodes.length === 0) {
      showNotice("剪贴板是空的，先选中卡片按 Ctrl+C");
      return;
    }
    pasteCountRef.current += 1;
    const offset = 36 * pasteCountRef.current;
    cloneSelection(clip, offset, offset);
  }, [cloneSelection, showNotice]);

  const duplicateSelection = useCallback(() => {
    if (selectedNodes.length === 0) return;
    const ids = new Set(selectedNodes.map((n) => n.id));
    cloneSelection(
      { nodes: selectedNodes, edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)), },
      36,
      36,
    );
  }, [selectedNodes, edges, cloneSelection]);

  const deleteSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    // Locked cards delete through the same trash flow as any card
    // (recoverable); the lock only guards dragging / resizing.
    if (selectedIds.length === 1 && selectedIds[0] != null) {
      deleteNode.mutate(selectedIds[0]);
    } else {
      deleteNodes.mutate(selectedIds);
    }
  }, [selectedIds, deleteNode, deleteNodes]);

  const toggleFavorite = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makeFav = targets.some((n) => !isFavorite(n));
      for (const n of targets) {
        updateNode.mutate({ id: n.id, data: { ...n.data, favorite: makeFav ? "1" : "" }, });
      }
      showNotice(makeFav ? "已收藏" : "已取消收藏");
    },
    [updateNode, showNotice],
  );

  const togglePin = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makePinned = targets.some((n) => !isPinned(n));
      for (const n of targets) {
        updateNode.mutate({ id: n.id, data: { ...n.data, pinned: makePinned ? "1" : "" }, });
      }
      showNotice(makePinned ? "已置顶，重要卡始终在最上面" : "已取消置顶");
    },
    [updateNode, showNotice],
  );

  // Batch top-bar dropdowns （对齐 / 更多） close on outside tap and when the multi-selection ends.
  useEffect(() => {
    if (!showBatchMore && !showBatchAlign) return;
    const onDown = (e: PointerEvent) => {
      if (
        batchBarRef.current &&
        !batchBarRef.current.contains(e.target as Node)
      ) {
        setShowBatchMore(false);
        setShowBatchAlign(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [showBatchMore, showBatchAlign]);
  useEffect(() => {
    if (selectedIds.length <= 1) {
      setShowBatchMore(false);
      setShowBatchAlign(false);
    }
  }, [selectedIds.length]);

  useEffect(() => { setActiveLayerId(null); }, [selectedId]);

  /** Eye hide/show: mixed hides all, all-hidden shows all;
   *  hiding drops those cards from the selection. */
  const toggleHidden = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const hiding = targets.some((n) => !isHidden(n));
      for (const n of targets) {
        if (isHidden(n) === hiding) continue;
        updateNode.mutate({ id: n.id, data: { ...n.data, hidden: hiding ? "1" : "" }, });
      }
      if (hiding) {
        const gone = new Set(targets.map((n) => n.id));
        const kept = selectedIds.filter((id) => !gone.has(id));
        if (kept.length !== selectedIds.length) setSelection(kept);
      }
      const only = targets.length === 1 ? targets[0] : undefined;
      showNotice(only
        ? hiding
          ? `已隐藏「${only.title || KIND_META[only.kind].label}」，在资产管理里点眼睛恢复`
          : `已显示「${only.title || KIND_META[only.kind].label}」`
        : hiding
          ? `已隐藏 ${targets.length} 张卡，在资产管理里点眼睛恢复`
          : `已显示 ${targets.length} 张卡`);
    },
    [updateNode, selectedIds, setSelection, showNotice],
  );

  /** 编组： one shared groupId — clicking any member later selects and drags the whole group (canvas-groups.ts). */
  const groupSelection = useCallback(
    (targets: CanvasNode[]) => {
      const patches = groupPatches(nodes, targets);
      if (patches.length === 0) return;
      for (const patch of patches) updateNode.mutate(patch);
      showNotice(`已编组 ${patches.length} 张卡，点任意一张整组选中、一起拖动`);
    },
    [nodes, updateNode, showNotice],
  );

  const ungroupSelection = useCallback(
    (targets: CanvasNode[]) => {
      const patches = ungroupPatches(nodes, targets);
      if (patches.length === 0) return;
      for (const patch of patches) updateNode.mutate(patch);
      showNotice(`已解组 ${patches.length} 张卡`);
    },
    [nodes, updateNode, showNotice],
  );

  /** Batch stacking （置顶/置底批量）: move the whole selection above/below every other card, relative order kept. Distinct
   *  from pin （置顶标记）, which only flags importance. */
  const stackSelection = useCallback(
    (targets: CanvasNode[], mode: StackMode) => {
      const patches = batchStackPatches(nodes, targets, mode);
      if (patches.length === 0) {
        showNotice(mode === "front" ? "所选卡已经在最上面了" : "所选卡已经在最下面了");
        return;
      }
      for (const patch of patches) updateNode.mutate(patch);
      showNotice(
        mode === "front"
          ? `已把 ${targets.length} 张卡移到最上面`
          : `已把 ${targets.length} 张卡移到最下面`,
      );
    },
    [nodes, updateNode, showNotice],
  );

  /** Card status marks （卡片状态标记): one workflow state for the whole selection; "" clears the mark. */
  const setCardStatus = useCallback(
    (targets: CanvasNode[], status: CardStatusKey | "") => {
      if (targets.length === 0) return;
      for (const n of targets) {
        updateNode.mutate({ id: n.id, data: { ...n.data, status } });
      }
      const label = CARD_STATUSES.find((s) => s.key === status)?.label;
      showNotice(
        label
          ? `已把 ${targets.length} 张卡标记为「${label}」，看卡片标题旁的徽标`
          : `已清除 ${targets.length} 张卡的状态标记`,
      );
    },
    [updateNode, showNotice],
  );

  /** Batch generation size （生成批量改尺寸): aspect preset for every selected card; the generate panel opens on it. */
  const setGenSize = useCallback(
    (targets: CanvasNode[], key: string) => {
      const patches = genSizePatches(targets, key);
      if (patches.length === 0) {
        if (targets.length > 0) showNotice("所选卡都锁定了位置，解锁后再改生成尺寸");
        return;
      }
      for (const patch of patches) updateNode.mutate(patch);
      const skipped = targets.length - patches.length;
      showNotice(
        `已把 ${patches.length} 张卡的生成尺寸设为 ${genSizeOf(key)?.label}，卡片比例已同步，生成面板会按这个方向出图${skipped > 0 ? `；${skipped} 张锁定卡未改` : ""}`,
      );
    },
    [updateNode, showNotice],
  );

  /** Card due dates （卡片截止日期): one deadline for the whole selection; "" clears it. Badge + kanban read data.due. */
  const setCardDue = useCallback(
    (targets: CanvasNode[], due: string) => {
      if (targets.length === 0) return;
      for (const n of targets) {
        updateNode.mutate({ id: n.id, data: { ...n.data, due } });
      }
      showNotice(
        due
          ? `已把 ${targets.length} 张卡的截止日期设为 ${due}，看卡片标题旁的标记`
          : `已清除 ${targets.length} 张卡的截止日期`,
      );
    },
    [updateNode, showNotice],
  );

  return { selectedNodes, selectedImageRefs, copySelectionToClipboard, pasteClipboard, duplicateSelection, deleteSelection, toggleFavorite, togglePin, toggleHidden, groupSelection, ungroupSelection, stackSelection, setCardStatus, setGenSize, setCardDue };
}

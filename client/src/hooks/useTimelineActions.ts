import { api } from "../api";
import { type ShapeStyle, shapeStyleOf, shapeStyleData } from "../lib/card-layers";
import { KIND_META } from "../lib/kind-meta";
import type { CanvasEdge, CanvasNode } from "../lib/types";
import { type PatchBoard, patchOrRefetch } from "../lib/board-patch";
import { useCallback } from "react";
import type { ShowNotice, UpdateNodeMutation, BatchUpdateNodesMutation, InvalidateBoard } from "../lib/app-shared";

export function useTimelineActions(props: {
  activeBoardId: number | null;
  batchUpdateNodes: BatchUpdateNodesMutation;
  edges: CanvasEdge[];
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  nodes: CanvasNode[];
  showNotice: ShowNotice;
  updateNode: UpdateNodeMutation;
}) {
  const { activeBoardId, batchUpdateNodes, edges, invalidateBoard, patchBoard, showNotice, updateNode } = props;
  // ---- Timeline （时间线） ---
  const reorderShots = useCallback(
    (ordered: CanvasNode[]) => {
      const updates = ordered .map((shot, i) => ({ id: shot.id, data: { ...shot.data, seq: String(i + 1) }, }))
        .filter((_, i) => ordered[i]?.data.seq !== String(i + 1));
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes],
  );

  // ---- Subject / audio reference from a shot ---
  const toggleShotLink = useCallback(
    async (shot: CanvasNode, target: CanvasNode) => {
      if (activeBoardId == null) return;
      const existing = edges.find(
        (e) =>
          (e.fromId === shot.id && e.toId === target.id) ||
          (e.fromId === target.id && e.toId === shot.id),
      );
      try {
        if (existing) {
          const { deleted } = await api.deleteEdge({ id: existing.id });
          showNotice(`已取消引用「${target.title || KIND_META[target.kind].label}」`);
          patchOrRefetch(patchBoard, invalidateBoard, { removeEdgeIds: [existing.id] }, deleted ? 1 : 0);
        } else {
          const { edge, created } = await api.createEdge({ boardId: activeBoardId, fromId: target.id, toId: shot.id });
          showNotice(
            target.kind === "audio"
              ? `音频「${target.title || "音频"}」已连到这一镜，导出分镜会带上`
              : `主体「${target.title || "主体"}」已引用到这一镜，生成时自动拼入一致性提示词`,
          );
          patchOrRefetch(patchBoard, invalidateBoard, { edges: [edge] }, created ? 1 : 0);
        }
      } catch {
        showNotice("操作失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, edges, invalidateBoard, patchBoard, showNotice],
  );

  const updateShapeStyle = useCallback(
    (node: CanvasNode, patch: Partial<ShapeStyle>) => {
      const style = { ...shapeStyleOf(node.data), ...patch };
      updateNode.mutate({ id: node.id, data: { ...node.data, ...shapeStyleData(style) }, });
    },
    [updateNode],
  );

  // ---- Audio upload ---

  return { reorderShots, toggleShotLink, updateShapeStyle };
}

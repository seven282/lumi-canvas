// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type ShapeStyle, shapeStyleOf, shapeStyleData } from "../lib/card-layers";
import { KIND_META } from "../lib/kind-meta";
import { sortedShots } from "../lib/node-utils";
import { type CanvasEdge, type CanvasNode } from "../lib/types";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import { type UseMutationResult } from "@tanstack/react-query";
import { useCallback } from "react";

export function useTimelineActions(props: {
  activeBoardId: number | null;
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  edges: CanvasEdge[];
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  nodes: CanvasNode[];
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
}) {
  const { activeBoardId, batchUpdateNodes, edges, invalidateBoard, patchBoard, nodes, showNotice, updateNode } = props;
  // ---- Timeline （时间线） ---------------------------------------------
  const reorderShots = useCallback(
    (ordered: CanvasNode[]) => {
      const updates = ordered
        .map((shot, i) => ({
          id: shot.id,
          data: { ...shot.data, seq: String(i + 1) },
        }))
        .filter((_, i) => ordered[i]?.data.seq !== String(i + 1));
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes],
  );

  const moveShotInTimeline = useCallback(
    (shot: CanvasNode, dir: -1 | 1) => {
      const shots = sortedShots(nodes);
      const idx = shots.findIndex((n) => n.id === shot.id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= shots.length) return;
      const next = [...shots];
      const [moved] = next.splice(idx, 1);
      if (!moved) return;
      next.splice(target, 0, moved);
      reorderShots(next);
    },
    [nodes, reorderShots],
  );

  // ---- Subject / audio reference from a shot --------------------------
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
          if (!patchBoard(
            (old) => applyNodeEdgePatch(old, { removeEdgeIds: [existing.id] }),
            deleted ? 1 : 0,
          )) invalidateBoard("no-cache-fallback");
        } else {
          const { edge, created } = await api.createEdge({ boardId: activeBoardId, fromId: target.id, toId: shot.id });
          showNotice(
            target.kind === "audio"
              ? `音频「${target.title || "音频"}」已连到这一镜，导出分镜会带上`
              : `主体「${target.title || "主体"}」已引用到这一镜，生成时自动拼入一致性提示词`,
          );
          if (!patchBoard(
            (old) => applyNodeEdgePatch(old, { edges: [edge] }),
            created ? 1 : 0,
          )) invalidateBoard("no-cache-fallback");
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
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...shapeStyleData(style) },
      });
    },
    [updateNode],
  );

  // ---- Audio upload ----------------------------------------------------

  return { reorderShots, moveShotInTimeline, toggleShotLink, updateShapeStyle };
}

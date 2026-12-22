// Whole-board pull for exports (review18 #583): a truncated
// canvas must never silently export a partial backup. Every
// whole-board export awaits this; `complete:false` means the
// caller must refuse and tell the user, not save a partial file.
import { api } from "../api";
import type { ExportScope } from "../lib/app-shared";
import type { CanvasEdge, CanvasNode } from "../lib/types";
import { fetchBoardPaged, wholePullPlan } from "../lib/viewport-merge";
import { useCallback } from "react";
import type { ExportsProps } from "./useExportsProps";

export interface WholeBoard {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  complete: boolean;
}

export function useWholeBoard(props: ExportsProps) {
  const { activeBoard, edges, nodes, serverNodes, showNotice } = props;
  return useCallback(async (scope?: ExportScope): Promise<WholeBoard> => {
    if (scope) return { nodes: scope.nodes, edges: scope.edges, complete: true };
    if (!activeBoard) return { nodes, edges, complete: false };
    if (nodes.length >= activeBoard.nodeCount)
      return { nodes, edges, complete: true };
    if (wholePullPlan(activeBoard.nodeCount) === "too-big")
      showNotice(`项目共 ${activeBoard.nodeCount} 张卡，整板导出将分页读取，可能较慢…`);
    else showNotice("项目较大，正在分页读取整板再导出…");
    // Local divergence = queued deletes / drag overrides: pull the
    // whole board, then re-apply the local view (deleted ids stay
    // deleted, overridden cards keep their local copy).
    const localById = new Map(nodes.map((n) => [n.id, n]));
    const pendingDelete = new Set(
      serverNodes.filter((n) => !localById.has(n.id)).map((n) => n.id));
    const merge = (pulled: CanvasNode[], pulledEdges: CanvasEdge[]): WholeBoard => ({
      nodes: pulled
        .filter((n) => !pendingDelete.has(n.id))
        .map((n) => localById.get(n.id) ?? n),
      edges: pulledEdges.filter(
        (e) => !pendingDelete.has(e.fromId) && !pendingDelete.has(e.toId)),
      complete: true,
    });
    try {
      const { data, complete } = await fetchBoardPaged(
        (offset, excludeEdgeIds) => api.getBoardViewport({
          boardId: activeBoard.id,
          minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000,
          limit: 500, offset, excludeEdgeIds,
        }),
      );
      if (complete) return merge(data.nodes, data.edges);
      const full = await api.getBoard({ boardId: activeBoard.id });
      if (!full.truncated) return merge(full.nodes, full.edges);
    } catch {
      // Fall through to incomplete: caller refuses the export.
    }
    return { nodes, edges, complete: false };
  }, [activeBoard, nodes, edges, serverNodes, showNotice]);
}

/** Refusal copy shared by whole-board exports (#583). */
export const WHOLE_BOARD_INCOMPLETE =
  "整板读取不完整，已取消导出，避免备份残缺。检查网络后重试。";

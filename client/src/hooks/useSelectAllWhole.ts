// Select-all: page whole board in first (cancellable); past cap, say so.
import { api } from "../api";
import type { ShowNotice } from "../lib/app-shared";
import type { BoardData, CanvasNode } from "../lib/types";
import { fetchBoardPaged, wholePullPlan } from "../lib/viewport-merge";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

export function useSelectAllWhole(props: {
  activeBoardId: number | null;
  boardData: BoardData | undefined;
  nodes: CanvasNode[];
  queryClient: QueryClient;
  setSelection: (ids: number[]) => void;
  showNotice: ShowNotice;
}): () => void {
  const { activeBoardId, boardData, nodes, queryClient, setSelection, showNotice } = props;
  const ctrlRef = useRef<AbortController | null>(null);
  useEffect(() => () => ctrlRef.current?.abort(), [activeBoardId]);
  return useCallback(() => {
    const resident = () => setSelection(nodes.map((n) => n.id));
    if (activeBoardId == null || !boardData?.truncated) { resident(); return; }
    const plan = wholePullPlan(boardData.totalNodes);
    if (plan === "too-big") {
      showNotice(`项目共 ${boardData.totalNodes} 张卡，超过整板拉取上限，只选中当前视口 ${nodes.length} 张`, { kind: "info" });
      resident();
      return;
    }
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const boardId = activeBoardId;
    showNotice("正在分页读取整板再全选…");
    void fetchBoardPaged(
      (offset, excludeEdgeIds) => api.getBoardViewport({ boardId,
        minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000,
        limit: 500, offset, excludeEdgeIds }),
      { signal: ctrl.signal },
    ).then(({ data, complete }) => {
      if (ctrl.signal.aborted) return;
      if (!complete) { showNotice("整板读取未完成，只选中当前视口卡片", { kind: "error" }); resident(); return; }
      queryClient.setQueryData(["board", boardId], data);
      setSelection(data.nodes.map((n) => n.id));
      showNotice(`已全选 ${data.nodes.length} 张卡`);
    }).catch(() => {
      if (!ctrl.signal.aborted) showNotice("全选读取失败，只选中当前视口卡片", { kind: "error" });
    });
  }, [activeBoardId, boardData, nodes, queryClient, setSelection, showNotice]);
}

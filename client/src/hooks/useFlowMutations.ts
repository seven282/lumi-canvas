// Node-separation mutations (v1.7.15): retarget a typed flow
// link; run the idempotent separation migration for a board.
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import type { PatchBoard } from "../lib/board-patch";

const EDGE_ERROR: Record<string, string> = {
  "edge:gone": "这条连线不存在了，可能已被删除。", "edge:self": "不能把卡片连到它自己。",
  "edge:cross-board": "这两张卡不在同一个项目里，不能连线。", "edge:dup": "这两张卡之间已经有一条连线了。",
};
export function useFlowMutations(deps: {
  applyBoardPatch: PatchBoard;
  invalidateBoard: (reason: string) => void;
  showError: (msg: string, retry: () => void) => void;
  showNotice: (msg: string) => void;
}) {
  const { applyBoardPatch, invalidateBoard, showError, showNotice } = deps;
  const retargetEdge = useMutation({
    mutationFn: (args: Parameters<typeof api.retargetEdge>[0]) =>
      api.retargetEdge(args),
    onSuccess: ({ edge }) => {
      showNotice("连线已改指向");
      applyBoardPatch((old) =>
        old ? { ...old, edges: old.edges.map((e) => e.id === edge.id ? edge : e), } : null, 1);
    },
    onError: (e, args) =>
      showError(EDGE_ERROR[e instanceof Error ? e.message : ""] ??
        (e instanceof Error ? e.message : "改指向失败"), () => retargetEdge.mutate(args)),
  });
  const separatePromptNodes = useMutation({
    mutationFn: (boardId: number) => api.separatePromptNodes({ boardId }),
    onSuccess: (r) => {
      showNotice(r.promptCardsCreated + r.edgesCreated === 0
        ? "已是分离状态，无需迁移"
        : `节点分离完成：提示词卡 +${r.promptCardsCreated}，连线 +${r.edgesCreated}（${r.nodesBefore}→${r.nodesAfter} 节点，${r.edgesBefore}→${r.edgesAfter} 连线）`);
      invalidateBoard("separate-prompt-nodes");
    },
    onError: (e, boardId) =>
      showError(e instanceof Error ? e.message : "节点分离失败", () => separatePromptNodes.mutate(boardId)),
  });
  return { retargetEdge, separatePromptNodes };
}

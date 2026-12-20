// Save an AI chat result as a linked note card (review 163
// split from AiChatComposer.tsx). Lands locally in one cache
// patch (151); behaviour unchanged.
import { api } from "../api";
import { applyNodeEdgePatch, type PatchBoard } from "./board-patch";
import { KIND_META } from "./kind-meta";
import type { CanvasNode } from "./types";

export async function saveAiResultAsNote(deps: {
  aiNode: CanvasNode | null;
  aiText: string;
  patchBoard: PatchBoard;
  invalidate: (reason: string) => void;
  showNotice: (t: string) => void;
}): Promise<void> {
  const props = deps;
  const aiNode = deps.aiNode;
  const aiText = deps.aiText.trim();
    if (!aiNode || aiText.length === 0) {
      props.showNotice("先点按钮生成");
      return;
    }
    const node = aiNode;
    try {
      const { node: created } = await api.createNode({
        boardId: node.boardId,
        kind: "note",
        title: `AI 助手：${node.title || KIND_META[node.kind].label}`.slice(0, 80),
        x: Math.round(node.x + node.w + 48),
        y: Math.round(node.y),
        w: 272,
        h: 220,
        color: "sand",
        data: { text: aiText },
      });
      const link = await api
        .createEdge({
          boardId: node.boardId,
          fromId: node.id,
          toId: created.id,
          label: "AI 助手",
        })
        .catch(() => null);
      const linked = link != null;
      if (!props.patchBoard(
        (old) => applyNodeEdgePatch(old, {
          nodes: [created], edges: link ? [link.edge] : [],
        }),
        link?.created ? 2 : 1,
      )) props.invalidate("no-cache-fallback");
      props.showNotice(
        linked
          ? "已存为便签卡，连在这张卡旁边"
          : "已存为便签卡，但连线没连上，可手动连",
      );
    } catch {
      props.showNotice("存便签失败，请再试一次");
    }}

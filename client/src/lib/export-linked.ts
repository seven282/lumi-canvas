// Linked-card lookup + per-card copy pack text (split from
// useExportDocs for the file-size ratchet; pure, unit-tested).
import { stripLeadingTitle } from "./primitives";
import { KIND_META } from "./kind-meta";
import { audioLabel, frameMembers, summaryLines } from "./node-utils";
import { characterPack, shotVideoPrompt, frameTitlesOf, adapterPack } from "./prompt-pack";
import type { CanvasEdge, CanvasNode } from "./types";

export const linkedIn = (
  ns: CanvasNode[], es: CanvasEdge[], shotId: number,
  kinds: CanvasNode["kind"][],
): CanvasNode[] => {
  const byId = new Map(ns.map((n) => [n.id, n]));
  const ids = new Set<number>();
  for (const e of es) {
    if (e.fromId === shotId) ids.add(e.toId);
    if (e.toId === shotId) ids.add(e.fromId);
  }
  return [...ids].map((id) => byId.get(id))
    .filter((n): n is CanvasNode => n != null && kinds.includes(n.kind));
};

export function nodePackText(
  node: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[],
): string {
  if (node.kind === "character" || node.kind === "subject")
    return characterPack(node.title, node.data);
  if (node.kind === "audio")
    return [audioLabel(node), stripLeadingTitle(node.data.note, node.title).trim(), node.data.transcript].filter(Boolean).join("\n");
  if (node.kind === "shape") return node.data.label || node.title;
  if (node.kind === "shot")
    return shotVideoPrompt(node,
      linkedIn(nodes, edges, node.id, ["character", "subject"]),
      linkedIn(nodes, edges, node.id, ["prompt"]),
      frameTitlesOf(node, nodes));
  if (node.kind === "frame") {
    const members = frameMembers(node, nodes);
    return [
      `分组：${node.title || "未命名"}（${members.length} 张卡）`,
      ...members.map((m) => `- ${KIND_META[m.kind].label}：${m.title || "未命名"}`),
    ].join("\n");
  }
  if (node.kind === "prompt")
    return [stripLeadingTitle(node.data.prompt, node.title).trim(), node.data.negative && `负面：${node.data.negative}`, node.data.params]
      .filter(Boolean).join("\n");
  if (node.kind === "ipadapter" || node.kind === "instantid")
    return adapterPack(node);
  return summaryLines(node).join("\n") || node.title;
}

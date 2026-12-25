// Node separation + typed flow links (v1.7.15): the canvas
// pipeline is five node roles — prompt / subject reference /
// image (storyboard still) / video clip / final film — and a
// link means data flows downstream, like LibTV/FLORA node
// workflows. Pure logic only; actions own the writes.
export type FlowRole =
  | "prompt" | "subject" | "image" | "video" | "final" | "other";

export interface FlowNode {
  id: number;
  kind: string;
  title: string;
  x: number;
  y: number;
  w: number;
  data: Record<string, string>;
}

export const FLOW_ROLE_LABEL: Record<FlowRole, string> = { prompt: "提示词", subject: "主体参考图", image: "分镜图", video: "视频片段", final: "成片", other: "卡片" };
const L = { prompt: FLOW_ROLE_LABEL.prompt, subject: FLOW_ROLE_LABEL.subject.slice(0, 2), final: FLOW_ROLE_LABEL.final };

const FLOW_ROLE_LABEL_EN: Record<FlowRole, string> = {
  prompt: "prompt",
  subject: "subject reference",
  image: "storyboard image",
  video: "video clip",
  final: "final film",
  other: "card",
};

/** Role of a card in the generation pipeline. A shot card is
 *  the storyboard still until a real clip lands on it, then it
 *  is the video clip; shotRole/finalFilm marks the final. */
export function flowRoleOf(kind: string, data: Record<string, string>): FlowRole {
  if (kind === "prompt") return "prompt";
  if (kind === "subject" || kind === "character") return "subject";
  if (kind === "image") return "image";
  if (kind === "shot") {
    if (data.shotRole === "final" || data.finalFilm === "1") return "final";
    if (data.genVideoKey || data.importedVideoUrl) return "video";
    return "image";
  }
  return "other";
}

const LEGAL: Record<FlowRole, FlowRole[]> = {
  // One prompt card feeds subject/image/video generation.
  prompt: ["subject", "image", "video"],
  // Subject reference appears in stills and clips.
  subject: ["image", "video"],
  // Still -> clip (image-to-video), still -> still (reference
  // / branch), still -> final (cover frame), still -> subject
  // (the established cast-member link).
  image: ["image", "video", "final", "subject"],
  // Clips assemble into the final; cast link as above.
  video: ["final", "subject"],
  final: [],
  other: [],
};

/** Typed-link check. Cards outside the pipeline (notes,
 *  comments, audio, frames, shapes…) link freely both ways —
 *  they annotate the flow, they are not part of it. */
export function isLegalFlowLink(
  fromKind: string, fromData: Record<string, string>,
  toKind: string, toData: Record<string, string>,
): boolean {
  const from = flowRoleOf(fromKind, fromData);
  const to = flowRoleOf(toKind, toData);
  if (from === "other" || to === "other") return true;
  return LEGAL[from].includes(to);
}

/** Bilingual rejection naming both roles and the legal flow. */
export function flowLinkError(
  fromKind: string, fromData: Record<string, string>,
  toKind: string, toData: Record<string, string>,
): string {
  const from = flowRoleOf(fromKind, fromData);
  const to = flowRoleOf(toKind, toData);
  return `不能这样连线：${FLOW_ROLE_LABEL[from]} → ${FLOW_ROLE_LABEL[to]} 方向不合法。合法流向：提示词/主体参考图 → 分镜图 → 视频片段 → 成片。 / Invalid link direction: ${FLOW_ROLE_LABEL_EN[from]} → ${FLOW_ROLE_LABEL_EN[to]}. Legal flow: prompt/subject → storyboard image → video clip → final film.`;
}

export interface PromptNodeSpec {
  forNodeId: number;
  title: string;
  x: number;
  y: number;
  data: Record<string, string>;
}

export interface FlowEdgeSpec {
  fromId: number;
  toId: number;
  label: string;
}

export interface SeparationPlan {
  /** Prompt cards to create (ids assigned by the action). */
  promptNodes: PromptNodeSpec[];
  /** Links between existing cards. */
  edges: FlowEdgeSpec[];
}

const promptTextOf = (node: FlowNode): string =>
  (node.data.prompt ?? node.data.text ?? "").trim();

/** Idempotent stock-board migration plan: extract embedded
 *  prompts into their own prompt cards (single source; the
 *  embedded field stays as a legacy cache and promptNodeId
 *  points at the card), link a lone unlinked prompt card to
 *  the shots it feeds, link unlinked subject cards to shots,
 *  and link clips to the final film named in genFinalFilm.
 *  Re-running on a migrated board plans nothing. */
export function planSeparation(
  nodes: FlowNode[],
  edges: { fromId: number; toId: number }[],
): SeparationPlan {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const linked = new Set(edges.map((e) => `${e.fromId}->${e.toId}`));
  const hasPromptEdge = new Set(
    edges
      .filter((e) => byId.get(e.fromId)?.kind === "prompt")
      .map((e) => e.toId),
  );
  const plan: SeparationPlan = { promptNodes: [], edges: [] };
  const addEdge = (fromId: number, toId: number, label: string) => {
    const key = `${fromId}->${toId}`;
    if (fromId === toId || linked.has(key)) return;
    linked.add(key);
    plan.edges.push({ fromId, toId, label });
  };

  // 1. Embedded prompt -> its own prompt card. Generated
  //    results keep their provenance prompt embedded (the
  //    source prompt card already links to them).
  for (const node of nodes) {
    if (!["shot", "image", "subject", "character"].includes(node.kind)) continue;
    if (node.data.generatedFrom || node.data.promptNodeId) continue;
    if (hasPromptEdge.has(node.id)) continue;
    const text = promptTextOf(node);
    if (!text) continue;
    plan.promptNodes.push({
      forNodeId: node.id,
      title: `${node.title || FLOW_ROLE_LABEL[flowRoleOf(node.kind, node.data)]} · ${L.prompt}`,
      x: Math.round(node.x - 328),
      y: Math.round(node.y),
      data: {
        prompt: text,
        ...(node.data.negative ? { negative: node.data.negative } : {}),
        category: L.prompt,
      },
    });
    hasPromptEdge.add(node.id);
  }

  const shots = nodes.filter(
    (n) => n.kind === "shot" &&
      ["image", "video"].includes(flowRoleOf(n.kind, n.data)),
  );

  // 2. A lone unlinked prompt card feeds every shot that has
  //    no prompt source yet. Several candidates = ambiguous,
  //    link none (the user links by hand).
  const lonePrompts = nodes.filter(
    (n) => n.kind === "prompt" && promptTextOf(n) &&
      !edges.some((e) => e.fromId === n.id),
  );
  if (lonePrompts.length === 1) {
    const prompt = lonePrompts[0]!;
    for (const shot of shots) {
      if (!hasPromptEdge.has(shot.id)) {
        addEdge(prompt.id, shot.id, L.prompt);
        hasPromptEdge.add(shot.id);
      }
    }
  }

  // 3. Unlinked subject card -> every shot.
  for (const node of nodes) {
    if (node.kind !== "subject") continue;
    if (edges.some((e) => e.fromId === node.id)) continue;
    for (const shot of shots) addEdge(node.id, shot.id, L.subject);
  }

  // 4. Clip -> final film named in genFinalFilm.
  const finals = nodes.filter(
    (n) => flowRoleOf(n.kind, n.data) === "final",
  );
  for (const node of nodes) {
    if (flowRoleOf(node.kind, node.data) !== "video") continue;
    const name = (node.data.genFinalFilm ?? "").trim();
    if (!name) continue;
    const matches = finals.filter((f) => f.title === name);
    if (matches.length === 1) addEdge(node.id, matches[0]!.id, L.final);
  }

  return plan;
}

/** Prompt/subject cards feeding a source card: generation
 *  results inherit those links so the chain stays complete without manual relinking. */
export function inheritedFlowSources(
  sourceId: number,
  nodes: FlowNode[],
  edges: { fromId: number; toId: number }[],
): { fromId: number; label: string }[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: { fromId: number; label: string }[] = [];
  for (const edge of edges) {
    if (edge.toId !== sourceId) continue;
    const from = byId.get(edge.fromId);
    if (!from) continue;
    const role = flowRoleOf(from.kind, from.data);
    if (role === "prompt") out.push({ fromId: from.id, label: L.prompt });
    else if (role === "subject") out.push({ fromId: from.id, label: L.subject });
  }
  return out;
}

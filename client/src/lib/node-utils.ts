// Pure per-card helpers shared by canvas, panels, search and exports:
// colour/tags/flags, shot ordering, frame membership, edge labels and
// the one-line summary every surface shows for a card.
import { isCardLocked } from "./card-lock";
import { stripLeadingTitle } from "./primitives";
import { parseTags } from "./primitives";
import { lottieSummaryOf } from "./lottie";
import { CARD_COLORS, CONTENT_BRAND } from "./tokens";
import type { CanvasEdge, CanvasNode, Kind } from "./types";
import { designSummary } from "./ui-design";
import { hasCardImage } from "./card-layers";
import { parseDesign } from "./ui-design-io";

export function colorOf(node: CanvasNode): string {
return CARD_COLORS[node.color] ?? CARD_COLORS.orange ?? CONTENT_BRAND;
}

export function tagsOf(node: CanvasNode): string[] {
  return parseTags(node.data.tags);
}

export function isFavorite(node: CanvasNode): boolean {
  return node.data.favorite === "1";
}

export function isPinned(node: CanvasNode): boolean {
  return node.data.pinned === "1";
}

/** Figma-style layer visibility: hidden cards leave the canvas but
 *  stay in the Layers list (eye toggles them back). */
export function isHidden(node: CanvasNode): boolean {
  return node.data.hidden === "1";
}

export function isLocked(node: CanvasNode): boolean {
  return (node.kind === "character" || node.kind === "subject") && node.data.locked === "1";
}

/** Layer lock （卡片锁定）: card can be selected but not dragged
 *  or resized until unlocked from the card top bar. Deleting a
 *  locked card still follows the normal trash flow (recoverable).
 *  Flag + batch rules live in lib/card-lock (unit-tested). */
export function isLayerLocked(node: CanvasNode): boolean {
  return isCardLocked(node.data);
}

/** Main editable text field per kind, for the 文字 layer editor. */
export function primaryTextFieldOf(kind: Kind): { key: string; label: string } {
  switch (kind) {
    case "text": return { key: "text", label: "文字内容" };
    case "note": return { key: "text", label: "便签内容" };
    case "comment": return { key: "text", label: "批注内容" };
    case "prompt": return { key: "prompt", label: "提示词" };
    case "image": return { key: "caption", label: "图片说明" };
    case "character": return { key: "appearance", label: "外貌" };
    case "subject": return { key: "appearance", label: "外观" };
    case "shot": return { key: "scene", label: "场景" };
    case "frame": return { key: "note", label: "分组说明" };
    case "audio": return { key: "note", label: "说明" };
    case "lottie": return { key: "note", label: "说明" };
    case "shape": return { key: "label", label: "图形内文字" };
    default: return { key: "note", label: "备注" };
  }
}

export function rotationOf(node: CanvasNode): number {
  const v = Number(node.data.rotation);
  return Number.isFinite(v) ? v : 0;
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s2 = Math.floor(sec % 60);
  return `${m}:${String(s2).padStart(2, "0")}`;
}

export function audioDurationOf(node: CanvasNode): number {
  const v = Number(node.data.durationSec);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export function waveformPeaks(node: CanvasNode): number[] {
  const raw = (node.data.waveform ?? "").split(",").map(Number).filter((v) => Number.isFinite(v));
  if (raw.length >= 8) return raw;
  // Deterministic placeholder bars for an empty audio card.
  return Array.from({ length: 40 }, (_, i) => 18 + ((i * 37) % 55));
}


export const SLOT_DEFS = [
  { key: "slotFront", label: "正面", hint: "正脸定稿" },
  { key: "slotSide", label: "侧面", hint: "侧脸轮廓" },
  { key: "slotBack", label: "背面", hint: "背影发型服装" },
  { key: "slotExpressions", label: "表情集", hint: "九宫格或表情页" },
] as const;

export function slotFilledCount(
  node: CanvasNode,
  nodes: CanvasNode[],
  sharedIds?: Set<number>,
): number {
  // Callers counting many cards pass one shared id set instead of
  // rebuilding a full-board Set per character card (item 11).
  const ids = sharedIds ?? new Set(nodes.map((n) => n.id));
  return SLOT_DEFS.filter((slot) => {
    const id = Number(node.data[slot.key]);
    return Number.isFinite(id) && id > 0 && ids.has(id);
  }).length;
}

/** Shots in storyboard order: 镜号 first, then reading position. */
export function sortedShots(nodes: CanvasNode[]): CanvasNode[] {
  return nodes
    .filter((n) => n.kind === "shot")
    .slice()
    .sort((a, b) => {
      const sa = Number(a.data.seq);
      const sb = Number(b.data.seq);
      const va = Number.isFinite(sa) && sa > 0 ? sa : Number.MAX_SAFE_INTEGER;
      const vb = Number.isFinite(sb) && sb > 0 ? sb : Number.MAX_SAFE_INTEGER;
      if (va !== vb) return va - vb;
      if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
      return a.x - b.x;
    });
}

export function shotSeqLabel(node: CanvasNode, index: number): string {
  // Numbering-rule label (v1.2.7, e.g. S01 / SC020) wins when the
  // one-tap numbering wrote one; otherwise the padded number.
  const label = (node.data.seqLabel ?? "").trim();
  if (label) return label;
  const seq = Number(node.data.seq);
  const n = Number.isFinite(seq) && seq > 0 ? seq : index + 1;
  return String(n).padStart(2, "0");
}

/** Cards whose centre sits inside a frame belong to that group. */
export function frameMembers(frame: CanvasNode, nodes: CanvasNode[]): CanvasNode[] {
  return nodes.filter(
    (n) =>
      n.id !== frame.id &&
      n.kind !== "frame" &&
      n.x + n.w / 2 >= frame.x &&
      n.x + n.w / 2 <= frame.x + frame.w &&
      n.y + n.h / 2 >= frame.y &&
      n.y + n.h / 2 <= frame.y + frame.h,
  );
}

/** Single-pass frame membership for every frame at once (item 8):
 *  one sweep over the node list instead of frameMembers() rescanning
 *  all nodes per frame. Same centre-inside rule. */
export function frameMembersById(nodes: CanvasNode[]): Map<number, CanvasNode[]> {
  const frames = nodes.filter((n) => n.kind === "frame");
  const out = new Map<number, CanvasNode[]>(frames.map((f) => [f.id, []]));
  if (frames.length === 0) return out;
  for (const n of nodes) {
    if (n.kind === "frame") continue;
    const cx = n.x + n.w / 2;
    const cy = n.y + n.h / 2;
    for (const f of frames) {
      if (cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h) {
        out.get(f.id)?.push(n);
      }
    }
  }
  return out;
}

/** Asset-list grouping (review 156): frame membership for the
 *  shown slice from one frameMembersById sweep, plus the grouped
 *  id set and the ungrouped remainder — the panel used to rescan
 *  every node per frame, twice per render. Shown order is kept
 *  for members and ungrouped alike. */
export function groupShownByFrame(
  nodes: CanvasNode[],
  shown: CanvasNode[],
): {
  membersByFrameId: Map<number, CanvasNode[]>;
  groupedIds: Set<number>;
  ungrouped: CanvasNode[];
} {
  const shownIds = new Set(shown.map((n) => n.id));
  const membersByFrameId = new Map<number, CanvasNode[]>();
  const groupedIds = new Set<number>();
  for (const [frameId, members] of frameMembersById(nodes)) {
    if (!shownIds.has(frameId)) continue;
    const visible = members.filter((m) => shownIds.has(m.id));
    membersByFrameId.set(frameId, visible);
    for (const m of visible) groupedIds.add(m.id);
  }
  // Members list in shown order, not board order.
  const shownOrder = new Map(shown.map((n, i) => [n.id, i]));
  for (const visible of membersByFrameId.values()) {
    visible.sort((a, b) => (shownOrder.get(a.id) ?? 0) - (shownOrder.get(b.id) ?? 0));
  }
  return {
    membersByFrameId,
    groupedIds,
    ungrouped: shown.filter((n) => n.kind !== "frame" && !groupedIds.has(n.id)),
  };
}

export function nodeW(byId: Map<number, CanvasNode>, id: number): number {
  return byId.get(id)?.w ?? 272;
}

const EDGE_LABEL_TABLE: Record<string, string> = {
  "character->shot": "出场",
  "shot->character": "出场人物",
  "character->ipadapter": "参考人物",
  "character->instantid": "InstantID 参考",
  "image->ipadapter": "参考图",
  "image->instantid": "人脸参考",
  "image->character": "定妆参考",
  "character->image": "参考图",
  "prompt->shot": "提示词",
  "prompt->character": "提示词",
  "prompt->ipadapter": "提示词",
  "prompt->instantid": "提示词",
  "shot->prompt": "镜头提示词",
  "note->shot": "备注",
  "note->character": "备注",
  "comment->character": "批注",
  "comment->shot": "批注",
  "comment->image": "批注",
  "character->comment": "批注",
  "shot->comment": "批注",
  "image->comment": "批注",
  "audio->shot": "配音/音效",
  "shot->audio": "配音/音效",
  "subject->shot": "主体出场",
  "shot->subject": "出场主体",
  "image->subject": "主体参考",
  "subject->image": "主体参考",
  "subject->ipadapter": "主体参考",
  "subject->instantid": "InstantID 参考",
};

export function edgeDisplayLabel(
  edge: CanvasEdge,
  from: CanvasNode | undefined,
  to: CanvasNode | undefined,
): string {
  if (edge.label?.trim()) return edge.label.trim();
  if (from && to) return EDGE_LABEL_TABLE[`${from.kind}->${to.kind}`] ?? "引用";
  return "";
}

export function summaryLines(node: CanvasNode): string[] {
const d = node.data;
const pick = (...keys: string[]) =>
keys.map((k) => (d[k]?? "").trim()).filter(Boolean);
// The title sits above the card only; body lines that merely repeat
// it (older / AI-written cards) are dropped here so the card, the
// asset list and every export show the title exactly once. Text,
// shape and UI cards are exempt: their content IS the card.
const dedupe = (lines: string[]) =>
node.kind === "text" || node.kind === "shape" || node.kind === "ui"
? lines
: lines
.map((l) => stripLeadingTitle(l, node.title).trim())
.filter(Boolean);
switch (node.kind) {
case "text":
return dedupe(pick("text"));
case "character":
return dedupe(pick("appearance", "outfit", "vibe"));
case "image":
return dedupe([[d.frameRole || d.category, d.anchor ? "锚点已冻结" : ""].filter(Boolean).join(" · "), ...pick("caption")].filter(Boolean));
case "prompt":
return dedupe(pick("prompt", "params"));
case "shot":
return dedupe([
[d.shotSize, d.angle, d.camera, d.lighting, d.sound ? `音效：${d.sound}` : ""].filter(Boolean).join(" · "),
...pick("scene", "action", "dialogue"),
].filter(Boolean));
case "shape":
return dedupe(pick("label"));
case "audio":
return dedupe([
[d.category, d.speaker, d.volume ? `${d.volume}dB` : "", audioDurationOf(node) > 0 ? formatDuration(audioDurationOf(node)) : "", d.fileName]
.filter(Boolean)
.join(" · "),
...pick("note", "transcript"),
].filter(Boolean));
case "lottie":
return dedupe([lottieSummaryOf(d), ...pick("note")].filter(Boolean));
case "subject":
return dedupe(pick("appearance", "outfit", "vibe"));
case "note":
return dedupe(pick("text"));
case "comment":
return dedupe([
d.status === "done" ? "已解决" : "待处理",
...pick("text", "author"),
]);
case "ui":
return dedupe([designSummary(parseDesign(d.uiDesign)), ...pick("note")]);
case "frame":
return dedupe(pick("note"));
case "ipadapter":
return dedupe([
`${d.preset || "PLUS (high strength)"} · 权重 ${d.weight || "0.8"}`,
...pick("note", "imageName"),
]);
case "instantid":
return dedupe([
`Adapter ${d.ipWeight || "0.8"} · IdentityNet ${d.cnStrength || "0.8"}`,
...pick("note", "imageName"),
]);
}
}

export type LinkedCharacters = (shotId: number) => CanvasNode[];

export function linkedOfKind(nodes: CanvasNode[], edges: CanvasEdge[], id: number, kinds: Kind[]): CanvasNode[] {
  const ids = new Set<number>();
  for (const e of edges) {
    if (e.fromId === id) ids.add(e.toId);
    if (e.toId === id) ids.add(e.fromId);
  }
  return nodes.filter((n) => ids.has(n.id) && kinds.includes(n.kind));
}

/** Adjacency index (review11): timeline tracks used to scan
 *  nodes+edges per shot per track — O(S x (N+E)). Build once. */
export function buildAdjacency(nodes: CanvasNode[], edges: CanvasEdge[]): Map<number, CanvasNode[]> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<number, CanvasNode[]>();
  const push = (from: number, to: number) => {
    const target = byId.get(to);
    if (!target) return;
    const list = adj.get(from);
    if (list) list.push(target); else adj.set(from, [target]);
  };
  for (const e of edges) { push(e.fromId, e.toId); push(e.toId, e.fromId); }
  return adj;
}
export function linkedFromAdjacency(
  adj: Map<number, CanvasNode[]>, id: number, kinds: Kind[],
): CanvasNode[] {
  return (adj.get(id) ?? []).filter((n) => kinds.includes(n.kind));
}
export function audioLabel(n: CanvasNode): string {
  const dur = audioDurationOf(n);
  return `${n.title || "音频"}${n.data.category ? `（${n.data.category}` : ""}${dur > 0 ? `${n.data.category ? " · " : "（"}${formatDuration(dur)}` : ""}${n.data.category || dur > 0 ? "）" : ""}${n.data.fileName ? ` · ${n.data.fileName}` : ""}`;
}

export function shotImageNode(shot: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[]): CanvasNode | null {
  if (hasCardImage(shot)) return shot;
  const frameId = Number(shot.data.firstFrameId);
  const frame = nodes.find((n) => n.id === frameId);
  if (frame && hasCardImage(frame)) return frame;
  const linked = linkedOfKind(nodes, edges, shot.id, ["subject", "character", "image"]);
  return linked.find((n) => hasCardImage(n)) ?? null;
}

export function shotThumbUrl(shot: CanvasNode, nodes: CanvasNode[], edges: CanvasEdge[]): string | null {
  const n = shotImageNode(shot, nodes, edges);
  return n ? (n.thumbUrl ?? n.imageUrl) : null;
}

/** Bottom timeline （时间线）: three aligned tracks — video clips in
 *  storyboard order (width ∝ duration, drag or arrows to reorder,
 *  transition badge on each clip), subtitle track with the dialogue,
 *  audio track with linked voice/music/effects and mix levels.
 *  Preview plays image + subtitle (+ linked audio) shot by shot. */

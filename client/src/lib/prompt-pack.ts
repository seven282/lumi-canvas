// Prompt text packs assembled from cards: adapter / character / shot
// prompts, edit-shot list and frame-title resolution.
import { animLabel, animSettingsOf } from "./animation";
import { parseDurationSeconds } from "./primitives";
import { stripLeadingTitle } from "./primitives";
import { isLocked, linkedOfKind, shotImageNode, shotSeqLabel, sortedShots, type LinkedCharacters } from "./node-utils";
import type { CanvasEdge, CanvasNode } from "./types";
import { formatModelPrompt, shotPartsOf, shotQcChecks, type EditShot, type QcCheck } from "./video";

export function adapterPack(node: CanvasNode): string {
const d = node.data;
if (node.kind === "ipadapter") {
return [
`IP-Adapter：${node.title || "未命名"}`,
`preset：${d.preset || "PLUS (high strength)"}`,
`weight：${d.weight || "0.8"} · weight_type：${d.weightType || "linear"}`,
`combine_embeds：${d.combineEmbeds || "concat"} · embeds_scaling：${d.embedsScaling || "V only"}`,
`start_at：${d.startAt || "0"} · end_at：${d.endAt || "1"}`,
d.imageName ? `参考图：${d.imageName}` : "",
d.note ? `备注：${stripLeadingTitle(d.note, node.title)}` : "",
]
.filter(Boolean)
.join("\n");
}
return [
`InstantID：${node.title || "未命名"}`,
`ip_weight：${d.ipWeight || "0.8"} · cn_strength：${d.cnStrength || "0.8"} · noise：${d.noise || "0.35"}`,
`combine_embeds：${d.combineEmbeds || "average"} · provider：${d.provider || "CUDA"}`,
`start_at：${d.startAt || "0"} · end_at：${d.endAt || "1"}`,
d.imageName ? `人脸参考图：${d.imageName}` : "",
d.note ? `备注：${stripLeadingTitle(d.note, node.title)}` : "",
]
.filter(Boolean)
.join("\n");
}

export function characterPack(
title: string,
d: Record<string, string>,
includeTitle = true,
): string {
const field = (v: string | undefined) => stripLeadingTitle(v, title).trim();
const lines: string[] = includeTitle
? [`${title || "未命名"}${d.role? `（${d.role}）`: ""}`]
: d.role
? [`定位：${d.role}`]
: [];
if (field(d.prompt)) lines.push(`一致性提示词：${field(d.prompt)}`);
if (field(d.negative)) lines.push(`负面提示词：${field(d.negative)}`);
if (field(d.appearance)) lines.push(`外貌：${field(d.appearance)}`);
if (field(d.outfit)) lines.push(`服装与标志物：${field(d.outfit)}`);
if (field(d.vibe)) lines.push(`气质：${field(d.vibe)}`);
if (field(d.style)) lines.push(`画面风格：${field(d.style)}`);
if (field(d.consistency)) lines.push(`一致性备注：${field(d.consistency)}`);
if (d.locked === "1") lines.push("状态：已锁定（防改，不能锁脸）；一致性提示词生成时拼入，参考图转文字描述");
return lines.join("\n");
}

export function shotVideoPrompt(
shot: CanvasNode,
linkedCharacters: CanvasNode[],
linkedPrompts: CanvasNode[] = [],
frames: { first?: string; last?: string } = {},
): string {
const d = shot.data;
const promptParts = linkedPrompts
.map((c) => (c.data.prompt ?? "").trim())
.filter(Boolean);
const charBits = linkedCharacters.flatMap((c) => {
const bits = [(c.data.prompt ?? "").trim() || c.title].filter(Boolean);
if (isLocked(c) && c.data.consistency) {
bits.push(`一致性规则（${c.title || "人物"}）：${c.data.consistency}`);
}
return bits;
});
const parts = shotPartsOf(d, [...charBits, ...promptParts], frames);
if (!d.model) {
// Generic brief, same shape as before plus the new directing
// fields （机位/光线/焦段/节拍） folded into the tail.
const tail = [
d.shotSize ? `景别：${d.shotSize}` : "",
d.angle ? `机位：${d.angle}` : "",
d.camera ? `运镜：${d.camera}` : "",
d.lens ? `焦段：${d.lens}` : "",
d.lighting ? `光线：${d.lighting}` : "",
d.beats ? `节拍：${d.beats}` : "",
d.duration ? `时长：${d.duration}` : "",
d.sound ? `音效/配乐：${d.sound}` : "",
d.transition ? `转场：${d.transition}` : "",
frames.first ? `首帧参考：「${frames.first}」` : "",
frames.last ? `尾帧参考：「${frames.last}」` : "",
d.negative ? `负面：${d.negative}` : "",
].filter(Boolean);
if ((d.prompt ?? "").trim()) {
return [...charBits, ...promptParts, (d.prompt ?? "").trim(), ...tail].join(
", ",
);
}
const body: string[] = [...charBits, ...promptParts];
if (d.scene) body.push(`场景：${d.scene}`);
if (d.action) body.push(`动作：${d.action}`);
if (d.dialogue) body.push(`台词：「${d.dialogue}」`);
body.push(...tail);
return body.join("；");
}
return formatModelPrompt(d.model, parts);
}

/** EditShot rows for the 剪辑清单 / 质检报告 / SRT exports. */
export function editShotsOf(
nodes: CanvasNode[],
edges: CanvasEdge[],
linkedCharactersOf: LinkedCharacters,
): (EditShot & { checks: QcCheck[]; node: CanvasNode })[] {
const shots = sortedShots(nodes);
return shots.map((s, i) => {
const frames = frameTitlesOf(s, nodes);
const prev = i > 0 ? shots[i - 1] : undefined;
const durationSec = parseDurationSeconds(s.data.duration);
return {
node: s,
seqLabel: shotSeqLabel(s, i),
title: s.title,
data: s.data,
durationSec,
subjects: linkedCharactersOf(s.id).map((c) => c.title || "未命名"),
audios: linkedOfKind(nodes, edges, s.id, ["audio"]).map((a) => ({
title: a.title,
data: a.data,
})),
firstFrame: frames.first,
lastFrame: frames.last,
animation: (() => {
const src = shotImageNode(s, nodes, edges);
return (src ? animLabel(animSettingsOf(src.data)) : null) ?? undefined;
})(),
checks: shotQcChecks(s.data, {
linkedSubjects: linkedCharactersOf(s.id).length,
hasFirstFrame: !!s.data.firstFrameId,
hasLastFrame: !!s.data.lastFrameId,
durationSec,
prevDirection: prev?.data.screenDir,
prevLighting: prev?.data.lighting,
prevScene: prev?.data.scene,
}),
};
});
}

/** Resolve a shot's first/last frame card titles from board nodes. */
export function frameTitlesOf(
shot: CanvasNode,
nodes: CanvasNode[],
): { first?: string; last?: string } {
const byId = new Map(nodes.map((n) => [n.id, n]));
const title = (raw: string | undefined) => {
const id = Number(raw);
if (!Number.isFinite(id) || id <= 0) return undefined;
const n = byId.get(id);
return n ? n.title || "未命名图片" : undefined;
};
return { first: title(shot.data.firstFrameId), last: title(shot.data.lastFrameId) };
}

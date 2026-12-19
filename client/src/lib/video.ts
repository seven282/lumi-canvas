// Video production logic （镜头 / 音频 / 图片 / 时间线 / 质检）, modelled on
// the universal-video-skills playbooks installed for this workspace
// (cinematic-direction, video-prompt-craft, model-adapters,
// dialogue-and-audio, character-consistency, video-qa,
// assembly-and-delivery): a shot is a brief with camera + light +
// beats + negatives, dialogue is timed to the shot, each model gets
// its own prompt format, and every shot passes a written QC check
// before it ships. Pure functions only — unit-tested in
// tests/video.test.ts, shared by the inspector, timeline and exports.

import {
keyframeEasingLabel,
keyframeTimeSec,
parseKeyframes,
} from "./timeline-keyframes";

export type CardData = Record<string, string>;

const clean = (v: string | undefined) => (v?? "").trim();

/* ---- Model adapters （模型适配） ------------------------------------ */

export interface VideoModel {
key: string;
label: string;
/** One-line, qualitative guidance (no volatile specs/prices). */
hint: string;
}

export const VIDEO_MODELS: VideoModel[] = [
{ key: "", label: "通用", hint: "结构化中文简报，粘贴到任何工具再微调。"},
{ key: "jimeng", label: "即梦", hint: "中文结构化描述最稳：主体、场景、运镜分行写清。"},
{ key: "kling", label: "可灵 Kling", hint: "运镜单独成段、负面词单独填写，动作写具体动词。"},
{ key: "veo", label: "Veo", hint: "台词与音效写进提示词，结构化字段更易被听懂。"},
{ key: "runway", label: "Runway", hint: "英文短句优先，一镜一个运镜，别堆形容词。"},
{ key: "luma", label: "Luma", hint: "首尾帧衔接强，写清起始与结束状态。"},
{ key: "hailuo", label: "海螺 Hailuo", hint: "中文直述动作与表情，节拍分段写。"},
];

export function videoModelOf(key: string | undefined): VideoModel {
return VIDEO_MODELS.find((m) => m.key === clean(key))?? VIDEO_MODELS[0]!;
}

export interface ShotPromptParts {
/** Frozen subject/character consistency lines, verbatim. */
subjects: string[];
scene: string;
action: string;
dialogue: string;
shotSize: string;
angle: string;
camera: string;
lens: string;
lighting: string;
beats: string;
duration: string;
sound: string;
transition: string;
negative: string;
firstFrame?: string;
lastFrame?: string;
/** Hand-written prompt on the card, if any. */
prompt: string;
}

export function shotPartsOf(
data: CardData,
subjects: string[],
frames: { first?: string; last?: string} = {},
): ShotPromptParts {
return {
subjects: subjects.map(clean).filter(Boolean),
scene: clean(data.scene),
action: clean(data.action),
dialogue: clean(data.dialogue),
shotSize: clean(data.shotSize),
angle: clean(data.angle),
camera: clean(data.camera),
lens: clean(data.lens),
lighting: clean(data.lighting),
beats: clean(data.beats),
duration: clean(data.duration),
sound: clean(data.sound),
transition: clean(data.transition),
negative: clean(data.negative),
firstFrame: frames.first,
lastFrame: frames.last,
prompt: clean(data.prompt),
};
}

const cameraLine = (p: ShotPromptParts) =>
[p.shotSize, p.angle, p.camera, p.lens].filter(Boolean).join("，");

/** Format one shot brief for the target model. The story (subjects,
* beats, dialogue) never changes — only the packaging does. */
export function formatModelPrompt(modelKey: string, p: ShotPromptParts): string {
const body = p.prompt || [p.scene && `场景：${p.scene}`, p.action && `动作：${p.action}`].filter(Boolean).join("；");
const head = [...p.subjects, body].filter(Boolean);
const cam = cameraLine(p);
switch (modelKey) {
case "veo": {
// Structured fields; dialogue + audio are first-class here.
const lines = [
...head,
cam && `镜头：${cam}`,
p.lighting && `光线：${p.lighting}`,
p.beats && `节拍：${p.beats}`,
p.dialogue && `台词：「${p.dialogue}」`,
p.sound && `音效：${p.sound}`,
p.duration && `时长：${p.duration}`,
p.negative && `避免：${p.negative}`,
].filter(Boolean);
return lines.join("\n");
}
case "kling": {
const lines = [
head.join("，"),
cam && `运镜：${cam}（一镜只做这一个运动）`,
p.lighting && `光线：${p.lighting}`,
p.beats && `动作节拍：${p.beats}`,
p.firstFrame && `首帧参考：「${p.firstFrame}」`,
p.lastFrame && `尾帧参考：「${p.lastFrame}」`,
p.negative && `负面提示词（填到负面词框）：${p.negative}`,
].filter(Boolean);
return lines.join("\n");
}
case "jimeng": {
const lines = [
p.subjects.length? `主体：${p.subjects.join("；")}`: "",
body,
cam && `镜头：${cam}`,
p.lighting && `光线氛围：${p.lighting}`,
p.beats && `节拍：${p.beats}`,
p.dialogue && `台词：「${p.dialogue}」`,
p.duration && `时长：${p.duration}`,
p.negative && `不要出现：${p.negative}`,
].filter(Boolean);
return lines.join("\n");
}
case "runway": {
const bits = [
...head,
cam && `camera: ${cam}`,
p.lighting && `lighting: ${p.lighting}`,
p.beats && `beats: ${p.beats}`,
p.negative && `avoid: ${p.negative}`,
].filter(Boolean);
return bits.join(". ");
}
case "luma": {
const lines = [
head.join("，"),
p.firstFrame && `起始帧：「${p.firstFrame}」，从这一状态开始`,
p.lastFrame && `结束帧：「${p.lastFrame}」，运动收束到这一状态`,
cam && `运镜：${cam}`,
p.beats && `中间节拍：${p.beats}`,
p.negative && `避免：${p.negative}`,
].filter(Boolean);
return lines.join("\n");
}
case "hailuo": {
const lines = [
head.join("，"),
cam && `镜头：${cam}`,
p.lighting && `光线：${p.lighting}`,
p.beats && `节拍：${p.beats}`,
p.dialogue && `台词：「${p.dialogue}」`,
p.negative && `不要：${p.negative}`,
].filter(Boolean);
return lines.join("\n");
}
default: {
const tail = [
cam && `镜头：${cam}`,
p.lighting && `光线：${p.lighting}`,
p.beats && `节拍：${p.beats}`,
p.dialogue && `台词：「${p.dialogue}」`,
p.duration && `时长：${p.duration}`,
p.sound && `音效/配乐：${p.sound}`,
p.transition && `转场：${p.transition}`,
p.firstFrame && `首帧参考：「${p.firstFrame}」`,
p.lastFrame && `尾帧参考：「${p.lastFrame}」`,
p.negative && `负面：${p.negative}`,
].filter(Boolean);
return [...head,...tail].join("；");
}
}
}

/* ---- Dialogue timing （台词配音 / 字幕时间轴） ---------------------- */

/** Rough speakable duration: ~4.2 Chinese chars/sec at a natural
* pace, ~2.5 Latin words/sec, plus a breath per sentence break.
* Planning estimate only — the recorded line is the truth. */
export function estimateSpeechSeconds(text: string): number {
const t = clean(text).replace(/^[^\s：:]{1,12}[：:]/, "");
if (!t) return 0;
const cjk = (t.match(/[一-鿿぀-ヿ가-힯]/g)?? []).length;
const words = (t.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)?? []).length;
const breaks = (t.match(/[。！？!?…；;]/g)?? []).length;
const sec = cjk / 4.2 + words / 2.5 + breaks * 0.35;
return Math.round(sec * 10) / 10;
}

export interface DialogueFit {
speechSec: number;
/** fits | tight | over | unknown (no duration on the shot) */
level: "fits" | "tight" | "over" | "unknown";
hint: string;
}

export function dialogueFit(dialogue: string, durationSec: number): DialogueFit {
const speechSec = estimateSpeechSeconds(dialogue);
if (!speechSec) return { speechSec: 0, level: "fits", hint: "无台词"};
if (!(durationSec > 0))
return { speechSec, level: "unknown", hint: `台词约需 ${speechSec} 秒，先给镜头定时长`};
if (speechSec > durationSec)
return {
speechSec,
level: "over",
hint: `台词约需 ${speechSec} 秒，超过镜头 ${durationSec} 秒：改短台词或加时长`,
};
if (speechSec > durationSec * 0.85)
return {
speechSec,
level: "tight",
hint: `台词约需 ${speechSec} 秒，镜头 ${durationSec} 秒，几乎说满，留一点气口`,
};
return { speechSec, level: "fits", hint: `台词约需 ${speechSec} 秒，镜头 ${durationSec} 秒，说得完`};
}

/** Cumulative [start, end) ranges for shots in storyboard order.
* Shots without a duration count as `fallbackSec`. */
export function shotTimeRanges(
durationsSec: number[],
fallbackSec = 3,
): { start: number; end: number; dur: number}[] {
let cursor = 0;
return durationsSec.map((raw) => {
const dur = raw > 0? raw: fallbackSec;
const range = { start: cursor, end: cursor + dur, dur};
cursor += dur;
return range;
});
}

export function formatTimecode(sec: number): string {
const s = Math.max(0, sec);
const m = Math.floor(s / 60);
const rest = s - m * 60;
const whole = Math.floor(rest);
const tenth = Math.round((rest - whole) * 10);
const mm = String(m).padStart(2, "0");
const ss = String(whole).padStart(2, "0");
return tenth > 0? `${mm}:${ss}.${tenth}`: `${mm}:${ss}`;
}

function srtStamp(sec: number): string {
const ms = Math.max(0, Math.round(sec * 1000));
const h = Math.floor(ms / 3600000);
const m = Math.floor((ms % 3600000) / 60000);
const s = Math.floor((ms % 60000) / 1000);
const milli = ms % 1000;
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
return `${pad(h)}:${pad(m)}:${pad(s)},${pad(milli, 3)}`;
}

export interface SubtitleCue {
start: number;
end: number;
text: string;
speaker?: string;
translation?: string;
}

/** SRT sidecar timed to the storyboard: each shot's dialogue sits
* inside its own time range, centred on the estimated speech. */
export function buildSrt(cues: SubtitleCue[]): string {
const usable = cues.filter((c) => clean(c.text) && c.end > c.start);
return usable
.map((c, i) => {
const line = c.speaker? `${c.speaker}：${clean(c.text)}`: clean(c.text);
const translation = clean(c.translation ?? "");
return `${i + 1}\n${srtStamp(c.start)} --> ${srtStamp(c.end)}\n${line}${translation? `\n${translation}`: ""}`;
})
.join("\n\n")
.concat(usable.length? "\n": "");
}

/* ---- Audio mixing （混音） ------------------------------------------ */

/** Volume stored as dB text ("-6", "0", "+3"); empty means unity. */
export function parseVolumeDb(raw: string | undefined): number | null {
const t = clean(raw).replace(/db$/i, "");
if (!t) return null;
const v = Number(t);
return Number.isFinite(v)? Math.max(-60, Math.min(12, v)): null;
}

export function audioMixHint(data: CardData): string {
const category = clean(data.category) || "配音";
const db = parseVolumeDb(data.volume);
const parts: string[] = [];
if (db == null) {
parts.push(
category === "配乐"
? "配乐建议压到对白下方（约 -18dB 起步再听）"
: category === "配音"
? "对白做响度基准（0dB），其它轨往下让"
: "还没定音量，混音时和对白比着调",
);
} else if (category === "配乐" && db > -10) {
parts.push(`配乐 ${db}dB 偏响，容易盖台词，建议再压低`);
} else if (category === "配音" && db < -12) {
parts.push(`配音 ${db}dB 偏小，台词会被配乐盖住`);
} else {
parts.push(`音量 ${db > 0? "+": ""}${db}dB`);
}
if (clean(data.fade)) parts.push(`淡入淡出：${clean(data.fade)}`);
if (clean(data.beatPoint)) parts.push(`节拍点：${clean(data.beatPoint)}`);
if (clean(data.speaker)) parts.push(`音色锁定：${clean(data.speaker)}（全片别换）`);
return parts.join(" · ");
}

/* ---- Image consistency / frame linking （图片一致性） --------------- */

export interface QcCheck {
key: string;
label: string;
status: "ok" | "warn" | "missing";
hint: string;
}

export function imageConsistencyChecks(data: CardData, hasImage: boolean): QcCheck[] {
const role = clean(data.frameRole) || clean(data.category);
const isFrame = role.includes("首帧") || role.includes("尾帧") || role === "首尾帧";
return [
{
key: "image",
label: "有图",
status: hasImage? "ok": "missing",
hint: hasImage? "图片已挂": "还没上传图片，参考无从谈起",
},
{
key: "role",
label: "用途",
status: role? "ok": "warn",
hint: role? `用途：${role}`: "标明用途：首帧 / 尾帧 / 角色参考 / 场景参考",
},
{
key: "anchor",
label: "一致性锚点",
status: clean(data.anchor)? "ok": "warn",
hint: clean(data.anchor)
? "锚点描述已冻结，生成时逐字复用"
: "写一句冻结描述（长相/服装/标志物），每镜逐字复用别改写",
},
{
key: "link",
label: "衔接提示",
status:!isFrame? "ok": clean(data.frameLink)? "ok": "warn",
hint:!isFrame
? "非首尾帧，无需衔接提示"
: clean(data.frameLink)
? "衔接提示已写"
: "首尾帧要写衔接：从什么状态动到什么状态，视线/方向朝哪",
},
];
}

/** Auto-drafted frame-link line from what the card already says. */
export function frameLinkHint(data: CardData, title: string): string {
if (clean(data.frameLink)) return clean(data.frameLink);
const role = clean(data.frameRole) || clean(data.category);
const anchor = clean(data.anchor);
const caption = clean(data.caption);
const subject = anchor || caption || title || "主体";
if (role.includes("尾帧"))
return `收束到「${title || "尾帧"}」状态：${subject}；动作停稳，视线方向与上一镜一致，尾 2 秒别让画面崩。`;
if (role.includes("首帧") || role === "首尾帧")
return `从「${title || "首帧"}」状态起动：${subject}；第一帧构图即定格，运动从这里长出来，不要跳变。`;
return `参考「${title || "参考图"}」：${subject}；生成时逐字复用锚点描述，漂移就在接缝处查。`;
}

/* ---- Shot QC + continuity （质检清单） ------------------------------ */

export interface ShotQcContext {
linkedSubjects: number;
hasFirstFrame: boolean;
hasLastFrame: boolean;
durationSec: number;
/** Previous shot's screen direction, for the join check. */
prevDirection?: string;
prevLighting?: string;
prevScene?: string;
}

const OPPOSITE: Record<string, string> = {
"左→右": "右→左",
"右→左": "左→右",
};

export function shotQcChecks(data: CardData, ctx: ShotQcContext): QcCheck[] {
const fit = dialogueFit(clean(data.dialogue), ctx.durationSec);
const checks: QcCheck[] = [
{
key: "size",
label: "景别",
status: clean(data.shotSize)? "ok": "missing",
hint: clean(data.shotSize)? clean(data.shotSize): "没定景别，模型会自己猜构图",
},
{
key: "camera",
label: "运镜",
status: clean(data.camera)? "ok": "warn",
hint: clean(data.camera)
? `${clean(data.camera)}（一镜一个运动）`
: "没写运镜；固定机位也要明说「固定机位」",
},
{
key: "lighting",
label: "光线",
status: clean(data.lighting)? "ok": "warn",
hint: clean(data.lighting)
? clean(data.lighting)
: "没写光线：时间、光源、软硬，光线最决定电影感",
},
{
key: "duration",
label: "时长",
status: ctx.durationSec > 0? "ok": "missing",
hint: ctx.durationSec > 0? `${ctx.durationSec} 秒`: "没定时长，时间线和字幕都排不了",
},
{
key: "dialogue",
label: "台词时长",
status: fit.level === "over"? "missing": fit.level === "fits"? "ok": "warn",
hint: fit.hint,
},
{
key: "beats",
label: "节拍",
status: clean(data.beats)? "ok": "warn",
hint: clean(data.beats)
? "节拍已分段"
: "把动作按秒分节拍（如 0-2s 推门，2-5s 回头），模型才不乱演",
},
{
key: "subject",
label: "主体一致性",
status: ctx.linkedSubjects > 0? "ok": "warn",
hint:
ctx.linkedSubjects > 0
? `已引用 ${ctx.linkedSubjects} 个主体/人物，冻结描述自动带上`
: "没引用主体/人物卡，角色容易每镜换一张脸",
},
{
key: "frames",
label: "首尾帧",
status: ctx.hasFirstFrame? "ok": "warn",
hint: ctx.hasFirstFrame
? ctx.hasLastFrame
? "首尾帧都挂了，衔接最稳"
: "挂了首帧；再挂尾帧能锁住收束状态"
: "没挂首帧，图生视频的起点靠文字猜",
},
{
key: "negative",
label: "负面词",
status: clean(data.negative)? "ok": "warn",
hint: clean(data.negative)? "负面词已写": "补负面词：变形的手、多余人物、字幕、水印",
},
];
const dir = clean(data.screenDir);
if (ctx.prevDirection && dir && OPPOSITE[ctx.prevDirection] === dir) {
checks.push({
key: "direction",
label: "运动方向",
status: "warn",
hint: `与上一镜方向相反（${ctx.prevDirection} → ${dir}），除非故意跳轴，观众会迷路`,
});
} else if (dir) {
checks.push({
key: "direction",
label: "运动方向",
status: "ok",
hint: dir,
});
}
if (
ctx.prevScene &&
clean(data.scene) &&
ctx.prevScene === clean(data.scene) &&
ctx.prevLighting &&
clean(data.lighting) &&
ctx.prevLighting!== clean(data.lighting)
) {
checks.push({
key: "light-join",
label: "光线接缝",
status: "warn",
hint: "同一场景光线和上一镜不同，接缝处会跳，除非时间在推进",
});
}
return checks;
}

export function qcSummary(checks: QcCheck[]): { ok: number; warn: number; missing: number} {
return {
ok: checks.filter((c) => c.status === "ok").length,
warn: checks.filter((c) => c.status === "warn").length,
missing: checks.filter((c) => c.status === "missing").length,
};
}

/* ---- Edit list / QC report exports （剪辑清单 / 质检报告） ----------- */

export interface EditShot {
seqLabel: string;
title: string;
data: CardData;
durationSec: number;
subjects: string[];
audios: { title: string; data: CardData}[];
firstFrame?: string;
lastFrame?: string;
/** Picture-animation label of the shot's image card, if set. */
animation?: string;
}

/** 剪映草稿式清单： three aligned tracks with timecodes, so the edit
* can be rebuilt in any editor shot by shot. */
export function buildEditList(boardName: string, shots: EditShot[]): string {
const ranges = shotTimeRanges(shots.map((s) => s.durationSec));
const total = ranges.length? ranges[ranges.length - 1]!.end: 0;
const lines: string[] = [
`${boardName} · 剪辑清单（${shots.length} 镜 · 总时长约 ${formatTimecode(total)}）`,
"按时间码在剪映/Premiere 里逐轨对齐：视频轨放生成片段，字幕轨贴台词，音频轨放配音/音效/配乐。",
"",
"",
];
shots.forEach((s, i) => {
const r = ranges[i]!;
const d = s.data;
const bits = [
clean(d.shotSize),
clean(d.angle),
clean(d.camera),
clean(d.transition)? `转场→${clean(d.transition)}`: "转场→硬切",
].filter(Boolean);
lines.push(
`${formatTimecode(r.start)}-${formatTimecode(r.end)} 镜 ${s.seqLabel}「${s.title || "未命名镜头"}」${bits.length? ` · ${bits.join(" · ")}`: ""}`,
);
if (s.firstFrame || s.lastFrame)
lines.push(` 首帧：${s.firstFrame?? "—"} · 尾帧：${s.lastFrame?? "—"}`);
if (s.subjects.length) lines.push(` 出场：${s.subjects.join("、")}`);
if (s.animation) lines.push(` 图片动画：${s.animation}（与字幕、音频同轨对齐）`);
const keyframes = parseKeyframes(d.keyframes);
if (keyframes.length) lines.push(` 关键帧（${keyframeEasingLabel(d.keyframeEasing)}）：${keyframes.map((stop) => `${stop}% @${formatTimecode(keyframeTimeSec(r.start, s.durationSec, stop))}`).join(" · ")}`);
});
lines.push("", "");
let anyCue = false;
shots.forEach((s, i) => {
const text = clean(s.data.dialogue);
if (!text) return;
anyCue = true;
const r = ranges[i]!;
lines.push(`${formatTimecode(r.start)}-${formatTimecode(r.end)} ${text}`);
});
if (!anyCue) lines.push("（没有台词字幕）");
lines.push("", "");
let anyAudio = false;
shots.forEach((s, i) => {
const r = ranges[i]!;
for (const a of s.audios) {
anyAudio = true;
const startAt = clean(a.data.startAt);
const offset = startAt? Number(startAt): NaN;
const at = Number.isFinite(offset)? r.start + offset: r.start;
const db = parseVolumeDb(a.data.volume);
lines.push(
`${formatTimecode(at)} 「${a.title || "音频"}」${clean(a.data.category)? `（${clean(a.data.category)}）`: ""}${db!= null? ` · ${db > 0? "+": ""}${db}dB`: ""}${clean(a.data.fade)? ` · 淡入淡出 ${clean(a.data.fade)}`: ""}${clean(a.data.beatPoint)? ` · 节拍点 ${clean(a.data.beatPoint)}`: ""} · 对齐镜 ${s.seqLabel}`,
);
}
if (clean(s.data.sound)) {
anyAudio = true;
lines.push(`${formatTimecode(r.start)} 音效/配乐提示（镜 ${s.seqLabel}）：${clean(s.data.sound)}`);
}
});
if (!anyAudio) lines.push("（还没有音频卡，先在镜头检查器里把音频连到镜头）");
lines.push("");
return lines.join("\n");
}

export function buildQcReport(
boardName: string,
shots: (EditShot & { checks: QcCheck[]})[],
): string {
const lines: string[] = [
`# ${boardName} · 镜头质检报告`,
"",
`共 ${shots.length} 镜。结论只有三种：通过 / 需修复（只改一个变量再生成）/ 废弃。重点看每镜尾 2 秒和与上一镜的接缝。`,
"",
];
shots.forEach((s) => {
const verdict = clean(s.data.qcVerdict) || "未检";
const sum = qcSummary(s.checks);
lines.push(
`## 镜 ${s.seqLabel}「${s.title || "未命名镜头"}」· ${verdict}（检查 ${sum.ok} 过 / ${sum.warn} 警告 / ${sum.missing} 缺失）`,
);
for (const c of s.checks) {
const mark = c.status === "ok"? "✓": c.status === "warn"? "!": "✗";
lines.push(`- [${mark}] ${c.label}：${c.hint}`);
}
if (clean(s.data.qcNote)) lines.push(`- 质检备注：${clean(s.data.qcNote)}`);
lines.push("");
});
return lines.join("\n");
}

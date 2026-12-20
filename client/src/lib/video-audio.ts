// Dialogue timing / subtitles / audio mix (v1.4.0 split from
// video.ts): pure functions, re-exported by video.ts.
import type { CardData } from "./video";

const clean = (v: string | undefined) => (v ?? "").trim();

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
// Round once in tenths so carry propagates: 59.96s is 01:00,
// never 00:59.10 (v1.6.21; the old per-field rounding could
// produce a two-digit tenth). Non-finite / negative → 00:00.
if (!Number.isFinite(sec) || sec <= 0) return "00:00";
const tenths = Math.round(sec * 10);
const m = Math.floor(tenths / 600);
const rest = tenths - m * 600;
const whole = Math.floor(rest / 10);
const tenth = rest % 10;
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

// Editor model (v1.6.81): project aspect derivation, media-pool
// roles, ONE linear time geometry shared by ruler / playhead /
// tracks / transition marks, snapping and trim maths. Pure and
// unit-tested; components only render what this computes.
import { CONTENT_BLACK, CONTENT_PAPER } from "./tokens";
import { genSizeOf } from "./gen-size";
import { resolveShotMedia, shotRoleOf } from "./shot-media";
import type { CanvasNode, StringMap } from "./types";

export const ASPECTS = [
  { key: "9:16", ratio: 9 / 16 }, { key: "3:4", ratio: 3 / 4 },
  { key: "1:1", ratio: 1 }, { key: "4:3", ratio: 4 / 3 },
  { key: "16:9", ratio: 16 / 9 },
] as const;
export type AspectKey = (typeof ASPECTS)[number]["key"];
export interface AspectInfo {
  key: AspectKey; ratio: number;
  width: number; height: number; source: string;
}
export const aspectOf = (key: string | undefined): AspectInfo | null => {
  const hit = ASPECTS.find((a) => a.key === key);
  return hit ? { ...hit, width: 0, height: 0, source: "stored" } : null;
};
export const nearestAspect = (ratio: number): AspectKey =>
  ASPECTS.reduce((best, a) =>
    Math.abs(Math.log(a.ratio / ratio)) <
    Math.abs(Math.log(best.ratio / ratio)) ? a : best).key;

/** Real media dimensions from persisted fields only (generated
 *  clip size, imported/media/image size, genSize preset, params
 *  text, orientation). Card w/h is canvas layout, never media. */
export function mediaDims(data: StringMap):
  { width: number; height: number } | null {
  for (const [wk, hk] of [["genVideoW", "genVideoH"],
    ["mediaW", "mediaH"], ["imageW", "imageH"],
    ["videoW", "videoH"]] as const) {
    const w = Number(data[wk]); const h = Number(data[hk]);
    if (w > 0 && h > 0) return { width: w, height: h };
  }
  const preset = genSizeOf(data.genSize);
  if (preset) return { width: Math.round(preset.ratio * 1000), height: 1000 };
  // params/aspect may carry any ratio; scene/note only count
  // when they name a known project aspect (real shots often
  // state 9:16 there and nowhere else).
  const ratioIn = (text: string, knownOnly: boolean) => {
    const m = knownOnly
      ? /(9:16|3:4|1:1|4:3|16:9)/.exec(text)
      : /(\d+(?:\.\d+)?)\s*[:：x×]\s*(\d+(?:\.\d+)?)/.exec(text);
    if (!m) return null;
    const [w, h] = knownOnly
      ? (m[1] ?? "").split(":").map(Number)
      : [Number(m[1]), Number(m[2])];
    return w && h && w / h > 0.2 && w / h < 5
      ? { width: w, height: h } : null;
  };
  const fromText = ratioIn(data.params ?? data.aspect ?? "", false) ??
    ratioIn(`${data.scene ?? ""} ${data.note ?? ""}`, true);
  if (fromText) return fromText;
  if (data.orientation === "portrait") return { width: 9, height: 16 };
  if (data.orientation === "landscape") return { width: 16, height: 9 };
  if (data.orientation === "square") return { width: 1, height: 1 };
  return null;
}

/** Project aspect: a stored editor choice wins (existing
 *  projects never change under the user), else the FIRST
 *  real-video clip's dimensions, else majority of timeline
 *  shots, else 16:9. Final/reference cards never set it. */
export function deriveProjectAspect(
  editorData: StringMap | null, shots: CanvasNode[],
  nodes: CanvasNode[],
): AspectInfo {
  const stored = aspectOf(editorData?.projectAspect);
  if (stored) return stored;
  void nodes;
  const fromNode = (n: CanvasNode | undefined, source: string) => {
    const d = n ? mediaDims(n.data) : null;
    return d ? { key: nearestAspect(d.width / d.height),
      ratio: d.width / d.height, ...d, source } : null;
  };
  for (const shot of shots) {
    if (!resolveShotMedia(shot).hasVideo) continue;
    const first = fromNode(shot, "first-video");
    if (first) return first;
  }
  const votes = new Map<AspectKey, { n: number; info: AspectInfo }>();
  for (const s of shots) {
    const info = fromNode(s, "shots");
    if (!info) continue;
    const cur = votes.get(info.key);
    votes.set(info.key, { n: (cur?.n ?? 0) + 1, info });
  }
  const best = [...votes.values()].sort((a, b) => b.n - a.n)[0];
  return best?.info ?? { key: "16:9", ratio: 16 / 9,
    width: 0, height: 0, source: "default" };
}

/* ---- media pool roles ---- */
export type PoolTab = "shot" | "audio" | "text" |
  "trans" | "filter" | "adjust";
/** The editor pool takes timeline shots / audio / subtitle
 *  text only. Images (image/subject/character and reference/
 *  cover/final shot cards) stay in the canvas asset area and
 *  never enter the editor or backfill a clip/final card. */
export function poolRole(n: CanvasNode): PoolTab | null {
  if (n.kind === "shot")
    return shotRoleOf(n) === "timeline" ? "shot" : null;
  if (n.kind === "audio") return "audio";
  if (n.kind === "text") return "text";
  return null;
}
export const poolItems = (nodes: CanvasNode[], tab: PoolTab) =>
  nodes.filter((n) => poolRole(n) === tab);

/* ---- one linear time geometry ---- */
/* Track head must fit label + lock + eye/mute buttons
 * (28 + 24 + 24 + gaps); 64 clipped the track names. */
export const TRACK_HEAD_W = 88;
/** Breathing room after the last clip so its ring, the final
 *  ruler label and the playhead at total are never clipped. */
export const TIMELINE_END_PAD = 14;
/** px/sec that fits the WHOLE timeline (track head + end pad
 *  included) in the measured container width. Floored so the
 *  fitted width never exceeds the container by rounding.
 *  Returns null when nothing measurable / no duration. */
export function fitPxPerSec(total: number, availWidth: number):
  number | null {
  const inner = availWidth - TRACK_HEAD_W - TIMELINE_END_PAD;
  if (!(total > 0) || !(inner > 0)) return null;
  return Math.max(4, Math.min(160,
    Math.floor((inner / total) * 10) / 10));
}
/** Program-monitor frame box inside the measured stage: the
 *  project aspect fills whichever stage dimension limits it
 *  (height-limited stages get a full-height frame). */
export function stageBoxSize(availW: number, availH: number,
  ratio: number): { w: number; h: number } {
  if (!(availW > 0) || !(availH > 0) || !(ratio > 0))
    return { w: 0, h: 0 };
  const w = Math.min(availW, availH * ratio);
  return { w, h: w / ratio };
}
export const timeToX = (t: number, px: number) => t * px;
export const xToTime = (x: number, px: number) => x / px;
export const clipRect = (start: number, dur: number, px: number) =>
  ({ left: timeToX(start, px), width: Math.max(2, dur * px) });
export function rulerStep(px: number): number {
  for (const s of [0.5, 1, 2, 3, 5, 10, 15, 30, 60])
    if (s * px >= 56) return s;
  return 60;
}
export function rulerTicks(total: number, px: number) {
  const step = rulerStep(px); const out: { t: number; x: number }[] = [];
  for (let t = 0; t <= total + 1e-6; t += step)
    out.push({ t: Math.round(t * 10) / 10, x: timeToX(t, px) });
  if (out[out.length - 1]?.t !== total)
    out.push({ t: total, x: timeToX(total, px) });
  return out;
}
export interface ClipSpan { start: number; dur: number;
  shot: { data: StringMap } }
export function snapPoints(clips: ClipSpan[], playhead: number) {
  const pts = [0, playhead];
  for (const c of clips) {
    pts.push(c.start, c.start + c.dur);
    const sub = Number(c.shot.data.subtitleStartSec);
    if (sub > 0) pts.push(c.start + sub);
    for (const m of (c.shot.data.beats ?? "")
      .matchAll(/(\d+(?:\.\d+)?)\s*s/g))
      pts.push(c.start + Number(m[1]));
  }
  return pts;
}
export function snapTime(t: number, points: number[], thresh = 0.15) {
  let best = t; let dist = thresh;
  for (const p of points) {
    const d = Math.abs(t - p);
    if (d < dist) { dist = d; best = p; }
  }
  return best;
}

/* ---- trim maths: ripple moves followers, roll keeps total ---- */
export const MIN_DUR = 0.5;
export const trimDur = (dur: number, delta: number) =>
  Math.round(Math.max(MIN_DUR, dur + delta) * 10) / 10;
export function rollTrim(a: number, b: number, delta: number) {
  const d = Math.max(MIN_DUR - a, Math.min(b - MIN_DUR, delta));
  const na = Math.round((a + d) * 10) / 10;
  return [na, Math.round((a + b - na) * 10) / 10] as const;
}
/** Real waveform bars only; no placeholder peaks in the editor. */
export function realWaveform(n: CanvasNode | undefined): number[] {
  const raw = (n?.data.waveform ?? "").split(",").map(Number)
    .filter((v) => Number.isFinite(v) && v >= 0);
  return raw.length >= 8 ? raw.slice(0, 64) : [];
}

export const DEFAULT_SUBTITLE_COLOR = CONTENT_PAPER;
/** Subtitle safe area: the text block's bottom edge sits this
 *  far above the frame bottom by default, and never closer
 *  than SUBTITLE_MIN_BOTTOM_PCT — preview and export share
 *  the same numbers so white text never hugs the frame edge. */
export const SUBTITLE_SAFE_BOTTOM_PCT = 8;
export const SUBTITLE_MIN_BOTTOM_PCT = 6;
/** Effective subtitle bottom %: a stored choice wins, but the
 *  legacy 3% default (and anything under the safe floor) is
 *  lifted into the safe area without rewriting stored data. */
export function subtitleBottomPct(data: StringMap): number {
  const stored = Number(data.subtitleBottomPct);
  if (!(stored > 0)) return SUBTITLE_SAFE_BOTTOM_PCT;
  return Math.max(SUBTITLE_MIN_BOTTOM_PCT, Math.min(60, stored));
}
/** Subtitle rendering shared by preview + export: text only,
 *  NO background bar — readability from a deep outline/shadow
 *  that stays legible on a white frame. */
export const SUBTITLE_TEXT_SHADOW =
  `0 1px 2px ${CONTENT_BLACK}, 0 0 7px ${CONTENT_BLACK}d9, ` +
  `1px 0 0 ${CONTENT_BLACK}, -1px 0 0 ${CONTENT_BLACK}, ` +
  `0 1px 0 ${CONTENT_BLACK}, 0 -1px 0 ${CONTENT_BLACK}, ` +
  `1px 1px 0 ${CONTENT_BLACK}d9, -1px -1px 0 ${CONTENT_BLACK}d9, ` +
  `1px -1px 0 ${CONTENT_BLACK}d9, -1px 1px 0 ${CONTENT_BLACK}d9`;

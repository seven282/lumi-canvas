// Timeline keyframes + subtitle styles (v1.2.0).
// Keyframes are percentage marks inside a shot (0 = 首帧, 100 =
// 尾帧), stored as node.data.keyframes = "0,50,100". Subtitle
// styles are named presets stored per shot (data.subtitleStyle)
// and honoured by the ASS export (SRT carries no styling).
import { applySubOffset, subOffsetOf } from "./subtitle-timing";
import { splitDialogueCues } from "./subtitle-align";
import { estimateSpeechSeconds } from "./video-audio";

export const KEYFRAME_STOPS = [0, 25, 50, 75, 100] as const;

export function parseKeyframes(raw: string | undefined): number[] {
  if (!raw) return [];
  const values = raw
    .split(/[,\s]+/)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 100)
    .map((n) => Math.round(n));
  return [...new Set(values)].sort((a, b) => a - b);
}

export function serializeKeyframes(frames: number[]): string {
  return [...new Set(frames.map((n) => Math.round(n)))]
    .filter((n) => n >= 0 && n <= 100)
    .sort((a, b) => a - b)
    .join(",");
}

/** Toggle one stop; returns the next serialized value. */
export function toggleKeyframe(raw: string | undefined, stop: number): string {
  const frames = parseKeyframes(raw);
  const next = frames.includes(stop)
    ? frames.filter((f) => f !== stop)
    : [...frames, stop];
  return serializeKeyframes(next);
}

/** Absolute time of a keyframe inside its shot, for the edit list. */
export function keyframeTimeSec(
  shotStartSec: number,
  durationSec: number,
  stopPercent: number,
): number {
  return shotStartSec + (durationSec * stopPercent) / 100;
}

export interface SubtitleStyle {
  key: string;
  label: string;
  fontSize: number;
  /** ASS colours are &HAABBGGRR. */
  primaryColour: string;
  outlineColour: string;
  backColour: string;
  bold: boolean;
  /** ASS alignment: 2 = bottom centre, 8 = top centre. */
  alignment: number;
  marginV: number;
}

export const SUBTITLE_STYLES: SubtitleStyle[] = [
  {
    key: "classic",
    label: "经典白字黑边",
    fontSize: 48,
    primaryColour: "&H00FFFFFF",
    outlineColour: "&H00000000",
    backColour: "&H64000000",
    bold: true,
    alignment: 2,
    marginV: 36,
  },
  {
    key: "soft",
    label: "柔和半透明底",
    fontSize: 44,
    primaryColour: "&H00FFFFFF",
    outlineColour: "&H00000000",
    backColour: "&H96000000",
    bold: false,
    alignment: 2,
    marginV: 42,
  },
  {
    key: "yellow",
    label: "醒目黄字",
    fontSize: 52,
    primaryColour: "&H0000E6FF",
    outlineColour: "&H00000000",
    backColour: "&H64000000",
    bold: true,
    alignment: 2,
    marginV: 36,
  },
  {
    key: "top",
    label: "顶部标题式",
    fontSize: 46,
    primaryColour: "&H00FFFFFF",
    outlineColour: "&H00000000",
    backColour: "&H64000000",
    bold: true,
    alignment: 8,
    marginV: 40,
  },
];

export function subtitleStyleOf(key: string | undefined): SubtitleStyle {
  return SUBTITLE_STYLES.find((s) => s.key === key) ?? SUBTITLE_STYLES[0]!;
}

export interface AssCue {
  start: number;
  end: number;
  text: string;
  speaker?: string;
  /** English translation （字幕翻译预留 v1.2.7): exported as the
   *  second line under the Chinese when present. */
  translation?: string;
}

function assTime(sec: number): string {
  const total = Math.max(0, sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const cs = Math.floor((total - Math.floor(total)) * 100);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs)}`;
}

/** ASS subtitle file with the chosen style baked in — import into
 *  剪映 / Premiere / ffmpeg and the look travels with the text. */
export function buildAss(cues: AssCue[], style: SubtitleStyle): string {
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1920",
    "PlayResY: 1080",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,Microsoft YaHei,${style.fontSize},${style.primaryColour},&H000000FF,${style.outlineColour},${style.backColour},${style.bold ? -1 : 0},0,0,0,100,100,0,0,1,3,1,${style.alignment},24,24,${style.marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...cues.map((cue) => {
      const text = cue.text.replace(/\r?\n/g, "\\N");
      const translation = (cue.translation ?? "").trim().replace(/\r?\n/g, "\\N");
      const speaker = cue.speaker ? `${cue.speaker}：` : "";
      return `Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},Default,,0,0,0,,${speaker}${text}${translation ? `\\N${translation}` : ""}`;
    }),
    "",
  ];
  return lines.join("\n");
}

/** Build subtitle cues from edit shots (shared by SRT + ASS
 *  export so the two files always carry identical timing). */
export function subtitleCuesOf(
  shots: {
    durationSec: number;
    data: Record<string, string>;
    audios: { data: Record<string, string> }[];
  }[],
  ranges: { start: number; end: number }[],
): AssCue[] {
  return shots.flatMap((shot, i) => {
    const text = (shot.data.dialogue ?? "").trim();
    const range = ranges[i];
    if (!text || !range) return [];
    const linkedVoice = shot.audios.find((a) => (a.data.speaker ?? "").trim());
    const translation = (shot.data.dialogueEn ?? "").trim();
    const timed = applySubOffset(range, subOffsetOf(shot.data));
    const speaker = linkedVoice?.data.speaker?.trim();
    // Smart alignment (v1.4.5): a long line becomes several cues
    // inside the shot, each timed by its reading length. A
    // translated line stays one cue so the pair never desyncs.
    const pieces = translation ? [text] : splitDialogueCues(text);
    if (pieces.length <= 1) {
      return [{
        start: timed.start,
        end: timed.end,
        text,
        speaker,
        ...(translation ? { translation } : {}),
      }];
    }
    const weights = pieces.map((p) => Math.max(estimateSpeechSeconds(p), 0.4));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    const span = Math.max(timed.end - timed.start, pieces.length * 0.4);
    let cursor = timed.start;
    return pieces.map((piece, pieceIndex) => {
      const isLast = pieceIndex === pieces.length - 1;
      const end = isLast
        ? timed.start + span
        : cursor + (span * (weights[pieceIndex] ?? 0.4)) / totalWeight;
      const cue = {
        start: Math.round(cursor * 100) / 100,
        end: Math.round(end * 100) / 100,
        text: piece,
        speaker,
      };
      cursor = end;
      return cue;
    });
  });
}

/** Keyframe easing （关键帧缓动）: how motion between keyframes
 *  accelerates, stored per shot as data.keyframeEasing and written
 *  into the edit list so the editor applies the same curve. */
export const KEYFRAME_EASINGS = [
  { key: "linear", label: "线性" },
  { key: "ease-in", label: "缓入" },
  { key: "ease-out", label: "缓出" },
  { key: "ease-in-out", label: "缓入缓出" },
] as const;

export type KeyframeEasing = (typeof KEYFRAME_EASINGS)[number]["key"];

export function keyframeEasingOf(raw: string | undefined): KeyframeEasing {
  return KEYFRAME_EASINGS.some((e) => e.key === raw)
    ? (raw as KeyframeEasing)
    : "ease-in-out";
}

export function keyframeEasingLabel(raw: string | undefined): string {
  const key = keyframeEasingOf(raw);
  return KEYFRAME_EASINGS.find((e) => e.key === key)?.label ?? "缓入缓出";
}

/** Eased progress for a linear t in [0,1] — the curve the preview
 *  and the edit list both describe. */
export function easedProgress(t: number, easing: KeyframeEasing): number {
  const x = Math.min(1, Math.max(0, t));
  switch (easing) {
    case "linear":
      return x;
    case "ease-in":
      return x * x;
    case "ease-out":
      return 1 - (1 - x) * (1 - x);
    case "ease-in-out":
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
}

/** Batch subtitle sizes （字幕批量样式）: one tap sets every shot's
 *  data.subtitleSize; the ASS export honours it over the preset. */
export const SUBTITLE_SIZES = [
  { key: "small", label: "小字", fontSize: 40 },
  { key: "standard", label: "标准", fontSize: 48 },
  { key: "large", label: "大字", fontSize: 56 },
  { key: "xlarge", label: "特大", fontSize: 64 },
] as const;

export function subtitleFontSize(
  raw: string | undefined,
  fallback: number,
): number {
  const size = SUBTITLE_SIZES.find((s) => s.key === raw);
  return size ? size.fontSize : fallback;
}

/** Transition presets （转场预设， v1.2.2): named cuts stored as the
 *  shot's data.transition free text (the edit list / storyboard
 *  exports already carry it verbatim). "硬切" is the default. */
export const TRANSITION_PRESETS = [
  { key: "cut", label: "硬切" },
  { key: "fade", label: "淡入淡出" },
  { key: "dissolve", label: "叠化" },
  { key: "push-in", label: "推镜转场" },
  { key: "pull-out", label: "拉镜转场" },
  { key: "flash", label: "闪白" },
  { key: "black", label: "黑场" },
  { key: "match", label: "匹配剪辑" },
] as const;

/** Which preset a stored transition string matches (exact label),
 *  or null for a hand-written transition. */
export function transitionPresetOf(
  raw: string | undefined,
): (typeof TRANSITION_PRESETS)[number] | null {
  const value = (raw ?? "").trim() || "硬切";
  return TRANSITION_PRESETS.find((p) => p.label === value) ?? null;
}

/** Resample waveform peaks to a fixed bar count for the timeline
 *  audio track (max-pooling, so loud moments stay visible).
 *  Peaks are 0..100; the result is clamped to 8..100 so bars
 *  never vanish. */
export function resamplePeaks(peaks: number[], bars: number): number[] {
  if (bars <= 0) return [];
  const clean = peaks.filter((p) => Number.isFinite(p));
  if (clean.length === 0) return Array.from({ length: bars }, () => 8);
  return Array.from({ length: bars }, (_, i) => {
    const start = Math.floor((i * clean.length) / bars);
    const end = Math.max(start + 1, Math.floor(((i + 1) * clean.length) / bars));
    const peak = Math.max(...clean.slice(start, end));
    return Math.min(100, Math.max(8, Math.round(peak)));
  });
}

/** Translation coverage （字幕翻译预留）: how many dialogue shots
 *  already carry an English line, for export notices. */
export function translationCoverage(
  shots: { data: Record<string, string> }[],
): { translated: number; total: number } {
  const withDialogue = shots.filter((s) => (s.data.dialogue ?? "").trim());
  return {
    translated: withDialogue.filter((s) => (s.data.dialogueEn ?? "").trim())
      .length,
    total: withDialogue.length,
  };
}

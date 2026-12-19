// Video batch (v1.4.5, researched plan batch 3): multi-keyframe
// shot notes (Kling-style keyframe control), text-to-film script
// splitting （剪映图文成片式）, and subtitle cue splitting /
// duration alignment （智能字幕）. Pure functions, unit-tested in
// tests/optimize-145.test.ts.
import { alignedDurationSec } from "./subtitle-align";

export {
  alignedDurationSec,
  misalignedShots,
  splitDialogueCues,
} from "./subtitle-align";
import {
  keyframeEasingLabel,
  parseKeyframes,
} from "./timeline-keyframes";

/* ---- Multi-keyframe notes （多关键帧镜头） ------------------------- */

/** One-tap keyframe layouts, stored in data.keyframes as before. */
export const KEYFRAME_PRESETS = [
  { key: "ends", label: "首尾帧", stops: [0, 100] },
  { key: "three", label: "三关键帧", stops: [0, 50, 100] },
  { key: "five", label: "五关键帧", stops: [0, 25, 50, 75, 100] },
] as const;

/** Per-stop descriptions live in data.keyframeNotes as JSON
 *  {"0":"起始状态","50":"中段动作"}; junk reads as empty. */
export function parseKeyframeNotes(
  raw: string | undefined,
): Record<number, string> {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const notes: Record<number, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const stop = Number(key);
      if (
        Number.isFinite(stop) &&
        stop >= 0 &&
        stop <= 100 &&
        typeof value === "string" &&
        value.trim()
      ) {
        notes[Math.round(stop)] = value.trim().slice(0, 120);
      }
    }
    return notes;
  } catch {
    return {};
  }
}

export function serializeKeyframeNotes(
  notes: Record<number, string>,
): string {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(notes)) {
    if (value.trim()) clean[key] = value.trim().slice(0, 120);
  }
  return Object.keys(clean).length ? JSON.stringify(clean) : "";
}

/** Next serialized notes after editing one stop (empty clears it). */
export function withKeyframeNote(
  raw: string | undefined,
  stop: number,
  note: string,
): string {
  const notes = parseKeyframeNotes(raw);
  if (note.trim()) notes[stop] = note.trim();
  else delete notes[stop];
  return serializeKeyframeNotes(notes);
}

/** Prompt-ready keyframe line, or "" when the shot has no stops.
 *  Stops without a note still anchor the timing for the model. */
export function keyframePromptLine(data: Record<string, string>): string {
  const stops = parseKeyframes(data.keyframes);
  if (stops.length === 0) return "";
  const notes = parseKeyframeNotes(data.keyframeNotes);
  const parts = stops.map((stop) => {
    const label =
      stop === 0 ? "0% 起始" : stop === 100 ? "100% 收束" : `${stop}%`;
    return notes[stop] ? `${label}：${notes[stop]}` : label;
  });
  return `多关键帧（${keyframeEasingLabel(data.keyframeEasing)}）：${parts.join("；")}`;
}

/* ---- Text to film （图文成片） ------------------------------------ */

export interface FilmSegment {
  /** Dialogue / narration for the shot. */
  dialogue: string;
  /** Estimated shot duration in seconds. */
  durationSec: number;
}

const SEGMENT_MAX_CHARS = 42;

/** Split a script into shots: blank-line paragraphs first, long
 *  paragraphs by sentence, each segment timed from its reading
 *  length. Speaker prefixes （小鹿：…) stay on the dialogue. */
export function splitScriptToShots(script: string): FilmSegment[] {
  const paragraphs = script
    .split(/\n\s*\n/)
    .map((p) => p.trim().replace(/\s*\n\s*/g, ""))
    .filter(Boolean);
  const segments: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= SEGMENT_MAX_CHARS) {
      segments.push(paragraph);
      continue;
    }
    const sentences =
      paragraph.match(/[^。！？!?…]+[。！？!?…]?/g)?.map((s) => s.trim()) ??
      [paragraph];
    let buffer = "";
    for (const sentence of sentences.filter(Boolean)) {
      if (buffer && buffer.length + sentence.length > SEGMENT_MAX_CHARS) {
        segments.push(buffer);
        buffer = sentence;
      } else {
        buffer += sentence;
      }
      while (buffer.length > SEGMENT_MAX_CHARS * 1.6) {
        segments.push(buffer.slice(0, SEGMENT_MAX_CHARS));
        buffer = buffer.slice(SEGMENT_MAX_CHARS);
      }
    }
    if (buffer) segments.push(buffer);
  }
  return segments.slice(0, 60).map((dialogue) => ({
    dialogue,
    durationSec: alignedDurationSec(dialogue) || 3,
  }));
}

export function filmSummary(segments: FilmSegment[]): string {
  if (segments.length === 0) return "粘贴文案后自动拆成镜头";
  const total = segments.reduce((sum, s) => sum + s.durationSec, 0);
  return `拆成 ${segments.length} 个镜头 · 约 ${Math.round(total)} 秒，台词与时长自动对齐`;
}

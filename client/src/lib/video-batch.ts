// Multi-keyframe notes for shot prompts.
import { keyframeEasingLabel, parseKeyframes } from "./timeline-keyframes";

/* ---- Multi-keyframe notes （多关键帧镜头） --- */

/** Per-stop descriptions live in data.keyframeNotes as JSON {"0":"起始状态","50":"中段动作"}; junk reads as empty. */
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
        Number.isFinite(stop) && stop >= 0 && stop <= 100 && typeof value === "string" && value.trim()
      ) {
        notes[Math.round(stop)] = value.trim().slice(0, 120);
      }
    }
    return notes;
  } catch {
    return {};
  }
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



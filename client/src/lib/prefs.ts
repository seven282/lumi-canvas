// Per-device preferences in localStorage. The canvas runs in a
// sandboxed iframe on phones, where touching localStorage can throw
// a SecurityError — remembering is a nicety, never a render blocker.
import { clamp, rememberedGap } from "./core";
import { parsePromptHistory, pushPromptHistory } from "./prompt-history";

export function readSavedBoardId(): number | null {
  try {
    const saved = Number(window.localStorage.getItem("canvas-board-id"));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

export function writeSavedBoardId(id: number): void {
  try {
    window.localStorage.setItem("canvas-board-id", String(id));
  } catch {
    /* storage unavailable in this shell; the canvas still works */
  }
}

/** Docked inspector width: drag-resizable, remembered per device. */
export const INSPECTOR_MIN_W = 260;
export const INSPECTOR_MAX_W = 480;
export const INSPECTOR_DEFAULT_W = 320;

export function readSavedInspectorWidth(): number {
  try {
    const saved = Number(window.localStorage.getItem("canvas-inspector-width"));
    return Number.isFinite(saved) && saved > 0
      ? clamp(saved, INSPECTOR_MIN_W, INSPECTOR_MAX_W)
      : INSPECTOR_DEFAULT_W;
  } catch {
    return INSPECTOR_DEFAULT_W;
  }
}

export function writeSavedInspectorWidth(w: number): void {
  try {
    window.localStorage.setItem("canvas-inspector-width", String(Math.round(w)));
  } catch {
    /* storage unavailable; width just won't persist */
  }
}

/** Snap-spacing memory (吸附间距记忆): the gaps a drag snapped to,
 *  most recent last, capped at 12. The median becomes the preferred
 *  snap candidate and the default align gap on this device. */
const GAP_HISTORY_KEY = "canvas-gap-history";

export function readGapHistory(): number[] {
  try {
    const raw = window.localStorage.getItem(GAP_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (g): g is number =>
            typeof g === "number" && Number.isFinite(g) && g >= 4 && g <= 128,
        )
      : [];
  } catch {
    return [];
  }
}

export function recordGapUse(gap: number): void {
  if (!Number.isFinite(gap) || gap < 4 || gap > 128) return;
  try {
    const next = [...readGapHistory(), Math.round(gap)].slice(-12);
    window.localStorage.setItem(GAP_HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; spacing just won't be remembered */
  }
}

/** This device's remembered gap (24 until the user snaps a few). */
export function preferredGap(): number {
  return rememberedGap(readGapHistory());
}

/** Prompt history （提示词历史）: instructions the user generated
 *  with on this device, most recent first (see prompt-history.ts). */
const PROMPT_HISTORY_KEY = "canvas-prompt-history";

export function readPromptHistory(): string[] {
  try {
    return parsePromptHistory(window.localStorage.getItem(PROMPT_HISTORY_KEY));
  } catch {
    return [];
  }
}

export function recordPromptUse(instruction: string): string[] {
  const next = pushPromptHistory(readPromptHistory(), instruction);
  try {
    window.localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; history just won't persist */
  }
  return next;
}

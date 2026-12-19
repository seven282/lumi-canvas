// Per-device preferences in localStorage. The canvas runs in a
// sandboxed iframe on phones, where touching localStorage can throw
// a SecurityError — remembering is a nicety, never a render blocker.
import { clamp } from "./core";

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

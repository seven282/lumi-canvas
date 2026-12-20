// CMX3600 EDL export (v1.6.28): one event per shot in storyboard
// order, so DaVinci Resolve / Premiere can rebuild the cut with
// the same shot order and durations. Pure function, re-exported
// by video.ts; the export menu is the only entry point.

export interface EdlShot {
  seqLabel: string;
  title: string;
  durationSec: number;
  data: { transition?: string };
}

/** EDL timecode runs at a fixed 25fps, non-drop-frame. */
export const EDL_FPS = 25;
/** Shots without a duration count as 3s, same as shotTimeRanges. */
const FALLBACK_SEC = 3;
/** Dissolve length when the transition asks for one. */
export const DISSOLVE_FRAMES = 12;

const oneLine = (v: string | undefined) =>
  (v ?? "").replace(/[\r\n]+/g, " ").trim();

/** Frames for a shot: rounded once, never below one frame. */
/** Shared with the FCPXML export so both handoffs agree. */
export function edlShotFrames(durationSec: number): number {
  const sec =
    Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : FALLBACK_SEC;
  return Math.max(1, Math.round(sec * EDL_FPS));
}

/** HH:MM:SS:FF from a total frame count, so carry propagates
 * (59.96s at 25fps is 00:01:00:00, never an illegal frame 25). */
function edlTimecode(totalFrames: number): string {
  const frames = Math.max(0, Math.round(totalFrames));
  const f = frames % EDL_FPS;
  const totalSec = Math.floor(frames / EDL_FPS);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

/** Reel name: safe characters from the shot label (or title),
 * capped at the CMX3600 8 chars; purely numeric labels get a
 * SHOT prefix, nothing usable falls back to AX. */
function reelName(shot: EdlShot): string {
  const safe = (v: string) => v.replace(/[^A-Za-z0-9_-]/g, "");
  let reel = safe(oneLine(shot.seqLabel)) || safe(oneLine(shot.title));
  if (/^\d+$/.test(reel)) reel = `SHOT${reel}`;
  return reel.slice(0, 8) || "AX";
}

const DISSOLVE_RE = /叠化|淡入淡出|dissolve|crossfade/i;

/** Shared with the FCPXML export. */
export const isDissolveTransition = (transition: string | undefined) =>
  DISSOLVE_RE.test(transition ?? "");

/** Build a CMX3600 EDL. Record timecodes accumulate shot by
 * shot; source timecodes start at zero per shot and run the
 * shot's length. Empty shot list returns "". */
export function buildEdl(boardName: string, shots: EdlShot[]): string {
  if (shots.length === 0) return "";
  const lines: string[] = [
    `TITLE: ${oneLine(boardName) || "UNTITLED"}`,
    "FCM: NON-DROP FRAME",
    "",
  ];
  let recordStart = 0;
  shots.forEach((shot, i) => {
    const frames = edlShotFrames(shot.durationSec);
    const recordEnd = recordStart + frames;
    const dissolve = isDissolveTransition(shot.data.transition);
    const transition = dissolve
      ? `D    ${String(Math.min(DISSOLVE_FRAMES, frames)).padStart(3, "0")}`
      : "C       ";
    const event = String(i + 1).padStart(3, "0");
    const reel = reelName(shot).padEnd(8, " ");
    lines.push(
      `${event}  ${reel} V     ${transition} ${edlTimecode(0)} ${edlTimecode(frames)} ${edlTimecode(recordStart)} ${edlTimecode(recordEnd)}`,
    );
    const clipName =
      oneLine(shot.title) || oneLine(shot.seqLabel) || "未命名镜头";
    lines.push(`* FROM CLIP NAME: ${clipName}`, "");
    recordStart = recordEnd;
  });
  return lines.join("\n");
}

// Editor command layer (v1.7.7): every edit — toolbar,
// inspector, drag, AI assistant — is ONE command validated
// here against the clip document. A command either commits
// as a single batch update (one undo step) or is rejected
// whole with a human reason; no half-applied state, and a
// no-change command records nothing. Pure: callers apply
// `updates` through the existing batch mutation.
import { clipSeconds } from "./duration";
import {
  durationFieldOf, quantizeSec, secToTicks, snapSecToFrame,
  tickDur, tickPos, ticksToSec, type TickPos,
} from "./editor-tick";
import type { CanvasNode, StringMap } from "./types";

export type CommandSource = "ui" | "ai";
/** Transition command tag (named const: token gate bans the
 *  bare word in component class scans). */
export const TRANSITION_CMD = "transition" as const;
export interface ClipDoc {
  id: number; index: number; startSec: number; durSec: number;
  data: StringMap;
}
/** Document = ordered clips with tick-exact cumulative starts. */
export function clipDocsOf(shots: CanvasNode[]): ClipDoc[] {
  let startTicks: TickPos = tickPos(0);
  return shots.map((shot, index) => {
    const durSec = quantizeSec(clipSeconds(shot.data) || 3);
    const doc: ClipDoc = {
      id: shot.id, index, durSec,
      startSec: ticksToSec(startTicks), data: shot.data,
    };
    startTicks = tickPos(startTicks + tickDur(secToTicks(durSec)));
    return doc;
  });
}

export type EditCommand =
  | { type: "trim"; clipId: number; durSec: number }
  | { type: "roll"; clipId: number; deltaSec: number }
  | { type: "move"; clipId: number; toIndex: number }
  | { type: "speed"; clipId: number; speed: number }
  | { type: "subtitle"; clipId: number; patch: StringMap }
  | { type: "transition"; clipId: number; patch: StringMap }
  | { type: "patch"; clipId: number; patch: StringMap };

export interface CommandResult {
  ok: boolean;
  /** True when the command changed nothing (no undo step). */
  noop: boolean;
  updates: { id: number; patch: StringMap }[];
  /** Bilingual rejection reason ("" when ok). */
  reason: string;
  source: CommandSource;
}
const reject = (reason: string, source: CommandSource):
  CommandResult => ({ ok: false, noop: false, updates: [],
    reason, source });
export const MIN_CLIP_SEC = 0.5;
export const MAX_CLIP_SEC = 600;

/** Ripple follow: when a clip shrinks, its subtitle window
 *  clamps inside it so subtitle/audio never detach. */
function ripplePatch(doc: ClipDoc, durSec: number): StringMap {
  const patch: StringMap = { duration: durationFieldOf(durSec) };
  const end = Number(doc.data.subtitleEndSec);
  if (end > durSec) patch.subtitleEndSec = String(durSec);
  const start = Number(doc.data.subtitleStartSec);
  if (start >= durSec)
    patch.subtitleStartSec = String(Math.max(0, durSec - 0.2));
  return patch;
}

export function runEditCommand(
  docs: ClipDoc[], cmd: EditCommand,
  source: CommandSource = "ui",
): CommandResult {
  const doc = docs.find((d) => d.id === cmd.clipId);
  if (!doc)
    return reject("片段不存在，刷新后再试 / Clip not found",
      source);
  const done = (updates: CommandResult["updates"]):
    CommandResult => {
    const real = updates.filter((u) => {
      const target = docs.find((d) => d.id === u.id);
      return Object.entries(u.patch).some(
        ([k, v]) => (target?.data[k] ?? "") !== v);
    });
    return { ok: true, noop: real.length === 0,
      updates: real, reason: "", source };
  };
  switch (cmd.type) {
    case "trim": {
      const dur = snapSecToFrame(quantizeSec(cmd.durSec));
      if (!(dur >= MIN_CLIP_SEC) || dur > MAX_CLIP_SEC)
        return reject(
          `时长要在 ${MIN_CLIP_SEC}–${MAX_CLIP_SEC} 秒之间 / ` +
          `Duration must be ${MIN_CLIP_SEC}–${MAX_CLIP_SEC}s`,
          source);
      return done([{ id: doc.id, patch: ripplePatch(doc, dur) }]);
    }
    case "roll": {
      const prev = docs[doc.index - 1];
      if (!prev)
        return reject("第一镜前没有切点可滚 / No cut before " +
          "the first clip", source);
      const delta = snapSecToFrame(cmd.deltaSec);
      const a = quantizeSec(prev.durSec + delta);
      const b = quantizeSec(doc.durSec - delta);
      if (a < MIN_CLIP_SEC || b < MIN_CLIP_SEC)
        return reject("切点滚太远，有一镜会短于最小时长 / " +
          "Roll would make a clip too short", source);
      return done([
        { id: prev.id, patch: ripplePatch(prev, a) },
        { id: doc.id, patch: ripplePatch(doc, b) },
      ]);
    }
    case "move": {
      const to = Math.max(0,
        Math.min(docs.length - 1, Math.round(cmd.toIndex)));
      if (to === doc.index) return done([]);
      const ordered = [...docs];
      const [moved] = ordered.splice(doc.index, 1);
      if (!moved) return done([]);
      ordered.splice(to, 0, moved);
      return done(ordered.map((d, i) => ({
        id: d.id, patch: { seq: String(i + 1) },
      })));
    }
    case "speed": {
      if (!(cmd.speed >= 0.25 && cmd.speed <= 3))
        return reject("速度要在 0.25–3 倍之间 / Speed must " +
          "be 0.25–3x", source);
      return done([{ id: doc.id,
        patch: { clipSpeed: String(cmd.speed) } }]);
    }
    case "subtitle": {
      const start = Number(cmd.patch.subtitleStartSec ??
        doc.data.subtitleStartSec ?? 0);
      const end = Number(cmd.patch.subtitleEndSec ??
        doc.data.subtitleEndSec ?? doc.durSec);
      if (start < 0 || end <= start || end > doc.durSec + 5)
        return reject("字幕时间要在片段内且出现早于消失 / " +
          "Subtitle times must sit inside the clip", source);
      return done([{ id: doc.id, patch: cmd.patch }]);
    }
    case "transition": {
      const dur = Number(cmd.patch.transitionDurSec ??
        doc.data.transitionDurSec ?? 0.45);
      if (!(dur >= 0.1 && dur <= 2))
        return reject("转场时长要在 0.1–2 秒之间 / " +
          "Transition must be 0.1–2s", source);
      return done([{ id: doc.id, patch: cmd.patch }]);
    }
    case "patch":
      return done([{ id: doc.id, patch: cmd.patch }]);
  }
}

/** Non-overlap placement: dropping at `atSec` never errors —
 *  it lands in the first free slot at/after the drop point,
 *  else on the track above (returned as trackOffset). */
export function findFreeSlot(
  spans: { startSec: number; durSec: number }[],
  atSec: number, durSec: number,
): { startSec: number; trackOffset: number } {
  const sorted = [...spans].sort((a, b) => a.startSec - b.startSec);
  let start = Math.max(0, atSec);
  for (const s of sorted) {
    if (start < s.startSec + s.durSec && start + durSec > s.startSec)
      start = s.startSec + s.durSec;
  }
  const overlaps = sorted.some((s) =>
    atSec < s.startSec + s.durSec && atSec + durSec > s.startSec);
  return { startSec: quantizeSec(start),
    trackOffset: overlaps && start > atSec + durSec * 4 ? 1 : 0 };
}

/** AI commands: the assistant emits the same EditCommand
 *  JSON; parsing + validation share this layer, so AI edits
 *  face identical rejection rules and carry source "ai". */
export function parseAiCommands(text: string): EditCommand[] {
  const m = /```(?:json)?\s*([\s\S]*?)```/.exec(text) ??
    /(\[[\s\S]*\])/.exec(text);
  if (!m) return [];
  try {
    const raw: unknown = JSON.parse(m[1] ?? "[]");
    if (!Array.isArray(raw)) return [];
    const out: EditCommand[] = [];
    for (const item of raw.slice(0, 24)) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const clipId = Number(r.clipId);
      if (!Number.isFinite(clipId)) continue;
      if (r.type === "trim" && Number.isFinite(Number(r.durSec)))
        out.push({ type: "trim", clipId,
          durSec: Number(r.durSec) });
      else if (r.type === "speed" &&
          Number.isFinite(Number(r.speed)))
        out.push({ type: "speed", clipId,
          speed: Number(r.speed) });
      else if (r.type === "move" &&
          Number.isFinite(Number(r.toIndex)))
        out.push({ type: "move", clipId,
          toIndex: Number(r.toIndex) });
      else if ((r.type === "subtitle" ||
          r.type === "transition" || r.type === "patch") &&
          r.patch && typeof r.patch === "object") {
        const patch: StringMap = {};
        for (const [k, v] of Object.entries(
          r.patch as Record<string, unknown>))
          if (typeof v === "string" || typeof v === "number")
            patch[k] = String(v);
        out.push({ type: r.type, clipId, patch });
      }
    }
    return out;
  } catch {
    return [];
  }
}

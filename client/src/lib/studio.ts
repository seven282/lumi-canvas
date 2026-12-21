// Studio nodes (editor/script subtypes) + editor clip model.
// Subtypes ride existing kinds (frame/text) so no table rebuild
// or user-data migration is needed; data.cardType is the mark.
import { clipSeconds } from "./primitives";
import { resolveShotMedia, type ShotMedia } from "./shot-media";
import { planSubtitleFix, spokenLine, subtitleLine } from "./subtitle-qc";
import type { CanvasNode, StringMap } from "./types";

export type StudioAction =
  | "open-timeline" | "reshoot" | "replace" | "subtitles"
  | "separate-audio" | "range-regen" | "smart-subtitles"
  | "subtitle-style" | "script-doctor" | "script-assets"
  | "script-shots" | "publish-check" | "previs" | "trim" | "split"
  | "move-left" | "move-right" | "add-shot" | "backflow";
export type StudioActionFn = (
  action: StudioAction, node: CanvasNode,
  shot?: CanvasNode, range?: [number, number],
) => void;

export const cardTypeOf = (n: CanvasNode) => n.data.cardType ?? "";
export const isEditorNode = (n: CanvasNode) => cardTypeOf(n) === "editor";
export const EDITOR_NODE = {
  title: "多轨剪辑器", w: 420, h: 320,
  data: { cardType: "editor" },
};

export interface EditorClip {
  shot: CanvasNode; index: number; start: number; dur: number;
  media: ShotMedia; subtitle: string; audio: string;
}

/** Clips in timeline order with cumulative starts; audio label
 *  prefers a linked/separated audio card, then the sound field. */
export function editorClips(
  shots: CanvasNode[], nodes: CanvasNode[],
): EditorClip[] {
  const audioByShot = new Map<number, string[]>();
  for (const n of nodes) {
    const sid = Number(n.data.sourceShotId);
    if (n.kind === "audio" && sid > 0)
      audioByShot.set(sid, [...(audioByShot.get(sid) ?? []),
        n.title || "音频"]);
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let start = 0;
  return shots.map((shot, index) => {
    const dur = clipSeconds(shot.data) || 3;
    // Poster = linked first-frame card when the shot itself has
    // no image, so monitor/timeline never show a blank clip.
    const frame = byId.get(Number(shot.data.firstFrameId));
    const poster = shot.thumbUrl ?? shot.imageUrl ??
      frame?.thumbUrl ?? frame?.imageUrl ?? null;
    const clip: EditorClip = {
      shot, index, start, dur,
      media: resolveShotMedia(shot, poster),
      subtitle: subtitleLine(shot.data),
      audio: (audioByShot.get(shot.id) ?? []).join("、") ||
        shot.data.sound || shot.data.dialogue || "",
    };
    start += dur;
    return clip;
  });
}

/** Smart subtitles: transcript line per shot, deduped against
 *  burned-in text by the existing QC fix planner, timed from
 *  0.2s inside the shot. Shots without dialogue stay untouched
 *  (no invented transcript). */
export function smartSubtitleUpdates(shots: CanvasNode[]) {
  const updates: { id: number; data: StringMap }[] = [];
  let fixed = 0;
  for (const shot of shots) {
    const dur = clipSeconds(shot.data) || 3;
    const spoken = spokenLine(shot.data.dialogue ?? "");
    const plan = planSubtitleFix(shot.data, dur);
    const patch: StringMap = { ...plan.patch };
    if (spoken && !patch.subtitleOff) {
      patch.subtitleText = spoken;
      patch.subtitleOff = "";
      if (!patch.subtitleStartSec &&
        !(Number(shot.data.subtitleStartSec) > 0))
        patch.subtitleStartSec = "0.2";
    }
    const changed = Object.entries(patch).some(
      ([k, v]) => (shot.data[k] ?? "") !== v);
    if (changed) {
      updates.push({ id: shot.id, data: { ...shot.data, ...patch } });
      fixed += Math.max(1, plan.fixed.length);
    }
  }
  return { updates, fixed };
}

/** Clamp a user-picked regen range inside the clip. */
export function clampRange(
  dur: number, a: number, b: number,
): [number, number] {
  const lo = Math.max(0, Math.min(dur - 0.5, Math.min(a, b)));
  const hi = Math.max(lo + 0.5, Math.min(dur, Math.max(a, b)));
  return [Math.round(lo * 10) / 10, Math.round(hi * 10) / 10];
}
export const rangeLabel = (r: [number, number]) =>
  `${r[0].toFixed(1)}–${r[1].toFixed(1)} 秒`;

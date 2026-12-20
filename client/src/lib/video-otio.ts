// OpenTimelineIO export (v1.6.45): .otio handoff for DaVinci
// Resolve / Premiere beside the EDL (video-edl.ts) and FCPXML
// (video-fcpxml.ts). Schema strings follow the published OTIO
// 0.18 schemas. Shots have no media file yet, so each clip
// points at a MissingReference carrying the shot name — no
// invented media paths, and no Gap (importers skip gaps and
// the shot name would be lost). Pure function, re-exported by
// video.ts; the export menu （更多格式 → 剪辑 OTIO) is the
// only entry point.
import {
  DISSOLVE_FRAMES,
  EDL_FPS,
  edlShotFrames,
  isDissolveTransition,
  type EdlShot,
} from "./video-edl";
import { shotName, shotNote } from "./video-fcpxml";

export interface OtioShot extends EdlShot {
  data: { transition?: string; note?: string };
}

const clean = (v: string | undefined) => (v ?? "").trim();

/** RationalTime.1 at the shared 25fps, integer frames. */
const rationalTime = (frames: number) => ({
  OTIO_SCHEMA: "RationalTime.1",
  rate: EDL_FPS,
  value: frames,
});

/** TimeRange.1 starting at zero, the shot's own length. */
const timeRange = (frames: number) => ({
  OTIO_SCHEMA: "TimeRange.1",
  start_time: rationalTime(0),
  duration: rationalTime(frames),
});

function clipOf(shot: OtioShot, frames: number) {
  const name = shotName(shot);
  const note = clean(shot.data.note);
  const transition = clean(shot.data.transition);
  const lumi: Record<string, string> = {};
  if (note) lumi.note = note;
  if (transition) lumi.transition = transition;
  return {
    OTIO_SCHEMA: "Clip.2",
    name,
    source_range: timeRange(frames),
    media_references: {
      DEFAULT_MEDIA: {
        OTIO_SCHEMA: "MissingReference.1",
        name,
        available_range: null,
        metadata: {},
      },
    },
    active_media_reference_key: "DEFAULT_MEDIA",
    markers: note
      ? [
          {
            OTIO_SCHEMA: "Marker.2",
            name: "备注",
            color: "YELLOW",
            comment: shotNote(shot),
            marked_range: timeRange(frames),
            metadata: {},
          },
        ]
      : [],
    effects: [] as unknown[],
    metadata: { lumi_canvas: lumi },
  };
}

/** Build an OpenTimelineIO document (JSON, 2-space indent).
 * Clips accumulate shot by shot at 25fps with the EDL duration
 * rules (no duration = 3s, at least one frame). A dissolve
 * transition to the next shot becomes a Transition.1 between
 * the clips, split symmetrically and clamped to the shorter
 * neighbour; other transitions stay in the note/metadata.
 * Empty shot list returns "". */
export function buildOtio(boardName: string, shots: OtioShot[]): string {
  if (shots.length === 0) return "";
  const frames = shots.map((s) => edlShotFrames(s.durationSec));
  const children: unknown[] = [];
  shots.forEach((shot, i) => {
    const dur = frames[i] ?? 0;
    children.push(clipOf(shot, dur));
    const next = frames[i + 1];
    if (next != null && isDissolveTransition(shot.data.transition)) {
      // Centered on the cut, clamped so neither offset outruns
      // its neighbouring shot.
      const total = Math.min(DISSOLVE_FRAMES, dur, next);
      if (total > 0) {
        const inOffset = Math.floor(total / 2);
        children.push({
          OTIO_SCHEMA: "Transition.1",
          name: "叠化",
          transition_type: "SMPTE_Dissolve",
          in_offset: rationalTime(inOffset),
          out_offset: rationalTime(total - inOffset),
          metadata: {},
        });
      }
    }
  });
  const timeline = {
    OTIO_SCHEMA: "Timeline.1",
    name: clean(boardName) || "UNTITLED",
    global_start_time: rationalTime(0),
    metadata: {
      lumi_canvas: { fps: EDL_FPS, shots: shots.length },
    },
    tracks: {
      OTIO_SCHEMA: "Stack.1",
      name: "tracks",
      source_range: null,
      markers: [] as unknown[],
      effects: [] as unknown[],
      metadata: {},
      children: [
        {
          OTIO_SCHEMA: "Track.1",
          name: "V1",
          kind: "Video",
          source_range: null,
          markers: [] as unknown[],
          effects: [] as unknown[],
          metadata: {},
          children,
        },
      ],
    },
  };
  return `${JSON.stringify(timeline, null, 2)}\n`;
}

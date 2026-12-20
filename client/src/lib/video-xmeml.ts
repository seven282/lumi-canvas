// FCP7 XML (xmeml) export (v1.6.47): Premiere Pro / DaVinci
// Resolve handoff beside the EDL (video-edl.ts), FCPXML
// (video-fcpxml.ts) and OTIO (video-otio.ts). Shots have no
// media file yet, so each clipitem references a <file> with a
// name and duration but no <pathurl> — an offline placeholder
// that keeps its timeline slot and shot name, with no invented
// media path. Pure function, re-exported by video.ts; the
// export menu （更多格式 → 剪辑 FCP7 XML) is the only entry point.
import {
  DISSOLVE_FRAMES,
  EDL_FPS,
  edlShotFrames,
  isDissolveTransition,
  type EdlShot,
} from "./video-edl";
import { escapeXml, shotName, shotNote } from "./video-fcpxml";

export interface XmemlShot extends EdlShot {
  data: { transition?: string; note?: string; dialogue?: string };
}

const clean = (v: string | undefined) => (v ?? "").trim();

/** <rate> block at the shared 25fps, non-drop-frame. */
const rate = (indent: string) => [
  `${indent}<rate>`,
  `${indent}  <timebase>${EDL_FPS}</timebase>`,
  `${indent}  <ntsc>FALSE</ntsc>`,
  `${indent}</rate>`,
];

/** Marker comment: card note + transition line (shotNote, as
 * the FCPXML/OTIO handoffs carry it) plus the dialogue, so a
 * hard-cut transition and the spoken line survive the import. */
function markerComment(shot: XmemlShot): string {
  const lines: string[] = [];
  if (shotNote(shot)) lines.push(shotNote(shot));
  if (clean(shot.data.dialogue))
    lines.push(`对白：${clean(shot.data.dialogue)}`);
  return lines.join("\n");
}

/** Build an xmeml version 5 document. Clipitems accumulate
 * shot by shot at 25fps with the EDL duration rules (no
 * duration = 3s, at least one frame); in/out run from zero
 * per shot, start/end place it on the timeline. A dissolve
 * transition to the next shot becomes a centered Cross
 * Dissolve <transitionitem> clamped to the shorter neighbour;
 * other transitions stay in the marker. Empty shot list
 * returns "". */
export function buildXmeml(boardName: string, shots: XmemlShot[]): string {
  if (shots.length === 0) return "";
  const project = clean(boardName) || "UNTITLED";
  const frames = shots.map((s) => edlShotFrames(s.durationSec));
  const total = frames.reduce((sum, f) => sum + f, 0);
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE xmeml>`,
    `<xmeml version="5">`,
    `  <sequence id="sequence-1">`,
    `    <name>${escapeXml(project)}</name>`,
    `    <duration>${total}</duration>`,
    ...rate("    "),
    `    <timecode>`,
    ...rate("      "),
    `      <string>00:00:00:00</string>`,
    `      <frame>0</frame>`,
    `      <displayformat>NDF</displayformat>`,
    `    </timecode>`,
    `    <media>`,
    `      <video>`,
    `        <format>`,
    `          <samplecharacteristics>`,
    ...rate("            "),
    `            <width>1920</width>`,
    `            <height>1080</height>`,
    `            <anamorphic>FALSE</anamorphic>`,
    `            <pixelaspectratio>square</pixelaspectratio>`,
    `            <fielddominance>none</fielddominance>`,
    `          </samplecharacteristics>`,
    `        </format>`,
    `        <track>`,
  ];
  let offset = 0;
  shots.forEach((shot, i) => {
    const dur = frames[i] ?? 0;
    const name = escapeXml(shotName(shot));
    const comment = markerComment(shot);
    lines.push(
      `          <clipitem id="clipitem-${i + 1}">`,
      `            <name>${name}</name>`,
      `            <enabled>TRUE</enabled>`,
      `            <duration>${dur}</duration>`,
      ...rate("            "),
      `            <start>${offset}</start>`,
      `            <end>${offset + dur}</end>`,
      `            <in>0</in>`,
      `            <out>${dur}</out>`,
      `            <file id="file-${i + 1}">`,
      `              <name>${name}</name>`,
      `              <duration>${dur}</duration>`,
      ...rate("              "),
      `              <media>`,
      `                <video>`,
      `                  <samplecharacteristics>`,
      `                    <width>1920</width>`,
      `                    <height>1080</height>`,
      `                  </samplecharacteristics>`,
      `                </video>`,
      `              </media>`,
      `            </file>`,
      `            <sourcetrack>`,
      `              <mediatype>video</mediatype>`,
      `              <trackindex>1</trackindex>`,
      `            </sourcetrack>`,
    );
    if (comment) {
      lines.push(
        `            <marker>`,
        `              <name>备注</name>`,
        `              <comment>${escapeXml(comment)}</comment>`,
        `              <in>0</in>`,
        `              <out>${dur}</out>`,
        `            </marker>`,
      );
    }
    lines.push(`          </clipitem>`);
    offset += dur;
    const next = frames[i + 1];
    if (next != null && isDissolveTransition(shot.data.transition)) {
      // Centered on the cut, clamped so it never outruns
      // either neighbouring shot.
      const dissolve = Math.min(DISSOLVE_FRAMES, dur, next);
      const start = offset - Math.floor(dissolve / 2);
      lines.push(
        `          <transitionitem>`,
        `            <start>${start}</start>`,
        `            <end>${start + dissolve}</end>`,
        `            <alignment>center</alignment>`,
        `            <effect>`,
        `              <name>Cross Dissolve</name>`,
        `              <effectid>Cross Dissolve</effectid>`,
        `              <effecttype>transition</effecttype>`,
        `              <mediatype>video</mediatype>`,
        `              <effectcategory>Dissolve</effectcategory>`,
        `            </effect>`,
        `          </transitionitem>`,
      );
    }
  });
  lines.push(
    `        </track>`,
    `      </video>`,
    `    </media>`,
    `  </sequence>`,
    `</xmeml>`,
    ``,
  );
  return lines.join("\n");
}

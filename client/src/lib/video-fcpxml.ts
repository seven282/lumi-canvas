// FCPXML export (v1.6.39): Final Cut Pro / DaVinci Resolve
// handoff beside the CMX3600 EDL (video-edl.ts). Shots have no
// media file yet, so each one becomes a named <gap> placeholder
// carrying its duration and notes — no invented media paths.
// Pure function, re-exported by video.ts; the export menu
// （更多格式 → 剪辑 FCPXML) is the only entry point.
import {
  DISSOLVE_FRAMES,
  EDL_FPS,
  edlShotFrames,
  isDissolveTransition,
  type EdlShot,
} from "./video-edl";

export interface FcpxmlShot extends EdlShot {
  data: { transition?: string; note?: string };
}

/** Built-in Cross Dissolve Motion template, as FCP writes it. */
const CROSS_DISSOLVE_UID =
  ".../Transitions.localized/Dissolves.localized/" +
  "Cross Dissolve.localized/Cross Dissolve.motr";

/** Escape user text for XML attributes and element content,
 * and drop characters XML 1.0 forbids outright. */
export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const clean = (v: string | undefined) => (v ?? "").trim();

/** Rational time at the shared 25fps, e.g. 63 frames = "63/25s". */
const time = (frames: number) => `${frames}/${EDL_FPS}s`;

/** Shot display name: "01 开场", falling back like the EDL.
 *  Shared with the OTIO export so both handoffs agree. */
export function shotName(shot: FcpxmlShot): string {
  const seq = clean(shot.seqLabel);
  const title = clean(shot.title);
  if (seq && title) return `${seq} ${title}`;
  return title || seq || "未命名镜头";
}

/** Note lines kept on the placeholder: the card note plus the
 * transition to the next shot (also expressed as a real
 * <transition> when it is a dissolve with a next shot). */
export function shotNote(shot: FcpxmlShot): string {
  const lines: string[] = [];
  if (clean(shot.data.note)) lines.push(clean(shot.data.note));
  if (clean(shot.data.transition))
    lines.push(`转场→${clean(shot.data.transition)}`);
  return lines.join("\n");
}

/** Build an FCPXML 1.9 document. Gaps accumulate shot by shot
 * at 25fps with the EDL duration rules (no duration = 3s).
 * A dissolve transition to the next shot becomes a centered
 * Cross Dissolve; other transitions stay in the note.
 * Empty shot list returns "". */
export function buildFcpxml(boardName: string, shots: FcpxmlShot[]): string {
  if (shots.length === 0) return "";
  const project = clean(boardName) || "UNTITLED";
  const frames = shots.map((s) => edlShotFrames(s.durationSec));
  const total = frames.reduce((sum, f) => sum + f, 0);
  const hasDissolve = shots.some(
    (s, i) => i < shots.length - 1 && isDissolveTransition(s.data.transition),
  );
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!DOCTYPE fcpxml>`,
    `<fcpxml version="1.9">`,
    `  <resources>`,
    `    <format id="r1" name="FFVideoFormat1080p25" frameDuration="1/${EDL_FPS}s" width="1920" height="1080" colorSpace="1-1-1 (Rec. 709)"/>`,
  ];
  if (hasDissolve)
    lines.push(
      `    <effect id="r2" name="Cross Dissolve" uid="${CROSS_DISSOLVE_UID}"/>`,
    );
  lines.push(
    `  </resources>`,
    `  <library>`,
    `    <event name="${escapeXml(project)}">`,
    `      <project name="${escapeXml(project)}">`,
    `        <sequence format="r1" duration="${time(total)}" tcStart="0s" tcFormat="NDF">`,
    `          <spine>`,
  );
  let offset = 0;
  shots.forEach((shot, i) => {
    const dur = frames[i] ?? 0;
    const note = shotNote(shot);
    const gap =
      `            <gap name="${escapeXml(shotName(shot))}"` +
      ` offset="${time(offset)}" duration="${time(dur)}"`;
    if (note) lines.push(`${gap}>`, `              <note>${escapeXml(note)}</note>`, `            </gap>`);
    else lines.push(`${gap}/>`);
    offset += dur;
    const next = frames[i + 1];
    if (next != null && isDissolveTransition(shot.data.transition)) {
      // Centered on the cut, clamped so it never outruns
      // either neighbouring shot.
      const dissolve = Math.min(DISSOLVE_FRAMES, dur, next);
      const start = offset - Math.floor(dissolve / 2);
      lines.push(
        `            <transition name="Cross Dissolve" offset="${time(start)}" duration="${time(dissolve)}">`,
        `              <filter-video ref="r2" name="Cross Dissolve"/>`,
        `            </transition>`,
      );
    }
  });
  lines.push(
    `          </spine>`,
    `        </sequence>`,
    `      </project>`,
    `    </event>`,
    `  </library>`,
    `</fcpxml>`,
    ``,
  );
  return lines.join("\n");
}

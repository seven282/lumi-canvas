// Export preflight: merged export accepts real video only.
// A shot without a playable clip is marked 缺失 and blocks
// export — an image never substitutes for a missing clip
// (same rule as the editor pool/timeline/monitor).
import type { ShotMedia } from "./shot-media";

export interface PreflightRow {
  shotId: number;
  title: string;
  media: ShotMedia;
  /** Real clip, or missing (no image fallback exists). */
  use: "video" | "missing";
  resolution: string;
}

export interface Preflight {
  rows: PreflightRow[];
  video: number;
  missing: number;
  totalSec: number;
  /** Shots blocking export (no real clip). */
  blockers: PreflightRow[];
  canExport: () => boolean;
}

export function buildPreflight(
  shots: { id: number; title: string; data: Record<string, string> }[],
  media: ShotMedia[],
): Preflight {
  const rows: PreflightRow[] = shots.map((shot, i) => {
    const m = media[i]!;
    const w = Number(shot.data.genVideoW);
    const h = Number(shot.data.genVideoH);
    return {
      shotId: shot.id, title: shot.title, media: m,
      use: m.hasVideo ? "video" : "missing",
      resolution: w > 0 && h > 0 ? `${w}×${h}` : "",
    };
  });
  const blockers = rows.filter((r) => !r.media.hasVideo);
  return {
    rows,
    video: rows.filter((r) => r.use === "video").length,
    missing: blockers.length,
    totalSec: rows.reduce((a, r) => a + r.media.durationSec, 0),
    blockers,
    canExport: () => rows.length > 0 && blockers.length === 0,
  };
}

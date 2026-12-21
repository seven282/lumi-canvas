// Export preflight (v1.6.67): the merged-film export never
// silently swaps a missing clip for an image again. Three
// explicit modes; 真视频 mode refuses while any shot lacks a
// real clip, 混合 lists every image fallback per shot.
import type { ShotMedia } from "./shot-media";

export type ExportMode = "video" | "image" | "mixed";

export const EXPORT_MODE_LABEL: Record<ExportMode, string> = {
  video: "真视频成片", image: "图片动画预览", mixed: "混合导出",
};

/** Filename suffix so an image preview is never mistaken for
 *  the real film on disk. */
export const EXPORT_MODE_SUFFIX: Record<ExportMode, string> = {
  video: "真视频成片", image: "图片动画预览", mixed: "混合导出",
};

export interface PreflightRow {
  shotId: number;
  title: string;
  media: ShotMedia;
  /** Intrinsic source: real clip, image fallback, or nothing. */
  use: "video" | "image" | "missing";
  resolution: string;
}

export interface Preflight {
  rows: PreflightRow[];
  video: number;
  image: number;
  missing: number;
  totalSec: number;
  /** Shots blocking 真视频 mode (no real clip). */
  blockers: PreflightRow[];
  canExport: (mode: ExportMode) => boolean;
}

export function buildPreflight(
  shots: { id: number; title: string; data: Record<string, string> }[],
  media: ShotMedia[],
): Preflight {
  const rows: PreflightRow[] = shots.map((shot, i) => {
    const m = media[i]!;
    const use = m.hasVideo ? "video" : m.poster ? "image" : "missing";
    const w = Number(shot.data.genVideoW);
    const h = Number(shot.data.genVideoH);
    return {
      shotId: shot.id, title: shot.title, media: m, use,
      resolution: w > 0 && h > 0 ? `${w}×${h}` : "",
    };
  });
  const blockers = rows.filter((r) => !r.media.hasVideo);
  return {
    rows,
    video: rows.filter((r) => r.use === "video").length,
    image: rows.filter((r) => r.use === "image").length,
    missing: rows.filter((r) => r.use === "missing").length,
    totalSec: rows.reduce((a, r) => a + r.media.durationSec, 0),
    blockers,
    canExport: (m) => rows.length > 0 &&
      (m === "video" ? blockers.length === 0
        : m === "image" ? rows.every((r) => r.media.poster)
        : rows.every((r) => r.use !== "missing")),
  };
}

/** Default mode: all-video boards export 真视频， anything else
 *  starts on 混合 so the fallback is visible, never silent. */
export function defaultExportMode(media: ShotMedia[]): ExportMode {
  return media.length > 0 && media.every((m) => m.hasVideo)
    ? "video" : "mixed";
}

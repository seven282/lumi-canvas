// Leaf video QC types (review #419): subtitle/continuity/audio
// modules import these instead of video.ts, breaking the SCC.

export type CardData = Record<string, string>;

export interface QcCheck {
key: string;
label: string;
status: "ok" | "warn" | "missing";
hint: string;
}

export interface ShotQcContext {
linkedSubjects: number;
hasFirstFrame: boolean;
hasLastFrame: boolean;
durationSec: number;
/** Previous shot's screen direction, for the join check. */
prevDirection?: string;
prevLighting?: string;
prevScene?: string;
/** Continuity context: previous shot's anchor / last frame, and whether a next shot follows this one. */
prevVisualAnchor?: string;
prevLastFrameId?: string;
hasNext?: boolean;
}

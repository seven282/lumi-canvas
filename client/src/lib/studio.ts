// Studio node actions: script-card operations + per-shot
// 图生视频 entry. (The multi-track editor node/workspace was
// removed in v1.7.14; legacy editor cards render as plain
// frame cards, their data untouched.)
import type { CanvasNode } from "./types";

export type StudioAction =
  | "script-doctor" | "script-assets" | "script-shots"
  | "publish-check" | "previs" | "video-gen";
export type StudioActionFn = (
  action: StudioAction, node: CanvasNode,
) => void;

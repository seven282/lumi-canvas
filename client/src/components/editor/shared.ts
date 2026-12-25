// Shared editor types/helpers (v1.6.81 five-zone workspace).
import type { OnBatchShotDataFn, NodeFn } from "../../lib/app-shared";
import type { EditorClip, StudioAction } from "../../lib/studio";
import type { CanvasNode, StringMap } from "../../lib/types";

export type SelType = "video" | "subtitle" | "audio" | "trans";
export type FitMode = "contain" | "cover" | "blur";
export const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:` +
  `${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const FILTERS: Record<string, string> = {
  "": "无", warm: "暖阳", cool: "清冷", mono: "黑白", vivid: "鲜艳",
};
export const TRANSITIONS = ["", "淡入淡出", "叠化", "黑场", "闪白"];
export const filterCss = (d: StringMap) => {
  const base = { warm: "sepia(.35) saturate(1.2)",
    cool: "hue-rotate(15deg) saturate(.9)", mono: "grayscale(1)",
    vivid: "saturate(1.5) contrast(1.1)" }[d.filterKey ?? ""] ?? "";
  return `${base} brightness(${d.adjBright || 1}) ` +
    `contrast(${d.adjContrast || 1}) saturate(${d.adjSat || 1})`;
};
export interface EditorTools {
  onExportSrt: () => void; onExportAss: () => void;
  onExportEditList: () => void; onExportStoryboardBatch: () => void;
  onGenerateShots: () => void; onVideoGenShots: () => void;
  onAddShot: () => void; onPreview: () => void;
  onBatchShotData: OnBatchShotDataFn;
  onApplyMusic: (targets: CanvasNode[], line: string) => void;
  onCreateFilmShots: (segments:
    { dialogue: string; durationSec: number }[]) => void;
  onDeleteClip: NodeFn;
  edges: { id: number; fromId: number; toId: number }[];
}
export type { EditorClip, StudioAction };

/** Proxy preview quality: full / half / quarter frame. */
export type ProxyQuality = "full" | "half" | "quarter";
export const PROXY_LABEL: Record<ProxyQuality, string> = {
  full: "全", half: "半", quarter: "四分之一",
};
/** Clip-type colour pair classes (tokens.css --ed-*): pool
 *  cards and timeline clips of one type share the colour. */
export const TYPE_CLS: Record<string, string> = {
  video: "bg-ed-video-soft text-ed-video",
  subtitle: "bg-ed-subtitle-soft text-ed-subtitle",
  audio: "bg-ed-audio-soft text-ed-audio",
  trans: "bg-ed-trans-soft text-ed-trans",
};

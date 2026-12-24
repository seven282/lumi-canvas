// Adjustable editor layout (v1.7.7): panel sizes, collapsed
// state, which content each side slot shows, and one-tap
// presets. Layout is VIEW state: persisted locally, never in
// undo. Phones keep the fixed stack + drawers (no free
// layout on old Android WebViews).
export type PanelContent =
  | "pool" | "preview" | "inspector" | "timeline"
  | "keyframe" | "script";
export type LayoutPreset = "edit" | "subtitle" | "keyframe";
export interface EditorLayout {
  poolW: number; inspectorW: number; timelineH: number;
  poolCollapsed: boolean; inspectorCollapsed: boolean;
  left: PanelContent; right: PanelContent;
  preset: LayoutPreset;
}
export const LAYOUT_KEY = "lumi-editor-layout";
export const DEFAULT_LAYOUT: EditorLayout = {
  poolW: 208, inspectorW: 240, timelineH: 176,
  poolCollapsed: false, inspectorCollapsed: false,
  left: "pool", right: "inspector", preset: "edit",
};
export const PANEL_MIN = { poolW: 160, inspectorW: 200,
  timelineH: 120 } as const;
export const PANEL_MAX = { poolW: 360, inspectorW: 400,
  timelineH: 360 } as const;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
export function clampLayout(l: EditorLayout): EditorLayout {
  return {
    ...l,
    poolW: clamp(l.poolW, PANEL_MIN.poolW, PANEL_MAX.poolW),
    inspectorW: clamp(l.inspectorW,
      PANEL_MIN.inspectorW, PANEL_MAX.inspectorW),
    timelineH: clamp(l.timelineH,
      PANEL_MIN.timelineH, PANEL_MAX.timelineH),
  };
}
export function presetLayout(preset: LayoutPreset): EditorLayout {
  if (preset === "subtitle")
    return { ...DEFAULT_LAYOUT, preset, poolW: 176,
      inspectorW: 300, timelineH: 150, right: "script" };
  if (preset === "keyframe")
    return { ...DEFAULT_LAYOUT, preset, poolW: 176,
      inspectorW: 280, timelineH: 240, right: "keyframe" };
  return { ...DEFAULT_LAYOUT };
}
/** Panel switcher: a slot shows another content; picking the
 *  content the other slot shows swaps the two slots. */
export function switchPanel(
  l: EditorLayout, slot: "left" | "right",
  content: PanelContent,
): EditorLayout {
  const other = slot === "left" ? "right" : "left";
  if (l[other] === content)
    return { ...l, [slot]: content, [other]: l[slot] };
  return { ...l, [slot]: content };
}
const CONTENTS: PanelContent[] = ["pool", "preview",
  "inspector", "timeline", "keyframe", "script"];
export function parseLayout(raw: string | null): EditorLayout {
  if (!raw) return { ...DEFAULT_LAYOUT };
  try {
    const r = JSON.parse(raw) as Partial<EditorLayout>;
    const content = (v: unknown, fallback: PanelContent) =>
      CONTENTS.includes(v as PanelContent)
        ? (v as PanelContent) : fallback;
    return clampLayout({
      poolW: Number(r.poolW) || DEFAULT_LAYOUT.poolW,
      inspectorW: Number(r.inspectorW) ||
        DEFAULT_LAYOUT.inspectorW,
      timelineH: Number(r.timelineH) || DEFAULT_LAYOUT.timelineH,
      poolCollapsed: r.poolCollapsed === true,
      inspectorCollapsed: r.inspectorCollapsed === true,
      left: content(r.left, "pool"),
      right: content(r.right, "inspector"),
      preset: r.preset === "subtitle" || r.preset === "keyframe"
        ? r.preset : "edit",
    });
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}
export const serializeLayout = (l: EditorLayout): string =>
  JSON.stringify(clampLayout(l));

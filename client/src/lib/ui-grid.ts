// UI layout grid system （栅格系统， v1.2.7): column grid over
// the artboard (margin + gutter + N columns, the Figma/Bootstrap
// model), an overlay geometry the editor draws, an off-grid
// audit, and one-tap snap of every element's x/width onto column
// edges. Pure logic over UiDesign; rendering in UiDesign.tsx.
import type { UiDesign, UiElement } from "./ui-design";

export interface UiGridSpec {
  columns: number;
  margin: number;
  gutter: number;
}

export const UI_GRID_PRESETS: { key: string; label: string; spec: UiGridSpec }[] = [
  { key: "off", label: "栅格关", spec: { columns: 0, margin: 16, gutter: 16 } },
  { key: "4", label: "4 列", spec: { columns: 4, margin: 16, gutter: 16 } },
  { key: "8", label: "8 列", spec: { columns: 8, margin: 24, gutter: 16 } },
  { key: "12", label: "12 列", spec: { columns: 12, margin: 24, gutter: 24 } },
];

export function gridPresetOf(key: string): UiGridSpec {
  return (
    UI_GRID_PRESETS.find((p) => p.key === key)?.spec ??
    UI_GRID_PRESETS[0]?.spec ?? { columns: 0, margin: 16, gutter: 16 }
  );
}

export interface GridColumn {
  x: number;
  w: number;
}

/** Column geometry for a frame width. Margin/gutter shrink on
 *  narrow frames so columns never go negative. */
export function gridColumns(frameW: number, spec: UiGridSpec): GridColumn[] {
  const cols = Math.max(0, Math.round(spec.columns));
  if (cols === 0 || frameW <= 0) return [];
  const margin = Math.min(spec.margin, Math.max(0, frameW / 8));
  const gutter = Math.min(spec.gutter, Math.max(0, frameW / 16));
  const inner = frameW - margin * 2;
  const colW = (inner - gutter * (cols - 1)) / cols;
  if (colW <= 0) return [];
  return Array.from({ length: cols }, (_, i) => ({
    x: margin + i * (colW + gutter),
    w: colW,
  }));
}

/** Every x a snapped element edge may land on (column starts and
 *  ends), sorted. */
export function gridEdges(frameW: number, spec: UiGridSpec): number[] {
  const edges = new Set<number>();
  for (const col of gridColumns(frameW, spec)) {
    edges.add(Math.round(col.x));
    edges.add(Math.round(col.x + col.w));
  }
  return [...edges].sort((a, b) => a - b);
}

function nearestEdge(edges: number[], value: number): number {
  let best = value;
  let bestDist = Infinity;
  for (const edge of edges) {
    const dist = Math.abs(edge - value);
    if (dist < bestDist) {
      bestDist = dist;
      best = edge;
    }
  }
  return best;
}

/** Snap one element's left and right edges to the nearest column
 *  edges (width follows). Elements narrower than a gutter keep
 *  their width and only move. */
export function snapElementToGrid(
  el: UiElement,
  frameW: number,
  spec: UiGridSpec,
): UiElement {
  const edges = gridEdges(frameW, spec);
  if (edges.length === 0) return el;
  const left = nearestEdge(edges, el.x);
  const right = nearestEdge(edges, el.x + el.w);
  if (right - left < 24) return { ...el, x: left };
  return { ...el, x: left, w: right - left };
}

export function snapDesignToGrid(
  design: UiDesign,
  spec: UiGridSpec,
): UiDesign {
  if (spec.columns <= 0) return design;
  return {
    ...design,
    elements: design.elements.map((el) =>
      el.locked || el.hidden
        ? el
        : snapElementToGrid(el, design.frame.w, spec),
    ),
  };
}

/** How many visible, unlocked elements sit off the grid (either
 *  edge more than 2pt from a column edge). */
export function offGridCount(design: UiDesign, spec: UiGridSpec): number {
  const edges = gridEdges(design.frame.w, spec);
  if (edges.length === 0) return 0;
  const near = (v: number) => edges.some((e) => Math.abs(e - v) <= 2);
  return design.elements.filter(
    (el) => !el.hidden && !el.locked && (!near(el.x) || !near(el.x + el.w)),
  ).length;
}

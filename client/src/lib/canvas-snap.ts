// Component engineering (v1.3.4): alignment/spacing snapping
// split from hooks/useCanvasPointer.ts into a pure function —
// see docs/COMPONENTS.md. Behaviour unchanged; nodes/guides
// are explicit parameters now, so tests pin the geometry.
import { snapGapCandidates } from "./layout-smart";
import { preferredGap } from "./prefs";
import type { LockedGuide } from "./canvas-groups";

export interface SnapDrag {
  dragIds: number[];
  startPositions: Record<number, { x: number; y: number; w: number; h: number }>;
  startViewport: { k: number };
}

export interface SnapNode {
  id: number; x: number; y: number; w: number; h: number;
}

/** Alignment + spacing snapping: adjust a drag delta so moving
 *  edges/centres line up with other cards, or the gap to a neighbour
 *  lands on a common spacing (8/16/24/32/40/48/64). Returns guide
 *  lines with labels plus live gap measurements to nearest
 *  neighbours, Figma-style. */
export function snapDelta(
  nodes: SnapNode[],
  lockedGuides: LockedGuide[],
  drag: SnapDrag,
  rawDx: number,
  rawDy: number,
): {
  dx: number; dy: number;
  guideX: number | null; guideY: number | null;
  labelX: string | null; labelY: string | null;
  atX: number; atY: number;
  measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
} {
  const positions = Object.values(drag.startPositions);
  const empty: {
    dx: number; dy: number; guideX: number | null; guideY: number | null;
    labelX: string | null; labelY: string | null; atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  } = {
    dx: rawDx, dy: rawDy, guideX: null, guideY: null,
    labelX: null, labelY: null, atX: 0, atY: 0, measures: [],
  };
  if (positions.length === 0) return empty;
  const minX = Math.min(...positions.map((p) => p.x)) + rawDx;
  const maxX = Math.max(...positions.map((p) => p.x + p.w)) + rawDx;
  const minY = Math.min(...positions.map((p) => p.y)) + rawDy;
  const maxY = Math.max(...positions.map((p) => p.y + p.h)) + rawDy;
  const anchorsX = [minX, (minX + maxX) / 2, maxX];
  const anchorsY = [minY, (minY + maxY) / 2, maxY];
  const threshold = 8 / drag.startViewport.k;
  const dragSet = new Set(drag.dragIds);
  const best: {
    x: { adjust: number; guide: number; label: string; bias: number } | null;
    y: { adjust: number; guide: number; label: string; bias: number } | null;
  } = { x: null, y: null };
  // The remembered gap competes with a head start (bias < 1), so
  // near-ties land on the spacing this user actually uses.
  const gapCandidates = snapGapCandidates(preferredGap());
  const remembered = gapCandidates[0];
  const considerX = (adjust: number, guide: number, label: string, bias = 1) => {
    if (
      Math.abs(adjust) <= threshold &&
      (!best.x || Math.abs(adjust) * bias < Math.abs(best.x.adjust) * best.x.bias)
    ) {
      best.x = { adjust, guide, label, bias };
    }
  };
  const considerY = (adjust: number, guide: number, label: string, bias = 1) => {
    if (
      Math.abs(adjust) <= threshold &&
      (!best.y || Math.abs(adjust) * bias < Math.abs(best.y.adjust) * best.y.bias)
    ) {
      best.y = { adjust, guide, label, bias };
    }
  };
  // Locked reference guides （参考线锁定） snap with priority
  // (bias < 1 wins near-ties against card alignment).
  for (const guide of lockedGuides) {
    if (guide.axis === "x") {
      for (const anchor of anchorsX) {
        considerX(guide.pos - anchor, guide.pos, "锁定参考线", 0.5);
      }
    } else {
      for (const anchor of anchorsY) {
        considerY(guide.pos - anchor, guide.pos, "锁定参考线", 0.5);
      }
    }
  }
  // Candidate prefilter (item 8): a card can only influence the
  // result if an x-anchor is within snap range of the drag box
  // (alignment/spacing on X), a y-anchor is (Y), or it sits within
  // the 480px gap-measure range. Everything else is skipped in
  // both passes below — exact superset, results unchanged.
  const maxGap = Math.max(...gapCandidates);
  const candidates = nodes.filter((o) => {
    if (dragSet.has(o.id)) return false;
    const xBand = o.x - threshold - maxGap <= maxX && minX <= o.x + o.w + threshold + maxGap;
    const yBand = o.y - threshold - maxGap <= maxY && minY <= o.y + o.h + threshold + maxGap;
    const near = o.x + o.w >= minX - 480 && o.x <= maxX + 480 &&
      o.y + o.h >= minY - 480 && o.y <= maxY + 480;
    return xBand || yBand || near;
  });
  for (const o of candidates) {
    for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
      for (const anchor of anchorsX) considerX(cand - anchor, cand, "对齐");
    }
    for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
      for (const anchor of anchorsY) considerY(cand - anchor, cand, "对齐");
    }
    // Spacing snap: neighbour on the same row/column band.
    const rowOverlap = o.y < maxY && o.y + o.h > minY;
    const colOverlap = o.x < maxX && o.x + o.w > minX;
    if (rowOverlap) {
      for (const gap of gapCandidates) {
        const bias = gap === remembered ? 0.7 : 1;
        considerX(o.x + o.w + gap - minX, o.x + o.w, `间距 ${gap}`, bias);
        considerX(o.x - gap - maxX, o.x, `间距 ${gap}`, bias);
      }
    }
    if (colOverlap) {
      for (const gap of gapCandidates) {
        const bias = gap === remembered ? 0.7 : 1;
        considerY(o.y + o.h + gap - minY, o.y + o.h, `间距 ${gap}`, bias);
        considerY(o.y - gap - maxY, o.y, `间距 ${gap}`, bias);
      }
    }
  }
  const dx = rawDx + (best.x?.adjust ?? 0);
  const dy = rawDy + (best.y?.adjust ?? 0);
  const bx1 = minX + (best.x?.adjust ?? 0);
  const bx2 = maxX + (best.x?.adjust ?? 0);
  const by1 = minY + (best.y?.adjust ?? 0);
  const by2 = maxY + (best.y?.adjust ?? 0);
  // Live gap measurements to the nearest neighbour on each side.
  const measures: typeof empty.measures = [];
  const near: {
    left: { gap: number; edge: number; midY: number } | null;
    right: { gap: number; edge: number; midY: number } | null;
    top: { gap: number; edge: number; midX: number } | null;
    bottom: { gap: number; edge: number; midX: number } | null;
  } = { left: null, right: null, top: null, bottom: null };
  for (const o of candidates) {
    const rowOverlap = o.y < by2 && o.y + o.h > by1;
    const colOverlap = o.x < bx2 && o.x + o.w > bx1;
    if (rowOverlap) {
      const midY = (Math.max(o.y, by1) + Math.min(o.y + o.h, by2)) / 2;
      const gapL = bx1 - (o.x + o.w);
      if (gapL >= 0 && gapL < 480 && (!near.left || gapL < near.left.gap)) near.left = { gap: gapL, edge: o.x + o.w, midY };
      const gapR = o.x - bx2;
      if (gapR >= 0 && gapR < 480 && (!near.right || gapR < near.right.gap)) near.right = { gap: gapR, edge: o.x, midY };
    }
    if (colOverlap) {
      const midX = (Math.max(o.x, bx1) + Math.min(o.x + o.w, bx2)) / 2;
      const gapT = by1 - (o.y + o.h);
      if (gapT >= 0 && gapT < 480 && (!near.top || gapT < near.top.gap)) near.top = { gap: gapT, edge: o.y + o.h, midX };
      const gapB = o.y - by2;
      if (gapB >= 0 && gapB < 480 && (!near.bottom || gapB < near.bottom.gap)) near.bottom = { gap: gapB, edge: o.y, midX };
    }
  }
  const { left, right, top, bottom } = near;
  if (left && left.gap > 0.5) measures.push({ x1: left.edge, y1: left.midY, x2: bx1, y2: left.midY, label: `${Math.round(left.gap)}`, vertical: false });
  if (right && right.gap > 0.5) measures.push({ x1: bx2, y1: right.midY, x2: right.edge, y2: right.midY, label: `${Math.round(right.gap)}`, vertical: false });
  if (top && top.gap > 0.5) measures.push({ x1: top.midX, y1: top.edge, x2: top.midX, y2: by1, label: `${Math.round(top.gap)}`, vertical: true });
  if (bottom && bottom.gap > 0.5) measures.push({ x1: bottom.midX, y1: by2, x2: bottom.midX, y2: bottom.edge, label: `${Math.round(bottom.gap)}`, vertical: true });
  return {
    dx, dy,
    guideX: best.x?.guide ?? null,
    guideY: best.y?.guide ?? null,
    labelX: best.x?.label ?? null,
    labelY: best.y?.label ?? null,
    atX: (bx1 + bx2) / 2,
    atY: (by1 + by2) / 2,
    measures,
  };
}

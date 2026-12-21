// Canvas layout engine: align/distribute/snap spacing.
// Pure logic, unit-tested; no DOM, no React.

export type AlignMode =
  | "left" | "center-x" | "right"
  | "top" | "middle-y" | "bottom"
  | "center-both"
  | "distribute-x" | "distribute-y"
  | "row-gap" | "column-gap"
  | "smart";

export interface AlignCard { id: number; x: number; y: number; w: number; h: number }

/** Multi-selection alignment. Distribute keeps the outer
 *  span, equalises gaps (3+); row/column-gap packs in
 *  reading order with a fixed gap. */
export function alignCards(
  cards: AlignCard[],
  mode: AlignMode,
  gap = 24,
): { id: number; x: number; y: number }[] {
  if (cards.length < 2) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
  const minX = Math.min(...cards.map((c) => c.x));
  const maxX = Math.max(...cards.map((c) => c.x + c.w));
  const minY = Math.min(...cards.map((c) => c.y));
  const maxY = Math.max(...cards.map((c) => c.y + c.h));
  const round = (n: number) => Math.round(n);
  switch (mode) {
    case "left": return cards.map((c) => ({ id: c.id, x: round(minX), y: round(c.y) }));
    case "right": return cards.map((c) => ({ id: c.id, x: round(maxX - c.w), y: round(c.y) }));
    case "center-x": return cards.map((c) => ({ id: c.id, x: round((minX + maxX) / 2 - c.w / 2), y: round(c.y) }));
    case "top": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round(minY) }));
    case "bottom": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round(maxY - c.h) }));
    case "middle-y": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round((minY + maxY) / 2 - c.h / 2) }));
    // 双轴居中 (v1.5.9, tldraw "align center" idea): one step to the
    // selection bounding-box centre on both axes — exactly the
    // center-x x and the middle-y y, same reference box.
    case "center-both": return cards.map((c) => ({
      id: c.id,
      x: round((minX + maxX) / 2 - c.w / 2),
      y: round((minY + maxY) / 2 - c.h / 2),
    }));
    case "distribute-x": {
      if (cards.length < 3) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
      const sorted = [...cards].sort((a, b) => a.x - b.x || a.y - b.y);
      const totalW = sorted.reduce((s, c) => s + c.w, 0);
      const g = (maxX - minX - totalW) / (sorted.length - 1);
      let x = minX;
      return sorted.map((c) => { const u = { id: c.id, x: round(x), y: round(c.y) }; x += c.w + g; return u; });
    }
    case "distribute-y": {
      if (cards.length < 3) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
      const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
      const totalH = sorted.reduce((s, c) => s + c.h, 0);
      const g = (maxY - minY - totalH) / (sorted.length - 1);
      let y = minY;
      return sorted.map((c) => { const u = { id: c.id, x: round(c.x), y: round(y) }; y += c.h + g; return u; });
    }
    case "row-gap": {
      const sorted = [...cards].sort((a, b) => a.x - b.x || a.y - b.y);
      let x = minX;
      return sorted.map((c) => { const u = { id: c.id, x: round(x), y: round(minY) }; x += c.w + gap; return u; });
    }
    case "column-gap": {
      const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
      let y = minY;
      return sorted.map((c) => { const u = { id: c.id, x: round(minX), y: round(y) }; y += c.h + gap; return u; });
    }
    case "smart":
      return smartDistribute(cards, gap);
  }
}

export interface AlignPlanCard extends AlignCard { locked?: boolean }

export interface AlignPlan {
  updates: { id: number; x: number; y: number }[];
  /** Unlocked cards that take part (the reference box is theirs). */
  movable: number;
  /** Locked cards left exactly where they are. */
  skippedLocked: number;
}

/** Plan one align/distribute step: locked cards never move
 *  nor enter the reference box; <2 movable plans nothing
 *  (no save/undo). Caller applies in one batch. */
export function planAlign(
  cards: AlignPlanCard[],
  mode: AlignMode,
  gap = 24,
): AlignPlan {
  const movableCards = cards.filter((c) => !c.locked);
  const skippedLocked = cards.length - movableCards.length;
  if (movableCards.length < 2) {
    return { updates: [], movable: movableCards.length, skippedLocked };
  }
  return {
    updates: alignCards(movableCards, mode, gap),
    movable: movableCards.length,
    skippedLocked,
  };
}

/** Band clustering: cards share a band when cross-axis
 *  spans overlap by >half the smaller span. */
function clusterBands(
  cards: AlignCard[],
  axis: "row" | "column",
): AlignCard[][] {
  const sorted = [...cards].sort((a, b) =>
    axis === "row" ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y,
  );
  const bands: AlignCard[][] = [];
  for (const card of sorted) {
    const start = axis === "row" ? card.y : card.x;
    const size = axis === "row" ? card.h : card.w;
    const band = bands.find((b) => {
      const first = b[0];
      if (!first) return false;
      const bStart = axis === "row" ? first.y : first.x;
      const bSize = axis === "row" ? first.h : first.w;
      const overlap =
        Math.min(start + size, bStart + bSize) - Math.max(start, bStart);
      return overlap > Math.min(size, bSize) / 2;
    });
    if (band) band.push(card);
    else bands.push([card]);
  }
  return bands;
}

/** Smart distribute: recognise rough rows/columns, pack
 *  each band with one equal gap, align cross axis. Bands
 *  keep their origin; fewer bands wins, ties go to rows. */
export function smartDistribute(
  cards: AlignCard[],
  gap = 24,
): { id: number; x: number; y: number }[] {
  if (cards.length < 2) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
  const rows = clusterBands(cards, "row");
  const columns = clusterBands(cards, "column");
  const useRows = rows.length <= columns.length;
  const bands = useRows ? rows : columns;
  const out: { id: number; x: number; y: number }[] = [];
  for (const band of bands) {
    if (useRows) {
      const sorted = [...band].sort((a, b) => a.x - b.x || a.y - b.y);
      const top = Math.min(...sorted.map((c) => c.y));
      let x = Math.min(...sorted.map((c) => c.x));
      for (const c of sorted) {
        out.push({ id: c.id, x: Math.round(x), y: Math.round(top) });
        x += c.w + gap;
      }
    } else {
      const sorted = [...band].sort((a, b) => a.y - b.y || a.x - b.x);
      const left = Math.min(...sorted.map((c) => c.x));
      let y = Math.min(...sorted.map((c) => c.y));
      for (const c of sorted) {
        out.push({ id: c.id, x: Math.round(left), y: Math.round(y) });
        y += c.h + gap;
      }
    }
  }
  return out;
}

/** Remembered gap: median of recent gaps (last 12),
 *  clamped; falls back to 24. */
export function rememberedGap(history: number[], fallback = 24): number {
  const valid = history
    .filter((g) => Number.isFinite(g) && g >= 4 && g <= 128)
    .slice(-12)
    .sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const mid = Math.floor(valid.length / 2);
  const median =
    valid.length % 2 === 1
      ? (valid[mid] ?? fallback)
      : ((valid[mid - 1] ?? fallback) + (valid[mid] ?? fallback)) / 2;
  return Math.round(Math.min(128, Math.max(4, median)));
}

/** Snap candidates, remembered gap first, 8pt family as
 *  backup; de-duplicated. */
export function snapGapCandidates(remembered: number): number[] {
  const gaps: number[] = [];
  if (Number.isFinite(remembered) && remembered >= 4 && remembered <= 128) {
    gaps.push(Math.round(remembered));
  }
  for (const g of SNAP_GAPS) if (!gaps.includes(g)) gaps.push(g);
  return gaps;
}

/** Edge auto-scroll speed: quadratic ease-in with depth. */
export function edgeScrollSpeed(intoMargin: number, margin: number, maxSpeed = 16): number {
  if (intoMargin <= 0 || margin <= 0) return 0;
  const t = Math.min(1, intoMargin / margin);
  return maxSpeed * t * t;
}

/** Velocity smoothing (~90ms lerp) for edge auto-scroll. */
export function smoothVelocity(current: number, target: number, dtMs: number): number {
  const t = 1 - Math.exp(-Math.max(0, dtMs) / 90);
  return current + (target - current) * t;
}

/** Common spacing values a drag snaps to (8pt grid family). */
export const SNAP_GAPS = [8, 16, 24, 32, 40, 48, 64] as const;

/** Nearest spot to `center` where a w×h card overlaps no existing
 *  card (frames excluded); spirals out in 64px rings. */
export function findFreeSpotNear(
  cards: readonly { kind: string; x: number; y: number; w: number; h: number }[],
  w: number, h: number, center: { x: number; y: number },
): { x: number; y: number } {
  const gap = 28, baseX = center.x - w / 2, baseY = center.y - h / 2;
  const overlaps = (x: number, y: number) => cards.some((n) => n.kind !== "frame" &&
    x < n.x + n.w + gap && x + w + gap > n.x && y < n.y + n.h + gap && y + h + gap > n.y);
  if (!overlaps(baseX, baseY)) return { x: baseX, y: baseY };
  for (let ring = 1; ring <= 28; ring++) {
    const offsets: { dx: number; dy: number }[] = [];
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++)
      if (Math.max(Math.abs(i), Math.abs(j)) === ring) offsets.push({ dx: i * 64, dy: j * 64 });
    offsets.sort((a, b) => a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy));
    for (const o of offsets) if (!overlaps(baseX + o.dx, baseY + o.dy))
      return { x: baseX + o.dx, y: baseY + o.dy };
  }
  return { x: baseX, y: baseY };
}

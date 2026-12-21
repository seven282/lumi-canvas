// Card flip （水平 / 垂直翻转， v1.6.84): image-bearing cards and
// shape cards mirror their picture / shape only — card text,
// labels and chrome never mirror, so words stay readable.
// State lives in the card's existing data JSON (flipH / flipV
// === "1"); old cards without the fields are unflipped. No
// schema change. Multi-selection flip mirrors every movable
// card's position around the selection centre and toggles the
// flippable ones; text cards only travel. Locked cards
// (layerLocked, or a locked character/subject reference) and
// frames never move — same guard family as align (planAlign).
import type { Kind, StringMap } from "./types";

export type FlipAxis = "h" | "v";

export interface FlipState {
  h: boolean;
  v: boolean;
}

/** Kinds whose picture/shape can mirror (canFlip opt-in, tldraw-style).
 *  Shot covers stay out: the canvas PNG export does not draw them,
 *  so a flipped cover would export unflipped. */
export const FLIPPABLE_KINDS: readonly Kind[] = [
  "image",
  "character",
  "subject",
  "ipadapter",
  "instantid",
  "shape",
];

export function canFlipKind(kind: Kind): boolean {
  return FLIPPABLE_KINDS.includes(kind);
}

/** Flip state from card data; missing fields (old cards) = unflipped. */
export function flipStateOf(data: StringMap): FlipState {
  return { h: data.flipH === "1", v: data.flipV === "1" };
}

/** CSS class for the flipped layer (styles/components-controls.css),
 *  so components need no new inline styles. */
export function flipClassName(data: StringMap): string {
  const flip = flipStateOf(data);
  if (flip.h && flip.v) return "flip-hv";
  if (flip.h) return "flip-h";
  if (flip.v) return "flip-v";
  return "";
}

/** Either lock blocks flipping: the card lock (layerLocked,防误拖）
 *  or a locked character/subject reference (data.locked). */
export function isFlipLocked(card: { kind: Kind; data: StringMap }): boolean {
  if (card.data.layerLocked === "1") return true;
  return (
    (card.kind === "character" || card.kind === "subject") &&
    card.data.locked === "1"
  );
}

export interface FlipCard {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  data: StringMap;
}

export interface FlipUpdate {
  id: number;
  x?: number;
  y?: number;
  data?: StringMap;
}

export type FlipBlock = "readonly" | "empty" | "locked" | "not-flippable";

export interface FlipPlan {
  updates: FlipUpdate[];
  /** Cards whose flip state toggled. */
  flipped: number;
  /** Cards whose position mirrored. */
  moved: number;
  /** Locked cards left untouched (multi-selection). */
  skippedLocked: number;
  /** Why nothing happened; null when updates is non-empty. */
  blocked: FlipBlock | null;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

function toggledData(card: FlipCard, axis: FlipAxis): StringMap {
  const key = axis === "h" ? "flipH" : "flipV";
  return { ...card.data, [key]: card.data[key] === "1" ? "" : "1" };
}

/**
 * Plan a flip for the selection. Single card: toggle its own
 * flip state, position untouched. Multi: mirror movable cards
 * around the movable selection's centre (locked cards and
 * frames stay out of the reference box, like align), toggling
 * flippable kinds; text and other kinds only travel, their
 * content is never mirrored. Pure — the caller saves updates
 * in one batch so undo sees one step.
 */
export function planFlip(
  cards: readonly FlipCard[],
  axis: FlipAxis,
  readOnly = false,
): FlipPlan {
  const empty: FlipPlan = {
    updates: [],
    flipped: 0,
    moved: 0,
    skippedLocked: 0,
    blocked: null,
  };
  if (cards.length === 0) return { ...empty, blocked: "empty" };
  if (readOnly) return { ...empty, blocked: "readonly" };

  const only = cards.length === 1 ? cards[0] : undefined;
  if (only) {
    if (!canFlipKind(only.kind)) return { ...empty, blocked: "not-flippable" };
    if (isFlipLocked(only)) return { ...empty, blocked: "locked" };
    return {
      updates: [{ id: only.id, data: toggledData(only, axis) }],
      flipped: 1,
      moved: 0,
      skippedLocked: 0,
      blocked: null,
    };
  }

  const movable = cards.filter((c) => c.kind !== "frame" && !isFlipLocked(c));
  const skippedLocked = cards.filter(
    (c) => c.kind !== "frame" && isFlipLocked(c),
  ).length;
  if (movable.length === 0) {
    return {
      ...empty,
      skippedLocked,
      blocked: skippedLocked > 0 ? "locked" : "not-flippable",
    };
  }
  const minX = Math.min(...movable.map((c) => c.x));
  const minY = Math.min(...movable.map((c) => c.y));
  const maxX = Math.max(...movable.map((c) => c.x + c.w));
  const maxY = Math.max(...movable.map((c) => c.y + c.h));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const updates: FlipUpdate[] = [];
  let flipped = 0;
  let moved = 0;
  for (const card of movable) {
    const update: FlipUpdate = { id: card.id };
    if (axis === "h") {
      const x = round2(2 * cx - card.x - card.w);
      if (Math.abs(x - card.x) > 0.001) {
        update.x = x;
        moved += 1;
      }
    } else {
      const y = round2(2 * cy - card.y - card.h);
      if (Math.abs(y - card.y) > 0.001) {
        update.y = y;
        moved += 1;
      }
    }
    if (canFlipKind(card.kind)) {
      update.data = toggledData(card, axis);
      flipped += 1;
    }
    if (update.x != null || update.y != null || update.data != null) {
      updates.push(update);
    }
  }
  if (updates.length === 0) {
    return {
      ...empty,
      skippedLocked,
      blocked: skippedLocked > 0 ? "locked" : "not-flippable",
    };
  }
  return { updates, flipped, moved, skippedLocked, blocked: null };
}

/** Shift+H / Shift+V flip keys. Plain H/V stay the hand/select
 *  tools; any other modifier or IME composition disqualifies.
 *  e.code-matched so keyboard layout cannot reroute it. */
export function flipKeyAxis(e: {
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  code: string;
  isComposing?: boolean;
}): FlipAxis | null {
  if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) {
    return null;
  }
  if (e.code === "KeyH") return "h";
  if (e.code === "KeyV") return "v";
  return null;
}

/** Draw an image into a rect honouring flip — the one path every
 *  PNG export uses, so exports match the canvas. */
export function drawFlippedImage(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
  flip: FlipState,
): void {
  if (!flip.h && !flip.v) {
    ctx.drawImage(src, x, y, w, h);
    return;
  }
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(flip.h ? -1 : 1, flip.v ? -1 : 1);
  ctx.drawImage(src, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** A flipped copy of a canvas (cutout exports); unflipped returns as-is. */
export function flippedCanvas(
  canvas: HTMLCanvasElement,
  flip: FlipState,
): HTMLCanvasElement {
  if (!flip.h && !flip.v) return canvas;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d");
  if (!ctx) return canvas;
  ctx.translate(flip.h ? canvas.width : 0, flip.v ? canvas.height : 0);
  ctx.scale(flip.h ? -1 : 1, flip.v ? -1 : 1);
  ctx.drawImage(canvas, 0, 0);
  return out;
}

/** Mirror a crop box inside its frame (trim after flip). */
export function mirrorBBox<T extends { x: number; y: number; w: number; h: number }>(
  bbox: T,
  frameW: number,
  frameH: number,
  flip: FlipState,
): T {
  return {
    ...bbox,
    x: flip.h ? frameW - bbox.x - bbox.w : bbox.x,
    y: flip.v ? frameH - bbox.y - bbox.h : bbox.y,
  };
}

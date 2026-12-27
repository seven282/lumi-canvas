// Shared card-action definitions (review17 #571): the card
// "more" menu and the right-click menu render the same actions
// from this one table instead of two hand-written JSX copies
// drifting apart (labels/hints live here once).
//
// Action gating (v1.7.25): availability predicates live here
// too, so every entry point (card top bar, more menu, context
// menu, multi-select bar, keyboard) judges the same action the
// same way instead of hand-copying kind lists / boundary checks
// that drift (the context menu had lost "subject" and the
// generating gate the top bar had; layer actions stayed
// clickable at the stacking boundary and reported success).
import { canFlipKind, isFlipLocked } from "./card-flip";
import type { Kind, StringMap } from "./types";

interface CardActionDef {
  key: string;
  label: string;
  ariaLabel: string;
  hint?: string;
  danger?: boolean;
}

export const CARD_ACTION = {
  preview: { key: "preview", label: "放大预览", ariaLabel: "放大预览图片" },
  duplicate: { key: "duplicate", label: "复制这张卡", ariaLabel: "复制这张卡", hint: "Ctrl+D" },
  connect: { key: "connect", label: "连线", ariaLabel: "连线到另一张卡" },
  delete: { key: "delete", label: "删除这张卡", ariaLabel: "删除这张卡", hint: "Del", danger: true },
} as const satisfies Record<string, CardActionDef>;

export type LayerMode = "top" | "up" | "down" | "bottom";
export const CARD_LAYER_ACTIONS: (CardActionDef & { mode: LayerMode })[] = [
  { key: "layer-top", mode: "top", label: "移到最上层", ariaLabel: "卡片移到最上层" },
  { key: "layer-up", mode: "up", label: "上移一层", ariaLabel: "卡片上移一层" },
  { key: "layer-down", mode: "down", label: "下移一层", ariaLabel: "卡片下移一层" },
  { key: "layer-bottom", mode: "bottom", label: "移到最下层", ariaLabel: "卡片移到最下层" },
];

/** Kinds AI generation can start from (top bar, context menu,
 *  batch queue share this one list). */
export const GENERATABLE_KINDS: Kind[] = ["subject", "character", "shot", "image", "prompt"];

export function isGeneratableKind(kind: Kind): boolean {
  return GENERATABLE_KINDS.includes(kind);
}

/** Generate / variant availability for one card: hidden for
 *  non-generatable kinds, disabled while that card is already
 *  generating (re-triggering would double-spend), else enabled. */
export function generateGate(
  kind: Kind,
  generating: boolean,
): { visible: boolean; disabled: boolean } {
  if (!isGeneratableKind(kind)) return { visible: false, disabled: true };
  return { visible: true, disabled: generating };
}

/** Paste availability: an empty clipboard disables the menu
 *  entry instead of a clickable item that only toasts. */
export function pasteGate(clipboardCount: number): { disabled: boolean } {
  return { disabled: clipboardCount <= 0 };
}

/** Flip availability mirroring planFlip's blocked rules:
 *  empty selection, a single non-flippable or locked card, or a
 *  multi-selection with no movable (non-frame, unlocked) card
 *  cannot flip. Menus disable on this; the keyboard path keeps
 *  planFlip's explanatory notice. */
export function flipGate(
  cards: readonly { kind: Kind; data: StringMap }[],
): { disabled: boolean } {
  if (cards.length === 0) return { disabled: true };
  if (cards.length === 1) {
    const only = cards[0];
    return { disabled: !only || !canFlipKind(only.kind) || isFlipLocked(only) };
  }
  return { disabled: !cards.some((c) => c.kind !== "frame" && !isFlipLocked(c)) };
}

/** Stacking-order position (bottom first) among the cards a
 *  layer move considers: frames sit out unless the target is
 *  the frame itself, pinned cards float above (same order
 *  useLayers.moveLayer applies). -1 when the target is absent. */
export function layerPositionOf(
  nodes: readonly { id: number; kind: Kind; z: number; data: StringMap }[],
  targetId: number,
): { index: number; total: number } {
  const order = [...nodes]
    .sort(
      (a, b) =>
        a.z + (a.data.pinned === "1" ? 100000 : 0) -
          (b.z + (b.data.pinned === "1" ? 100000 : 0)) ||
        a.id - b.id,
    )
    .filter((n) => n.kind !== "frame" || n.id === targetId);
  return { index: order.findIndex((n) => n.id === targetId), total: order.length };
}

/** Layer-move availability at the stacking boundary: already
 *  topmost disables top/up, already bottommost disables
 *  bottom/down, a lone card disables all four. */
export function layerGate(
  mode: LayerMode,
  index: number,
  total: number,
): { disabled: boolean } {
  if (index < 0 || total <= 1) return { disabled: true };
  if (mode === "top" || mode === "up") return { disabled: index >= total - 1 };
  return { disabled: index <= 0 };
}

// Shared card-action table + availability gates (v1.7.25):
// more menu, context menu, top bar, multi-select bar and
// keyboard judge the same action here, not hand-copied checks
// that drift (context menu had lost "subject"/generating).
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
  { key: "layer-top", mode: "top", label: "移到最上层", ariaLabel: "卡片移到最上层", hint: "Ctrl+Shift+]" },
  { key: "layer-up", mode: "up", label: "上移一层", ariaLabel: "卡片上移一层", hint: "Ctrl+]" },
  { key: "layer-down", mode: "down", label: "下移一层", ariaLabel: "卡片下移一层", hint: "Ctrl+[" },
  { key: "layer-bottom", mode: "bottom", label: "移到最下层", ariaLabel: "卡片移到最下层", hint: "Ctrl+Shift+[" },
];

/** Effective stacking z (pinned floats); render/layer list/z-index share. */
export function stackZOf(n: { z: number; data: StringMap }): number {
  return n.z + (n.data.pinned === "1" ? 100000 : 0);
}

/** Stacking order, bottom first (id breaks z ties). */
export function stackOrderOf<T extends { id: number; z: number; data: StringMap }>(
  nodes: readonly T[],
): T[] {
  return [...nodes].sort((a, b) => stackZOf(a) - stackZOf(b) || a.id - b.id);
}

/** Kinds AI generation can start from (all entries share). */
export const GENERATABLE_KINDS: Kind[] = ["subject", "character", "shot", "image", "prompt"];

export function isGeneratableKind(kind: Kind): boolean {
  return GENERATABLE_KINDS.includes(kind);
}

/** Generate/variant: hidden if not generatable, disabled while generating. */
export function generateGate(
  kind: Kind,
  generating: boolean,
): { visible: boolean; disabled: boolean } {
  if (!isGeneratableKind(kind)) return { visible: false, disabled: true };
  return { visible: true, disabled: generating };
}

/** Paste: empty clipboard disables instead of click-then-toast. */
export function pasteGate(clipboardCount: number): { disabled: boolean } {
  return { disabled: clipboardCount <= 0 };
}

/** Flip: mirrors planFlip blocked rules (empty/locked/no movable). */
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

/** Stacking position (bottom first; frames out unless target, pinned float). */
export function layerPositionOf(
  nodes: readonly { id: number; kind: Kind; z: number; data: StringMap }[],
  targetId: number,
): { index: number; total: number } {
  const order = stackOrderOf(nodes)
    .filter((n) => n.kind !== "frame" || n.id === targetId);
  return { index: order.findIndex((n) => n.id === targetId), total: order.length };
}

/** Layer move: boundary/lone card disables that direction. */
export function layerGate(
  mode: LayerMode,
  index: number,
  total: number,
): { disabled: boolean } {
  if (index < 0 || total <= 1) return { disabled: true };
  if (mode === "top" || mode === "up") return { disabled: index >= total - 1 };
  return { disabled: index <= 0 };
}

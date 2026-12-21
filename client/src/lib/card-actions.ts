// Shared card-action definitions (review17 #571): the card
// "more" menu and the right-click menu render the same actions
// from this one table instead of two hand-written JSX copies
// drifting apart (labels/hints live here once).
export interface CardActionDef {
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

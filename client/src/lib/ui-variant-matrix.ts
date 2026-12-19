// Component variant matrix （组件变体矩阵， v1.3.2): per element
// type, which named variants are actually used on the board, how
// many elements match each, and how many are hand-styled custom —
// the consistency check beside the state matrix in 走查.
import type { UiDesign, UiElementType } from "./ui-design";
import { UI_VARIANTS, activeVariantKey } from "./ui-variants";
import { UI_ELEMENT_LABELS } from "./ui-usage";

export interface VariantMatrixCell {
  key: string;
  label: string;
  count: number;
}

export interface VariantMatrixRow {
  type: UiElementType;
  label: string;
  total: number;
  cells: VariantMatrixCell[];
  /** Elements matching no named variant (hand-styled). */
  custom: number;
  /** Variant labels defined for this type but unused on the board. */
  unused: string[];
}

export function variantMatrix(design: UiDesign): VariantMatrixRow[] {
  const types = [...new Set(UI_VARIANTS.flatMap((v) => v.types))];
  const rows: VariantMatrixRow[] = [];
  for (const type of types) {
    const elements = design.elements.filter((e) => e.type === type);
    if (elements.length === 0) continue;
    const variants = UI_VARIANTS.filter((v) => v.types.includes(type));
    const cells = variants.map((variant) => ({
      key: variant.key,
      label: variant.label,
      count: elements.filter((e) => activeVariantKey(e) === variant.key).length,
    }));
    const matched = cells.reduce((sum, c) => sum + c.count, 0);
    rows.push({
      type,
      label: UI_ELEMENT_LABELS[type],
      total: elements.length,
      cells,
      custom: elements.length - matched,
      unused: cells.filter((c) => c.count === 0).map((c) => c.label),
    });
  }
  return rows.sort((a, b) => b.total - a.total);
}

export function variantMatrixSummary(design: UiDesign): string {
  const rows = variantMatrix(design);
  if (rows.length === 0) return "还没有按钮/卡片/徽章/输入框/文字组件，加了再看变体覆盖。";
  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const custom = rows.reduce((sum, r) => sum + r.custom, 0);
  if (custom === 0) return `${total} 个组件全部套了命名变体，样式口径统一。`;
  return `${total} 个组件里 ${custom} 个是手调样式（没套变体），同类组件容易越改越不像一套。`;
}

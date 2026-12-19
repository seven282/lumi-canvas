// Component variant matrix panel （组件变体矩阵， v1.3.2): in the
// walkthrough tab beside the state matrix — which named variants
// each component type uses, and how many are hand-styled custom.
import { Shapes } from "lucide-react";
import type { UiDesign } from "../../lib/ui-design";
import { variantMatrix, variantMatrixSummary } from "../../lib/ui-variant-matrix";

export function UiVariantMatrix(props: { design: UiDesign }) {
  const rows = variantMatrix(props.design);
  return (
    <div
      className="rounded-2xl bg-[var(--surface-2)] px-3 py-2.5"
      role="group"
      aria-label="组件变体矩阵"
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <Shapes size={13} className="shrink-0 text-[var(--accent)]" />
        组件变体矩阵
      </p>
      {rows.length === 0 ? (
        <p className="pt-1 text-xs text-[var(--dim)]">
          还没有按钮/卡片/徽章/输入框/文字组件。
        </p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.type} className="text-xs leading-relaxed">
              <span className="font-medium">
                {row.label} {row.total}
              </span>
              <span className="text-[var(--dim)]">
                {" · "}
                {row.cells
                  .filter((c) => c.count > 0)
                  .map((c) => `${c.label} ${c.count}`)
                  .join("、") || "未套变体"}
                {row.custom > 0 ? ` · 手调 ${row.custom}` : ""}
                {row.unused.length > 0 ? ` · 未用：${row.unused.join("、")}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="pt-1 text-[11px] leading-relaxed text-[var(--dim)]">
        {variantMatrixSummary(props.design)}
      </p>
    </div>
  );
}

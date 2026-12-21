// Component variant matrix panel （组件变体矩阵， v1.3.2): in the
// walkthrough tab beside the state matrix — which named variants
// each component type uses, and how many are hand-styled custom.
import { Shapes } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { EmptyState } from "../ui/Feedback";
import type { UiDesign } from "../../lib/ui-design";
import { variantMatrix, variantMatrixSummary } from "../../lib/ui-variant-matrix";

export function UiVariantMatrix(props: { design: UiDesign }) {
  const rows = variantMatrix(props.design);
  return (
    <div
      className="rounded-card bg-surface-2 px-3 py-2.5"
      role="group"
      aria-label="组件变体矩阵"
    >
      <p className="ui-row-title">
        <Shapes size={ICON_SIZE.xs} className="shrink-0 text-accent" />
        组件变体矩阵
      </p>
      {rows.length === 0 ? (
        <EmptyState inline title="还没有可做变体的组件" />
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.type} className="text-xs leading-relaxed">
              <span className="font-medium">
                {row.label} {row.total}
              </span>
              <span className="text-dim">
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
      <p className="pt-1 text-xs leading-relaxed text-dim">
        {variantMatrixSummary(props.design)}
      </p>
    </div>
  );
}

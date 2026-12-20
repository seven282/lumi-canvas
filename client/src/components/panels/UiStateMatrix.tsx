// Component state matrix （组件状态矩阵， v1.2.9 split from
// UiDesign): per element type, which of 默认/按下/禁用 exist on the
// board and which are missing, in the walkthrough tab.
import { LayoutGrid } from "lucide-react";
import { EmptyState } from "../ui";
import { UI_ELEMENT_STATES, UI_STATE_LABELS, type UiDesign } from "../../lib/ui-design";
import { stateMatrix, stateMatrixSummary } from "../../lib/ui-state-matrix";

export function UiStateMatrix(props: { design: UiDesign }) {
  const rows = stateMatrix(props.design);
  return (
    <div
      className="rounded-card bg-[var(--surface-2)] px-3 py-2.5"
      role="group"
      aria-label="组件状态矩阵"
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <LayoutGrid size={13} className="shrink-0 text-[var(--accent)]" />
        组件状态矩阵
      </p>
      {rows.length === 0 ? (
        <EmptyState inline title="画板是空的，先加组件。" />
      ) : (
        <table className="mt-1.5 w-full text-xs tabular-nums">
          <thead>
            <tr className="text-left text-[var(--dim)]">
              <th className="py-0.5 font-medium">组件</th>
              {UI_ELEMENT_STATES.map((s) => (
                <th key={s} className="py-0.5 text-center font-medium">
                  {UI_STATE_LABELS[s]}
                </th>
              ))}
              <th className="py-0.5 text-right font-medium">缺</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.type}>
                <td className="py-0.5">
                  {row.label} {row.total}
                </td>
                {UI_ELEMENT_STATES.map((s) => (
                  <td
                    key={s}
                    className={`py-0.5 text-center ${row.counts[s] === 0 ? "text-[var(--dim)]" : "font-semibold"}`}
                  >
                    {row.counts[s] || "—"}
                  </td>
                ))}
                <td className="py-0.5 text-right text-[var(--warning)]">
                  {row.missing.map((s) => UI_STATE_LABELS[s]).join("、")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="pt-1 text-caption leading-relaxed text-[var(--dim)]">
        {stateMatrixSummary(props.design)}
      </p>
    </div>
  );
}

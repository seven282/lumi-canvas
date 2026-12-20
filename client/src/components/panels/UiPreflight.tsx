// Export preflight card （导出预检， v1.2.9 split from UiExportTab):
// errors must fix, warnings are advice — shown before the export
// list so problems surface before a file is produced.
import { ShieldCheck, TriangleAlert } from "lucide-react";
import type { UiDesign } from "../../lib/ui-design";
import { exportPreflight, preflightVerdict } from "../../lib/ui-state-matrix";

export function UiPreflight(props: { design: UiDesign }) {
  const issues = exportPreflight(props.design);
  return (
    <div
      className="r-md bg-[var(--surface-2)] px-3.5 py-3"
      role="group"
      aria-label="导出预检"
    >
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        {issues.some((i) => i.severity === "error") ? (
          <TriangleAlert size={15} className="shrink-0 text-[var(--danger)]" />
        ) : (
          <ShieldCheck size={15} className="shrink-0 text-[var(--accent)]" />
        )}
        {preflightVerdict(issues)}
      </p>
      {issues.map((issue) => (
        <p key={issue.key} className="pt-1 text-xs leading-relaxed text-[var(--dim)]">
          <span className={issue.severity === "error" ? "font-semibold text-[var(--danger)]" : "font-semibold text-[var(--warning)]"}>
            {issue.severity === "error" ? "必须修" : "建议"} · {issue.label}
          </span>
          ：{issue.detail}
        </p>
      ))}
    </div>
  );
}

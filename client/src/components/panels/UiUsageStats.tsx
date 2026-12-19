// Component usage stats （组件使用统计， v1.3.0) in the UI editor
// walkthrough tab: share bars per element type plus the types this
// screen never uses, so bloat and gaps read at a glance.
import { uiUsageStats } from "../../lib/ui-usage";
import type { UiDesign } from "../../lib/ui-design";

export function UiUsageStats(props: { design: UiDesign }) {
  const stats = uiUsageStats(props.design);
  return (
    <section aria-label="组件使用统计" className="rounded-[14px] bg-[var(--surface-2)] p-3">
      <p className="text-sm font-semibold">组件使用统计</p>
      <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
        {stats.summary}
      </p>
      {stats.rows.length > 0 && (
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {stats.rows.map((row) => (
            <li key={row.type} className="flex items-center gap-2 text-[13px]">
              <span className="w-[72px] shrink-0 truncate">{row.label}</span>
              <span
                aria-hidden="true"
                className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--border)]"
              >
                <span
                  className="block h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${Math.max(4, row.share)}%` }}
                />
              </span>
              <span className="w-[64px] shrink-0 text-right tabular-nums text-[var(--dim)]">
                {row.count} · {row.share}%
              </span>
            </li>
          ))}
        </ul>
      )}
      {stats.unusedLabels.length > 0 && stats.total > 0 && (
        <p className="mt-2.5 text-xs leading-relaxed text-[var(--dim)]">
          还没用到的组件：{stats.unusedLabels.join("、")}
        </p>
      )}
      {(stats.lockedCount > 0 || stats.hiddenCount > 0) && (
        <p className="mt-1 text-xs text-[var(--dim)]">
          锁定 {stats.lockedCount} 个 · 隐藏 {stats.hiddenCount} 个（隐藏的不进导出）
        </p>
      )}
    </section>
  );
}

// Design walkthrough checklist panel （设计走查清单， v1.2.5 split
// from UiDesign): auto items read the design, manual items are
// ticked by hand and persisted in the design JSON.
import {
  checklistProgress,
  designChecklist,
  toggleChecklistItem,
} from "../../lib/ui-checklist";
import type { UiDesign } from "../../lib/ui-design";

export function UiChecklistPanel(props: {
  design: UiDesign;
  readOnly: boolean;
  onChange: (design: UiDesign) => void;
}) {
  const items = designChecklist(props.design, props.design.checklist ?? {});
  const progress = checklistProgress(items);
  return (
    <div className="flex flex-col gap-2 pt-1" aria-label="设计走查清单">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm font-semibold">
          走查进度 {progress.done}/{progress.total}
        </p>
        <span className="text-xs tabular-nums text-[var(--dim)]">{progress.percent}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]" aria-hidden="true">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-all"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      {items.map((item) => (
        <label
          key={item.key}
          className={`flex items-start gap-2.5 rounded-[14px] p-3 ${item.pass ? "bg-[var(--success-soft)]" : "bg-[var(--surface-2)]"}`}
        >
          <input
            type="checkbox"
            aria-label={`走查项：${item.label}${item.auto ? "（自动检查）" : ""}`}
            checked={item.pass}
            disabled={item.auto || props.readOnly}
            onChange={() =>
              props.onChange({
                ...props.design,
                checklist: toggleChecklistItem(props.design.checklist ?? {}, item.key),
              })
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">
              {item.label}
              <span className="ml-1.5 text-[11px] font-normal text-[var(--dim)]">
                {item.auto ? "自动" : "手动"}
              </span>
            </span>
            <span className="block text-xs leading-relaxed text-[var(--dim)]">{item.detail}</span>
          </span>
        </label>
      ))}
      <p className="text-xs leading-relaxed text-[var(--dim)]">
        自动项随设计实时变；手动项勾选会存进这张画板，下次打开接着走查。
      </p>
    </div>
  );
}

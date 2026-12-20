// Unified small controls: segmented row, advanced-params fold,
// help fold. One shape each, reused by every panel and dialog.
// (The horizontal chip row lives in ./ScrollRow since v1.6.21.)
import { useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

/** Segmented control row （速度 / 循环 / 背景 …): label + pill options. */
export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mt-2.5 flex items-center gap-2">
      <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{props.label}</span>
      <div className="flex min-w-0 flex-1 gap-1" role="group" aria-label={props.label}>
        {props.options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-label={`${props.label}：${o.label}`}
            aria-pressed={props.value === o.value}
            disabled={props.disabled}
            onClick={() => props.onChange(o.value)}
            className={`min-w-0 flex-1 truncate min-h-9 rounded-full px-2 py-2 text-[13px] font-medium ${
              props.value === o.value
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-2)] text-[var(--dim)]"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Advanced parameters fold: collapsed by default so dialogs open
 *  on preview + necessary options + the primary button only. */
export function AdvancedFold(props: {
  label?: string;
  hint?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = props.label ?? "高级设置";
  return (
    <div className="mt-2.5 border-t border-[var(--border)] pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}${label}`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1.5 py-1.5 text-left text-[13px] font-medium text-[var(--dim)]"
      >
        <SlidersHorizontal size={14} className="shrink-0" />
        {label}
        {props.hint && (
          <span className="min-w-0 flex-1 truncate text-right text-[11px] font-normal">
            {props.hint}
          </span>
        )}
        <ChevronDown size={15} className="chevron-rotate shrink-0" />
      </button>
      {open && <div className="pb-1 pt-1">{props.children}</div>}
    </div>
  );
}

/** Help fold: one <details> shape for every help section.
 *  Controlled when `open` is passed (v1.6.20 help search forces
 *  matching groups open; the dialog owns which group is open so
 *  only the first group starts expanded). `hint` is the item
 *  count shown at the right of the title row. */
export function HelpSection(props: {
  title: string;
  hint?: string;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="help-section"
      open={props.open}
      onToggle={(e) => props.onToggle?.(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 items-center gap-2 py-2.5 font-medium">
        <span className="min-w-0 flex-1">{props.title}</span>
        {props.hint && (
          <span className="shrink-0 text-xs font-normal text-[var(--dim)]">
            {props.hint}
          </span>
        )}
        <ChevronDown size={15} className="help-chevron shrink-0 text-[var(--dim)]" />
      </summary>
      {props.children}
    </details>
  );
}

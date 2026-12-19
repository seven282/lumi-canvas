// Export menu row: icon tile + title/subtitle + format tag.
import type { ReactNode } from "react";
import { Spinner } from "../ui";

export function ExportMenuItem(props: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle?: string;
  ext?: string;
  badge?: string;
  busy?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={props.ariaLabel ?? `导出${props.title}`}
      disabled={props.disabled}
      onClick={props.onClick}
      className="flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        style={{ background: props.iconBg, color: props.iconColor }}
      >
        {props.busy ? <Spinner size={18} /> : props.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium leading-snug">
          <span className="truncate">{props.title}</span>
          {props.badge && (
            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-1.5 py-px text-[10px] font-semibold text-[var(--accent)]">
              {props.badge}
            </span>
          )}
        </span>
        {props.subtitle && (
          <span className="mt-0.5 block truncate text-xs leading-snug text-[var(--dim)]">
            {props.subtitle}
          </span>
        )}
      </span>
      {props.ext && (
        <span
          aria-hidden="true"
          className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-[var(--dim)]"
        >
          {props.ext}
        </span>
      )}
    </button>
  );
}

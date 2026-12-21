// Export menu row: icon tile + title/subtitle + format tag.
import type { ReactNode } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Badge, Spinner } from "../ui/Feedback";
import { RowButton } from "../ui/Button";

export function ExportMenuItem(props: {
  icon: ReactNode;
  /** Design-token colours only (var(--cat-*-soft) / var(--cat-*)):
   *  hard-coded rgba tints ignore the light/dark theme. */
  iconBg: `var(--${string})`;
  iconColor: `var(--${string})`;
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
    <RowButton
      aria-label={props.ariaLabel ?? `导出${props.title}`}
      disabled={props.disabled || props.busy}
      aria-busy={props.busy || undefined}
      onClick={props.onClick}
      size="sm" className="w-full rounded-card px-2.5 py-1.5 focus-visible:bg-surface-2"
    >
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
        style={{ background: props.iconBg, color: props.iconColor }}
      >
        {props.busy ? <Spinner size={ICON_SIZE.md} /> : props.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-sm font-medium leading-snug">
          <span className="truncate" title={props.title} data-tooltip-text={props.title}>{props.title}</span>
          {props.badge && (
            <Badge tone="accent" size="xs" className="shrink-0 font-semibold">
              {props.badge}
            </Badge>
          )}
        </span>
        {props.subtitle && (
          <span className="mt-0.5 block truncate text-xs leading-snug text-dim" title={props.subtitle} data-tooltip-text={props.subtitle}>
            {props.subtitle}
          </span>
        )}
      </span>
      {props.ext && (
        <span
          aria-hidden="true"
          className="shrink-0 text-xs font-medium uppercase tracking-wide text-dim"
        >
          {props.ext}
        </span>
      )}
    </RowButton>
  );
}

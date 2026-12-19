// Unified form primitives (v1.2.0 component library): one Field
// label shape and one Chip shape for every panel, instead of each
// panel hand-rolling label + pill-button markup.
import type { ReactNode } from "react";

/** Labelled form field: caption above the control, optional hint. */
export function Field(props: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
      {props.label}
      {props.children}
      {props.hint && (
        <span className="text-[11px] font-normal leading-relaxed">{props.hint}</span>
      )}
    </label>
  );
}

/** One selectable pill (filter / variant / breakpoint / keyframe). */
export function Chip(props: {
  label: string;
  ariaLabel?: string;
  pressed: boolean;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={props.ariaLabel ?? props.label}
      aria-pressed={props.pressed}
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`ui-chip shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
        props.pressed
          ? "bg-[var(--accent)] text-[var(--on-accent)]"
          : "bg-[var(--surface-2)] text-[var(--dim)]"
      }`}
    >
      {props.label}
    </button>
  );
}

/** Caption + wrapping chip row, the shape every option group uses. */
export function ChipRow(props: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="pb-1.5 text-[11px] font-medium text-[var(--dim)]">{props.label}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={props.label}>
        {props.children}
      </div>
    </div>
  );
}

// Unified form primitives (v1.2.0 component library): one Field
// label shape and one Chip shape for every panel, instead of each
// panel hand-rolling label + pill-button markup.
import type { ReactNode } from "react";
import { ToggleChip } from "./Button";

/** Labelled form field: caption above the control, optional hint. */
export function Field(props: {
  label: ReactNode;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-label font-medium text-[var(--dim)]${props.className ? ` ${props.className}` : ""}`}>
      {props.label}
      {props.children}
      {props.hint && (
        <span className="text-label font-normal leading-relaxed">{props.hint}</span>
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
    <ToggleChip
      active={props.pressed}
      size="xs"
      aria-label={props.ariaLabel ?? props.label}
      aria-pressed={props.pressed}
      title={props.title}
      disabled={props.disabled}
      onClick={props.onClick}
      className="shrink-0"
    >
      {props.label}
    </ToggleChip>
  );
}

/** Caption + wrapping chip row, the shape every option group uses. */
export function ChipRow(props: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="pb-1.5 text-xs font-medium text-[var(--dim)]">{props.label}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={props.label}>
        {props.children}
      </div>
    </div>
  );
}

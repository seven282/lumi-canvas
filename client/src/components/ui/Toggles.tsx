// Unified toggle controls: Switch / Checkbox / Radio /
import type { ReactNode, Ref } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Check } from "lucide-react";

/** iOS-style switch: green when on, system-fill grey when off
 *  (the old hand-rolled track used --border and vanished). */
export function Switch(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
      className="ui-switch-hit flex h-11 shrink-0 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className="ui-switch-track relative block rounded-full"
        data-on={props.checked}
      >
        <span
          className="ui-switch-knob absolute rounded-full bg-switch-thumb"
        />
      </span>
    </button>
  );
}

/** Checkbox row: native input (keyboard + form semantics) hidden
 *  behind a 22px rounded-micro box; the whole label row is the target. */
export function Checkbox(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  align?: "center" | "start";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <label
      className={`flex min-h-11 cursor-pointer select-none gap-2.5 ${
        props.align === "start" ? "items-start" : "items-center"
      } ${
        props.disabled ? "cursor-not-allowed" : ""
      } ${props.className ?? ""}`}
    >
      <input
        type="checkbox"
        aria-label={props.label}
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`ui-check-box flex shrink-0 items-center justify-center rounded-xs ${props.align === "start" ? "mt-0.5" : ""} ${props.disabled ? "opacity-50" : ""} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
          props.checked
            ? "border-transparent bg-accent text-on-accent"
            : "border-edge bg-surface text-transparent"
        }`}
      >
        <Check size={ICON_SIZE.sm} strokeWidth={3.5} />
      </span>
      {props.children}
    </label>
  );
}

/** Radio row: same geometry as Checkbox, circular with a dot. */
export function Radio(props: {
  checked: boolean;
  onChange: () => void;
  label: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <label
      className={`flex min-h-11 cursor-pointer select-none items-center gap-2.5 ${
        props.disabled ? "cursor-not-allowed" : ""
      } ${props.className ?? ""}`}
    >
      <input
        type="radio"
        name={props.name}
        aria-label={props.label}
        checked={props.checked}
        disabled={props.disabled}
        onChange={() => props.onChange()}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`ui-check-box flex shrink-0 items-center justify-center rounded-full peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
          props.checked
            ? "border-accent bg-surface"
            : "border-edge bg-surface"
        }`}
      >
        <span
          className={`ui-radio-dot rounded-full ${
            props.checked ? "bg-accent" : "bg-transparent"
          }`}
        />
      </span>
      {props.children}
    </label>
  );
}

/** Slider: native range, shared .ui-slider spec (16px thumb,
 *  14px `dense` for editor/panel rows; hit height separate).
 *  A width className (w-20/w-24/w-full) replaces the default
 *  flex-1 instead of being overridden by it (v1.6.82). */
export function Slider(props: {
  value?: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  dense?: boolean;
  className?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <input
      ref={props.ref}
      type="range"
      aria-label={props.label}
      min={props.min ?? 0}
      max={props.max ?? 100}
      step={props.step ?? 1}
      value={props.value}
      defaultValue={props.defaultValue}
      disabled={props.disabled}
      onChange={(e) => props.onChange(Number(e.target.value))}
      className={`ui-slider min-w-0 ${props.dense ? "ui-slider-dense " : ""}${
        props.className ? `shrink-0 ${props.className}` : "flex-1"}`}
    />
  );
}

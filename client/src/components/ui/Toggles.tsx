// Unified toggle controls (v1.5.1): Switch / Checkbox / Radio /
// Slider — one spec each, iOS HIG geometry, reused everywhere
// instead of hand-rolled switches and native checkboxes.
// Switch track 51x31 + 27 knob (HIG), 44px hit area around it;
// checkbox/radio box 22px inside a >=44px tall label row;
// slider styling lives in styles/components.css (.ui-slider owns
// the range spec since v1.6.23; no raw type="range" outside).
import type { ReactNode, Ref } from "react";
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
      className="flex h-11 w-[59px] shrink-0 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className="relative block h-[31px] w-[51px] rounded-full transition-colors duration-200"
        style={{
          background: props.checked
            ? "var(--switch-on)"
            : "var(--switch-off)",
        }}
      >
        <span
          className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-[var(--switch-thumb)] shadow-[var(--shadow-thumb)] transition-[left] duration-200"
          style={{ left: props.checked ? 22 : 2 }}
        />
      </span>
    </button>
  );
}

/** Checkbox row: native input (keyboard + form semantics) hidden
 *  behind a 22px rounded box; the whole label row is the target. */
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
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-xs ${props.align === "start" ? "mt-0.5" : ""} ${props.disabled ? "opacity-50" : ""} border-[1.5px] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] ${
          props.checked
            ? "border-transparent bg-[var(--accent)] text-[var(--on-accent)]"
            : "border-[var(--edge)] bg-[var(--surface)] text-transparent"
        }`}
      >
        <Check size={14} strokeWidth={3.5} />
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
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)] ${
          props.checked
            ? "border-[var(--accent)] bg-[var(--surface)]"
            : "border-[var(--edge)] bg-[var(--surface)]"
        }`}
      >
        <span
          className={`h-[11px] w-[11px] rounded-full transition-colors ${
            props.checked ? "bg-[var(--accent)]" : "bg-transparent"
          }`}
        />
      </span>
      {props.children}
    </label>
  );
}

/** Slider: native range with the shared .ui-slider spec (track,
 *  thumb, hit height) from styles/components.css. Controlled via
 *  `value`, or uncontrolled via `defaultValue` + `ref` for the
 *  animation-preview scrubber (driven imperatively per frame). */
export function Slider(props: {
  value?: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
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
      className={`ui-slider min-w-0 flex-1 ${props.className ?? ""}`}
    />
  );
}

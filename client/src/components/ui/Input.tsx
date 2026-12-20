// Unified form inputs (v1.6.22 completed the set): Input /
// Textarea / Select / ColorInput — the only place native form
// chrome is defined. `field` is the panel form spec, `pill` the
// search-box spec (room for a leading icon via pl-9 in the class).
// All share .ui-input / .ui-select in styles/components.css so
// focus ring, placeholder, chevron and surface tones never drift
// apart. Callers pass layout classes only; a caller className that
// restates padding/radius keeps its own density (the compact
// inspector fields) while the component owns the shared chrome.
import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export function Input({
  variant = "field",
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { variant?: "field" | "pill" }) {
  return (
    <input
      className={`ui-input ui-input-${variant}${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

export function Textarea({
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`ui-input ui-input-field${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

/** Dropdown: native select (platform picker on Android/iOS) with
 *  the one chevron spec (.ui-select) instead of per-surface
 *  appearance resets. Options stay as children. */
export function Select({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`ui-select${className ? ` ${className}` : ""}`} {...rest}>
      {children}
    </select>
  );
}

/** Colour picker: the native type="color" input, one entry point
 *  for every swatch / token / custom-colour surface. Callers own
 *  the swatch geometry via className (overlay-in-label or the
 *  visible token well); value must be #rrggbb. */
export function ColorInput({
  className = "",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <input type="color" className={className || undefined} {...rest} />;
}

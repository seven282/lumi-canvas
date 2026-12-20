// Unified form inputs (v1.6.22 completed the set, v1.6.23
// absorbed every remaining native input/textarea): Input /
// Textarea / Select / ColorInput / FileInput — the only place
// native form chrome is defined. Variants: `field` is the dialog
// form spec, `pill` the search-box spec (room for a leading icon
// via pl-9 in the class), `compact` the panel/inspector spec
// (the old per-file `inputCls` strings, now one CSS spec),
// `dense` the UI-design inspector density, `bare` for bespoke
// surfaces (chat capsule, global search, in-card text editing)
// whose geometry the caller owns entirely. All chrome variants
// share .ui-input / .ui-select in styles/components.css so focus
// ring, placeholder, chevron and surface tones never drift
// apart. Callers pass layout classes only.
import type {
  InputHTMLAttributes,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export type InputVariant = "field" | "pill" | "compact" | "dense" | "bare";

function variantClass(variant: InputVariant): string {
  return variant === "bare" ? "" : `ui-input ui-input-${variant}`;
}

export function Input({
  variant = "field",
  className = "",
  ref,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  variant?: InputVariant;
  ref?: Ref<HTMLInputElement>;
}) {
  const chrome = variantClass(variant);
  return (
    <input
      ref={ref}
      className={`${chrome}${chrome && className ? " " : ""}${className}` || undefined}
      {...rest}
    />
  );
}

export function Textarea({
  variant = "field",
  className = "",
  ref,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  variant?: InputVariant;
  ref?: Ref<HTMLTextAreaElement>;
}) {
  const chrome = variantClass(variant);
  return (
    <textarea
      ref={ref}
      className={`${chrome}${chrome && className ? " " : ""}${className}` || undefined}
      {...rest}
    />
  );
}

/** Dropdown: native select (platform picker on Android/iOS) with
 *  the one chevron spec (.ui-select) instead of per-surface
 *  appearance resets. `compact` / `dense` add the matching input
 *  chrome; default keeps caller-owned geometry. Options stay as
 *  children. */
export function Select({
  variant,
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  variant?: "compact" | "dense";
}) {
  const chrome = variant ? `ui-input ui-input-${variant} ` : "";
  return (
    <select className={`${chrome}ui-select${className ? ` ${className}` : ""}`} {...rest}>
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

/** Hidden file picker: the native type="file" input every import
 *  surface triggers through a ref. Always visually hidden — the
 *  visible entry point is the caller's button/menu item. */
export function FileInput({
  ref,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  ref?: Ref<HTMLInputElement>;
}) {
  return <input ref={ref} type="file" className="hidden" {...rest} />;
}

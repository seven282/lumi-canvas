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
// share .ui-input / .ui-select in styles/components-*.css so focus
// ring, placeholder, chevron and surface tones never drift
// apart. Callers pass layout classes only.
import {
  useId,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export type InputVariant = "field" | "pill" | "compact" | "dense" | "bare";

function variantClass(variant: InputVariant): string {
  return variant === "bare" ? "" : `ui-input ui-input-${variant}`;
}

/** Field error wiring (code-review 34): `error` on Input /
 *  Textarea / Select sets aria-invalid, points
 *  aria-describedby at the rendered message and shows the
 *  message under the control, so a failed validation is
 *  visible and announced at the field — not only as a toast.
 *  Existing aria-describedby / aria-invalid props are kept
 *  and merged. `errorClassName` lets row layouts make the
 *  message wrap full-width. */
function useFieldError(props: {
  error?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
}) {
  const autoId = useId();
  const id = props.id ?? (props.error ? autoId : undefined);
  const errorId = props.error && id ? `${id}-error` : undefined;
  return {
    id,
    errorId,
    ariaInvalid: props.error ? true : props["aria-invalid"],
    ariaDescribedBy:
      [props["aria-describedby"], errorId].filter(Boolean).join(" ") ||
      undefined,
  };
}

function FieldError(props: { id?: string; error?: string; className?: string }) {
  if (!props.error) return null;
  return (
    <span
      id={props.id}
      role="alert"
      className={`ui-field-error${props.className ? ` ${props.className}` : ""}`}
    >
      {props.error}
    </span>
  );
}

type FieldErrorProps = { error?: string; errorClassName?: string };

export function Input({
  variant = "field",
  className = "",
  ref,
  error,
  errorClassName,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> &
  FieldErrorProps & {
    variant?: InputVariant;
    ref?: Ref<HTMLInputElement>;
  }) {
  const chrome = variantClass(variant);
  const field = useFieldError({ ...rest, error });
  return (
    <>
      <input
        ref={ref}
        className={`${chrome}${chrome && className ? " " : ""}${className}` || undefined}
        {...rest}
        id={field.id}
        aria-invalid={field.ariaInvalid}
        aria-describedby={field.ariaDescribedBy}
      />
      <FieldError id={field.errorId} error={error} className={errorClassName} />
    </>
  );
}

export function Textarea({
  variant = "field",
  className = "",
  ref,
  error,
  errorClassName,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> &
  FieldErrorProps & {
    variant?: InputVariant;
    ref?: Ref<HTMLTextAreaElement>;
  }) {
  const chrome = variantClass(variant);
  const field = useFieldError({ ...rest, error });
  return (
    <>
      <textarea
        ref={ref}
        className={`${chrome}${chrome && className ? " " : ""}${className}` || undefined}
        {...rest}
        id={field.id}
        aria-invalid={field.ariaInvalid}
        aria-describedby={field.ariaDescribedBy}
      />
      <FieldError id={field.errorId} error={error} className={errorClassName} />
    </>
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
  error,
  errorClassName,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> &
  FieldErrorProps & {
    variant?: "compact" | "dense";
  }) {
  const chrome = variant ? `ui-input ui-input-${variant} ` : "";
  const field = useFieldError({ ...rest, error });
  return (
    <>
      <select
        className={`${chrome}ui-select${className ? ` ${className}` : ""}`}
        {...rest}
        id={field.id}
        aria-invalid={field.ariaInvalid}
        aria-describedby={field.ariaDescribedBy}
      >
        {children}
      </select>
      <FieldError id={field.errorId} error={error} className={errorClassName} />
    </>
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

/** Custom-colour swatch (fix 286): the invisible native colour
 *  input overlaid on a round swatch label. The input itself is
 *  opacity-0, so keyboard focus was invisible; the label now
 *  carries .swatch-color-input, whose :focus-within ring shows
 *  exactly where Tab landed. Callers own swatch geometry /
 *  background via labelClassName + style, glyph via children. */
export function SwatchColorInput({
  labelClassName = "",
  title,
  style,
  children,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  labelClassName?: string;
  title?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <label
      className={`swatch-color-input relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full ${labelClassName}`}
      title={title}
      style={style}
    >
      {children}
      <input
        type="color"
        className="absolute inset-0 cursor-pointer opacity-0"
        {...rest}
      />
    </label>
  );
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

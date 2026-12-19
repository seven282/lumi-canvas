// Unified text inputs. `field` is the panel form spec, `pill` the
// search-box spec (room for a leading icon via pl-9 in the class).
// Both share .ui-input in styles/components.css so focus ring,
// placeholder and surface tones never drift apart.
import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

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

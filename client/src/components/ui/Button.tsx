// Unified buttons — the only place button chrome is defined.
// Variants map to the .ui-btn / .dark-bar-btn specs in
// styles/components.css; callers pass layout classes only
// (margin / shrink), never a re-invented button style.
import type { ButtonHTMLAttributes } from "react";

type NativeButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export type ButtonVariant = "primary" | "ghost" | "danger";

/** Pill button for dialogs and panels （主按钮 / 次按钮 / 危险按钮）. */
export function Button({
  variant = "ghost",
  className = "",
  type = "button",
  ...rest
}: NativeButtonProps & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`ui-btn ui-btn-${variant}${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

/** Round icon-only button. `ghost` is the panel close-button spec
 *  (.ui-icon-btn); `plain` is the bare 36px hover circle used in
 *  headers and toolbars. Always give it an aria-label. */
export function IconButton({
  variant = "ghost",
  className = "",
  type = "button",
  ...rest
}: NativeButtonProps & { variant?: "ghost" | "plain" }) {
  const base =
    variant === "plain"
      ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
      : "ui-icon-btn";
  return (
    <button
      type={type}
      className={`${base}${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

/** Button inside the dark floating bars (selected-card top bar,
 *  multi-selection bar). `iconOnly` for the square icon slots. */
export function DarkBarButton({
  iconOnly = false,
  className = "",
  type = "button",
  ...rest
}: NativeButtonProps & { iconOnly?: boolean }) {
  return (
    <button
      type={type}
      className={`dark-bar-btn${iconOnly ? " dark-bar-icon" : ""}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

/** Vertical hairline between dark-bar button groups. */
export function DarkBarDivider() {
  return <span aria-hidden="true" className="dark-bar-divider" />;
}

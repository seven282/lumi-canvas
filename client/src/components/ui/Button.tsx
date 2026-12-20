// Unified buttons — the only place button chrome is defined.
// Variants map to the .ui-btn / .dark-bar-btn specs in
// styles/components.css; callers pass layout classes only
// (margin / shrink), never a re-invented button style.
import type { ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";

type NativeButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export type ButtonVariant = "primary" | "ghost" | "surface" | "danger";
export type ButtonSize = "sm" | "md";

/** Pill button for dialogs and panels （主按钮 / 次按钮 / 表面按钮 /
 *  危险按钮）. `surface` is the white pill used on surface-2
 *  panels; `size="sm"` is the dense panel-row spec (v1.6.24
 *  batch 3, replacing the hand-written rounded-full + px/py/
 *  text-size strings). `loading` is the loading state of the
 *  8-state system: spinner, disabled and aria-busy together,
 *  label kept for context. Callers pass layout classes only. */
export function Button({
  variant = "ghost",
  size = "md",
  className = "",
  type = "button",
  loading = false,
  disabled,
  children,
  ...rest
}: NativeButtonProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`ui-btn ui-btn-${variant}${size === "sm" ? " ui-btn-sm" : ""}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    >
      {loading && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Round icon-only button. `ghost` is the panel close-button spec
 *  (.ui-icon-btn); `plain` is the bare hover circle used in
 *  headers; `rail` is the left tool-rail slot. Desktop visual is
 *  36px; coarse pointers grow every variant to the 44px HIG
 *  touch target in styles/chrome.css. Always aria-label it. */
export function IconButton({
  variant = "ghost",
  className = "",
  type = "button",
  loading = false,
  disabled,
  children,
  ...rest
}: NativeButtonProps & { variant?: "ghost" | "plain" | "rail"; loading?: boolean }) {
  const base =
    variant === "plain"
      ? "ui-icon-plain flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
      : variant === "rail"
        ? "tool-rail-btn icon-lift relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        : "ui-icon-btn";
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${base}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
      ) : (
        children
      )}
    </button>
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

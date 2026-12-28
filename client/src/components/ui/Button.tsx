// Unified buttons — the only button chrome. Variants map to.ui-* specs; callers pass layout classes only.
import type { ButtonHTMLAttributes, Ref } from "react";
import { Loader2 } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";

type NativeButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
};

type ButtonVariant =
  | "primary"
  | "ghost"
  | "surface"
  | "danger"
  | "dangerSoft"
  | "overlay"
  | "glass";
export type ButtonSize = "sm" | "md";

/** Pill button. `loading`: spinner + disabled + aria-busy, label kept. Layout classes only. */
export function Button({
  variant = "ghost",
  size = "md",
  className = "",
  type = "button",
  loading = false,
  disabled,
  children,
  ref,
  ...rest
}: NativeButtonProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`ui-btn ui-btn-${variant}${size === "sm" ? " ui-btn-sm" : ""}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    >
      {loading && <Loader2 size={ICON_SIZE.sm} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export type IconButtonVariant =
  | "ghost"
  | "plain"
  | "rail"
  | "row"
  | "surface"
  | "accent"
  | "danger"
  | "dangerHover"
  | "overlay"
  | "overlayStrong"
  | "toggle"
  | "bordered"
  | "toolbar";
export type IconButtonSize = 16 | 24 | 28 | 32 | 36 | 40 | 44;
/** Dense 16px icon-button box (chip-inline remove buttons); geometry, not an icon size (#545). */
export const ICON_BUTTON_DENSE = 16 as const;

/** Icon-only button, one spec per surface. `size` = desktop box px (36); under 36 is dense (coarse pointers get a real 44px box, incl. size 16). `active` is visual; `filled` = solid accent fill (orthogonal to variant);
 *  callers keep aria-pressed/expanded. Always aria-label. */
export function IconButton({
  variant = "ghost",
  size = 36,
  width,
  shape = "round",
  active = false,
  filled = false,
  className = "",
  type = "button",
  loading = false,
  disabled,
  style,
  children,
  ref,
  ...rest
}: NativeButtonProps & {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  width?: number;
  shape?: "round" | "square";
  active?: boolean;
  filled?: boolean;
  loading?: boolean;
}) {
  const base =
    variant === "rail"
      ? "tool-rail-btn icon-lift ui-icon-btn ui-icon-rail"
      : `ui-icon-btn ui-icon-${variant}`;
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={{ "--ib-size": `${size}px`, ...(width ? { width } : {}), ...style } as React.CSSProperties}
      className={`${base}${
        shape !== "round" ? ` ui-icon-${shape}` : ""
      }${size < 36 || variant === "toolbar" ? " ui-icon-dense" : ""}${
        active ? " ui-icon-active" : ""
      }${filled ? " ui-icon-filled" : ""}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {loading ? (<Loader2 size={ICON_SIZE.md} className="animate-spin" aria-hidden="true" />) : (children)}
    </button>
  );
}

/** Dense row icon button (layers panel rows share one spec). */
export function RowIconButton(props: NativeButtonProps & { active?: boolean }) {
  return <IconButton {...props} variant="row" size={32} width={28} shape="square" className="ui-icon-center" />;
}

/** Dark floating-bar button; `iconOnly` for square slots. */
export function DarkBarButton({
  iconOnly = false,
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & { iconOnly?: boolean }) {
  return (
    <button
      ref={ref}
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

type ToggleChipTone =
  | "accent"
  | "warning"
  | "selection"
  | "accentSoft"
  | "surface"
  | "overlay";
type ToggleChipSize = "xs" | "sm" | "md" | "lg";

/** Selectable pill. `active` visual only (callers keep aria-pressed; no fake tablist). `inactive` picks the resting
 *  surface. Layout stays with the caller. */
export function ToggleChip({
  active = false,
  tone = "accent",
  inactive = "surface2",
  size = "sm",
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & {
  active?: boolean;
  tone?: ToggleChipTone;
  inactive?: "surface2" | "surface" | "transparent" | "overlay" | "dimText";
  size?: ToggleChipSize;
}) {
  const state = active
    ? `ui-chip-on-${tone}`
    : `ui-chip-off-${inactive}`;
  return (
    <button
      ref={ref}
      type={type}
      className={`ui-chip ui-toggle-chip ui-toggle-chip-${size} ${state}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

type RowButtonVariant =
  | "plain"
  | "bare"
  | "surface"
  | "accentSoft"
  | "selected";
type RowButtonSize = "xs" | "sm" | "md" | "lg";

/** List-row button. `bare` = no chrome; `selected` = active surface. Width stays with the caller. */
export function RowButton({
  variant = "plain",
  size = "md",
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & {
  variant?: RowButtonVariant;
  size?: RowButtonSize;
}) {
  return (
    <button
      ref={ref}
      type={type}
      className={`ui-row-btn ui-row-${variant} ui-row-${size}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

/** Colour swatch; colour via `style`, geometry here. */
export function SwatchButton({
  size = 28,
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & { size?: 24 | 28 | 32 | 44 }) {
  return (
    <button
      ref={ref}
      type={type}
      className={`ui-swatch ui-swatch-${size}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

/** Thumbnail/tile button, optional selected ring. Content geometry stays with the caller. */
export function TileButton({
  variant = "plain",
  selected = false,
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & {
  variant?: "plain" | "surface" | "accentSoft" | "accent";
  selected?: boolean;
}) {
  return (
    <button
      ref={ref}
      type={type}
      className={`ui-tile-btn ui-tile-${variant}${
        selected ? " ui-tile-selected" : ""
      }${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

/** Inline text action （清理 / 跳过 / section action): no chrome, tone + size only. */
export function TextButton({
  tone = "accent",
  size = "sm",
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps & {
  tone?: "accent" | "dim" | "danger";
  size?: "xs" | "sm" | "md";
}) {
  return (
    <button
      ref={ref}
      type={type}
      className={`ui-text-btn ui-text-${tone} ui-text-${size}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

/** Bare button for one-off canvas geometry: semantics + type="button", zero chrome. Repeats belong above. */
export function Pressable({
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps) {
  return <button ref={ref} type={type} className={className} {...rest} />;
}

// Unified buttons — the only place button chrome is defined.
// Variants map to the .ui-* specs in styles/components-*.css;
// callers pass layout classes only (margin / flex / position),
// never a re-invented button style. The family covers every
// button shape in the app (v1.6.25, component-engineering
// batch 4): pill (Button), icon (IconButton), dark bar
// (DarkBarButton), selectable pill (ToggleChip), list row
// (RowButton), colour swatch (SwatchButton), thumbnail tile
// (TileButton), inline text action (TextButton) and the bare
// semantic surface (Pressable) for canvas geometry that is
// genuinely one-off (ports, minimap, hotspots).
import type { ButtonHTMLAttributes, Ref } from "react";
import { Loader2 } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";

type NativeButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
};

export type ButtonVariant =
  | "primary"
  | "ghost"
  | "surface"
  | "danger"
  | "dangerSoft"
  | "overlay"
  | "glass";
export type ButtonSize = "sm" | "md";

/** Pill button for dialogs and panels （主按钮 / 次按钮 / 表面按钮 /
 *  危险按钮 / 深色浮层按钮 / 玻璃胶囊）. `surface` is the white
 *  pill used on surface-2 panels; `size="sm"` is the dense
 *  panel-row spec (v1.6.24 batch 3). `loading` is the loading
 *  state of the 8-state system: spinner, disabled and aria-busy
 *  together, label kept for context. Callers pass layout
 *  classes only. */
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

/** Icon-only button. One spec per surface: `ghost` panel close,
 *  `plain` bare header circle, `rail` left tool rail, `row`
 *  dense list-row action (hover surface), `surface` filled
 *  surface-2, `accent` filled primary (play / send / confirm),
 *  `danger` / `dangerHover` destructive, `overlay` /
 *  `overlayStrong` on dark preview chrome, `bordered` floating
 *  canvas chip, `toolbar` zoom-capsule segment. `size` is the
 *  desktop box in px (default 36); `width` narrows dense row
 *  slots without shrinking the hit height. Sizes under 36 are
 *  dense: coarse pointers keep their width (the global 44px
 *  min-height still applies) so list rows do not reflow.
 *  `active` is the pressed/selected visual; callers keep
 *  aria-pressed / aria-expanded for semantics. Always
 *  aria-label it. */
export function IconButton({
  variant = "ghost",
  size = 36,
  width,
  shape = "round",
  active = false,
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
      style={{ "--ib-size": `${size}px`, ...(size === 16 ? { minHeight: 0 } : {}), ...(width ? { width } : {}), ...style } as React.CSSProperties}
      className={`${base}${
        shape !== "round" ? ` ui-icon-${shape}` : ""
      }${size < 36 || variant === "toolbar" ? " ui-icon-dense" : ""}${
        active ? " ui-icon-active" : ""
      }${className ? ` ${className}` : ""}`}
      {...rest}
    >
      {loading ? (
        <Loader2 size={ICON_SIZE.md} className="animate-spin" aria-hidden="true" />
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

export type ToggleChipTone =
  | "accent"
  | "warning"
  | "selection"
  | "accentSoft"
  | "surface"
  | "overlay";
export type ToggleChipSize = "xs" | "sm" | "md" | "lg";

/** Selectable pill (filter / tab / option / mode): the one
 *  active-vs-inactive spec behind the hand-written template
 *  class strings (chipBtn / segBtn / tabBtn helpers, deleted
 *  in batch 4). `active` is visual only — callers keep
 *  aria-pressed semantics (review11: no fake tablist).
 *  `inactive` picks the resting surface: surface-2 (default),
 *  surface (on surface-2 panels), transparent (segmented track)
 *  or overlay (dark chrome). Layout (flex-1 / shrink-0 /
 *  text truncation) stays with the caller. */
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

export type RowButtonVariant =
  | "plain"
  | "bare"
  | "surface"
  | "accentSoft"
  | "selected";
export type RowButtonSize = "xs" | "sm" | "md" | "lg";

/** List-row button (asset / board / bookmark / template /
 *  search rows): left-aligned flex row, one padding/radius/
 *  hover spec per size. `bare` is the no-chrome row (title +
 *  meta inside an already-surfaced parent); `selected` is the
 *  active board/row surface. Width (w-full / flex-1 / min-w-0)
 *  stays with the caller. */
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

/** Colour swatch (text / shape / layer / brush colours): round
 *  bordered dot; the colour itself arrives via `style`
 *  (background + borderColor), geometry and the pressed scale
 *  (.color-swatch) live here. */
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

/** Thumbnail / tile button (generation candidates, history
 *  thumbs, album covers, calendar days, preset tiles):
 *  block surface with an optional selected ring. Content
 *  geometry (aspect / grid) stays with the caller. */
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

/** Inline text action （清理 / 跳过 / section action): no chrome,
 *  tone + size only. */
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

/** Bare semantic button for genuinely one-off canvas geometry
 *  (connection ports, minimap, prototype hotspots, task
 *  checkboxes, edge labels, glass capsules): native button
 *  semantics + type="button" default, zero chrome — the
 *  caller's classes own the surface. Anything that repeats
 *  belongs in one of the variants above instead. */
export function Pressable({
  className = "",
  type = "button",
  ref,
  ...rest
}: NativeButtonProps) {
  return <button ref={ref} type={type} className={className} {...rest} />;
}

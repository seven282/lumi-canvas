// Unified menu rows — every dropdown / context menu in the canvas
// renders these, so menu rhythm (padding, radius, hint slot, danger
// tone) stays one spec (.menu-* in styles/components-*.css).
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { Pressable, RowButton } from "./Button";

type NativeButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** One menu row. `sub` indents under a group; `tone` colours the
 *  destructive / confirm states. Hint text goes in a trailing
 *  <span className="menu-hint"> inside children. */
export function MenuItem({
  sub = false,
  tone,
  className = "",
  type = "button",
  ...rest
}: NativeButtonProps & { sub?: boolean; tone?: "danger" | "confirm" }) {
  const toneCls =
    tone === "danger" ? " menu-danger" : tone === "confirm" ? " menu-confirm" : "";
  return (
    <Pressable
      type={type}
      className={`menu-item${sub ? " menu-subitem" : ""}${toneCls}${
        className ? ` ${className}` : ""
      }`}
      {...rest}
    />
  );
}

/** Small group title inside a menu （画布 / 整理 / 数据 …). */
export function MenuGroup({ children }: { children: ReactNode }) {
  return <p className="menu-group">{children}</p>;
}

/** Hairline between menu groups. */
export function MenuDivider() {
  return <div aria-hidden="true" className="menu-divider" />;
}

/** Right-click context-menu row: label + optional shortcut hint. */
export function ContextMenuItem(props: {
  label: string;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <RowButton
      role="menuitem"
      aria-label={props.label}
      onClick={props.onClick}
      className={`w-full ${props.danger ? "text-danger" : ""}`}
    >
      <span className="min-w-0 flex-1 truncate" title={props.label}>{props.label}</span>
      {props.hint && (
        <span className="shrink-0 text-caption text-dim">
          {props.hint}
        </span>
      )}
    </RowButton>
  );
}

/** Menu panel shell: tone/wide/scroll/layer/animation unified
 *  here so call sites only pass positioning (left/top/origin/
 *  size) in className. flipUp opens upward (menu-up-in);
 *  leaving plays menu-out. Bare menu-panel classes outside
 *  this file are lint-ratcheted. */
export function MenuPanel({
  tone = "glass",
  wide = false,
  scroll = false,
  layer = "menu",
  flipUp = false,
  leaving = false,
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  tone?: "glass" | "dark";
  wide?: boolean;
  scroll?: boolean;
  layer?: "menu" | "rail";
  flipUp?: boolean;
  leaving?: boolean;
}) {
  const anim = leaving ? "menu-out leaving" : flipUp ? "menu-up-in" : "menu-in";
  return (
    <div
      {...rest}
      className={`${tone === "dark" ? "dark-menu" : "glass-panel"} menu-panel${
        wide ? " menu-panel-wide" : ""
      }${scroll ? " scroll-fade-y" : ""} absolute ${layer === "rail" ? "z-rail" : "z-menu"} ${anim}${
        className ? ` ${className}` : ""
      }`}
    />
  );
}

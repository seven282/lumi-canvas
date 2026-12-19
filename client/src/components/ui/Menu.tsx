// Unified menu rows — every dropdown / context menu in the canvas
// renders these, so menu rhythm (padding, radius, hint slot, danger
// tone) stays one spec (.menu-* in styles/components.css).
import type { ButtonHTMLAttributes, ReactNode } from "react";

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
    <button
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
    <button
      type="button"
      role="menuitem"
      aria-label={props.label}
      onClick={props.onClick}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)] ${
        props.danger ? "text-[var(--danger)]" : ""
      }`}
    >
      <span className="min-w-0 flex-1 truncate">{props.label}</span>
      {props.hint && (
        <span className="shrink-0 text-[11px] text-[var(--dim)]">
          {props.hint}
        </span>
      )}
    </button>
  );
}

// Unified tooltip primitive (#519): native title attr is hover-only and unreachable on touch, so call sites use
// this (or data-tooltip-text directly on icon buttons). Behaviour lives in lib/tooltip.ts, installed once in
// main.tsx: hover after --delay-tooltip (450ms), focus-visible instant, touch long-press (500ms, release click
// suppressed), Esc dismisses + suppresses until the pointer moves, .app-tooltip paints at --z-tooltip.
// Truncated user content: wrap the truncating element; icon-only buttons: data-tooltip-text + aria-label.
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

export function Tooltip(props: {
  /** Full text shown when the child is truncated / icon-only. Empty renders the child untouched. */
  text: string;
  /** Make a non-interactive child keyboard-focusable so focus-visible can reveal the tip. Never nest inside a button. */
  focusable?: boolean;
  children: ReactNode;
}) {
  if (!props.text) return <>{props.children}</>;
  if (isValidElement(props.children)) {
    const child = props.children as ReactElement<Record<string, unknown>>;
    return cloneElement(child, {
      "data-tooltip-text": props.text,
      title: undefined,
      ...(props.focusable && child.props.tabIndex == null ? { tabIndex: 0 } : {}),
    });
  }
  return (
    <span data-tooltip-text={props.text} tabIndex={props.focusable ? 0 : undefined}>
      {props.children}
    </span>
  );
}

// Unified dialog base (v1.2.2): every modal in the app is
// DialogShell (backdrop) + DialogPanel (the sheet) + DialogHeader
// (title / subtitle / close). One place owns the sheet chrome —
// bottom sheet on phones, centred card on desktop, safe-area
// padding, click-through guard — so dialogs cannot drift apart.
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";
import { isTopmostDialog } from "../../lib/polish";

// v1.4.7 polish: every dialog gets the same keyboard contract —
// Esc closes exactly the topmost dialog (stacked dialogs unwind
// one per press), Tab stays inside it, focus lands in the dialog
// on open and returns to the trigger on close. Before this, Esc
// only knew about panels the global handler enumerated, so most
// dialogs (image editor, generate, export…) ignored it.
const dialogStack: number[] = [];
let nextDialogId = 1;

const FOCUSABLE = "button,[href],input,select,textarea,[tabindex]";

/**
 * The dialog keyboard contract as a hook (v1.6.14): full-screen
 * surfaces that cannot use DialogShell (UI editor, prototype /
 * timeline / image preview, help) were bare role="dialog" divs —
 * no Esc, no Tab trap, focus stayed on the canvas behind them.
 * Attach the returned ref to the dialog root.
 */
export function useDialogKeyboard(
  onClose: () => void,
  opts?: { enabled?: boolean; closeOnEscape?: boolean },
) {
  const shellRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ onClose, closeOnEscape: opts?.closeOnEscape });
  propsRef.current = { onClose, closeOnEscape: opts?.closeOnEscape };
  const enabled = opts?.enabled !== false;

  useEffect(() => {
    if (!enabled) return;
    const id = nextDialogId++;
    dialogStack.push(id);
    const shell = shellRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Land focus inside unless the dialog already placed it
    // (autoFocus inputs keep theirs).
    if (shell && !shell.contains(document.activeElement)) {
      // Prefer a field the user came to type in; otherwise the
      // panel itself (never the close button — a ring on ✕ reads
      // as "press me" and Enter would dismiss the dialog).
      const first =
        shell.querySelector<HTMLElement>("[autofocus],input,textarea,select") ??
        shell.querySelector<HTMLElement>("[role=dialog]");
      first?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (!isTopmostDialog(dialogStack, id)) return;
      if (e.key === "Escape" && propsRef.current.closeOnEscape !== false) {
        e.preventDefault();
        e.stopPropagation();
        propsRef.current.onClose();
      } else if (e.key === "Tab" && shell) {
        const items = Array.from(
          shell.querySelectorAll<HTMLElement>(FOCUSABLE),
        ).filter((el) => el.offsetParent !== null && !el.hasAttribute("disabled") && el.tabIndex >= 0);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        const at = document.activeElement as HTMLElement;
        const inside = items.includes(at);
        const wrap = e.shiftKey
          ? (!inside || at === first) && last
          : (!inside || at === last) && first;
        if (wrap) {
          e.preventDefault();
          wrap.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      dialogStack.splice(dialogStack.indexOf(id), 1);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [enabled]);

  return shellRef;
}

export function DialogShell(props: {
  onClose: () => void;
  /** Set false while the dialog itself is capturing keys (e.g.
   *  shortcut rebinding, where Esc cancels the capture instead). */
  closeOnEscape?: boolean;
  children: ReactNode;
}) {
  const shellRef = useDialogKeyboard(props.onClose, {
    closeOnEscape: props.closeOnEscape,
  });

  return (
    <div
      ref={shellRef}
      className="backdrop-in absolute inset-0 z-50 flex items-end justify-center backdrop-blur-sm sm:items-center sm:p-6"
      style={{ background: "rgba(0,0,0,0.5)" }}
      onClick={props.onClose}
    >
      {props.children}
    </div>
  );
}

const PANEL_SIZES = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
} as const;

/** The dialog sheet itself. `scroll` for long content, `column`
 *  when the body manages its own scroll region, `roomy` for the
 *  wider padding story/onboarding dialogs use, `flush` when the
 *  caller lays out padding itself (search palette). */
export function DialogPanel(props: {
  label: string;
  size?: keyof typeof PANEL_SIZES;
  scroll?: boolean;
  column?: boolean;
  roomy?: boolean;
  flush?: boolean;
  maxHeight?: string;
  children: ReactNode;
}) {
  const pad = props.flush
    ? ""
    : props.roomy
      ? "px-6 pb-safe-offset-6 pt-6"
      : "px-5 pb-safe-offset-5 pt-5";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      tabIndex={-1}
      className={`glass-panel dialog-in w-full ${PANEL_SIZES[props.size ?? "md"]} ${
        props.column ? "flex flex-col" : ""
      } ${props.scroll ? "overflow-y-auto" : ""} ${
        props.flush
          ? "overflow-hidden r-xl"
          : "r-t-xl sm:r-xl"
      } ${pad}`}
      style={props.maxHeight ? { maxHeight: props.maxHeight } : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      {props.children}
    </div>
  );
}

/** Title row: optional icon inside `title`, optional subtitle,
 *  close button with its own accessible name. */
export function DialogHeader(props: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeLabel: string;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 truncate text-lg font-semibold tracking-tight">
          {props.title}
        </h2>
        {props.subtitle != null && (
          <p className="mt-0.5 truncate text-xs text-[var(--dim)]">
            {props.subtitle}
          </p>
        )}
      </div>
      <IconButton
        type="button"
        aria-label={props.closeLabel}
        onClick={props.onClose}
        variant="plain"
      >
        <X size={18} />
      </IconButton>
    </div>
  );
}

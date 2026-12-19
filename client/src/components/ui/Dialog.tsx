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

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function DialogShell(props: {
  onClose: () => void;
  /** Set false while the dialog itself is capturing keys (e.g.
   *  shortcut rebinding, where Esc cancels the capture instead). */
  closeOnEscape?: boolean;
  children: ReactNode;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(props.onClose);
  closeRef.current = props.onClose;
  const escapeRef = useRef(props.closeOnEscape !== false);
  escapeRef.current = props.closeOnEscape !== false;

  useEffect(() => {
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
      const first = shell.querySelector<HTMLElement>("[autofocus]") ??
        shell.querySelector<HTMLElement>(
          "input:not(:disabled), textarea:not(:disabled), select:not(:disabled)",
        ) ??
        shell.querySelector<HTMLElement>('[role="dialog"]');
      first?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (!isTopmostDialog(dialogStack, id)) return;
      if (e.key === "Escape" && escapeRef.current) {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab" && shell) {
        const items = Array.from(
          shell.querySelectorAll<HTMLElement>(FOCUSABLE),
        ).filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      const at = dialogStack.indexOf(id);
      if (at >= 0) dialogStack.splice(at, 1);
      if (
        previouslyFocused &&
        previouslyFocused !== document.body &&
        document.contains(previouslyFocused)
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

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
          ? "overflow-hidden rounded-[24px]"
          : "rounded-t-[24px] sm:rounded-[24px]"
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

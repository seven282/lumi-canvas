// Unified dialog base (v1.2.2): every modal in the app is
// DialogShell (backdrop) + DialogPanel (the sheet) + DialogHeader
// (title / subtitle / close). One place owns the sheet chrome —
// bottom sheet on phones, centred card on desktop, safe-area
// padding, click-through guard — so dialogs cannot drift apart.
import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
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
      first?.focus({ preventScroll: true });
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
          wrap.focus({ preventScroll: true });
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
  /** Exit animation while the presence wrapper unmounts (help). */
  leaving?: boolean;
  children: ReactNode;
}) {
  const shellRef = useDialogKeyboard(props.onClose, {
    closeOnEscape: props.closeOnEscape,
  });

  return (
    <div
      ref={shellRef}
      className={`${props.leaving ? "backdrop-out leaving" : "backdrop-in"} dialog-backdrop absolute inset-0 z-dialog flex items-end justify-center bg-overlay backdrop-blur-sm sm:items-center sm:p-6`}
      onClick={props.onClose}
    >
      {props.children}
    </div>
  );
}

/** DialogPanel <-> DialogHeader naming (fix 294): the panel
 *  owns one titleId; the header's <h2> carries it and the panel
 *  points aria-labelledby at it, so the accessible name is the
 *  visible title by construction instead of a second hand-kept
 *  label string that drifts. `label` remains as the fallback
 *  for headers that are controls (tabs/search) or whose label
 *  carries more than the title (e.g. the card name). */
const DialogTitleContext = createContext<{
  titleId: string;
  descId: string;
  registerDesc: (present: boolean) => void;
} | null>(null);

const PANEL_SIZES = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "3xl": "max-w-3xl",
  "6xl": "max-w-6xl",
} as const;

/** The dialog sheet itself. `scroll` for long content (the
 *  DialogHeader top bar sticks while the body scrolls),
 *  `column` when the body manages its own scroll region,
 *  `roomy` / `compact` padding variants, `flush` when the
 *  caller lays out padding itself (search palette). Every
 *  modal in the app is this panel + DialogHeader — no
 *  hand-rolled sheets (v1.6.28). */
export function DialogPanel(props: {
  /** Accessible name fallback; omit when DialogHeader has a
   *  title — the panel is then named by that title. */
  label?: string;
  size?: keyof typeof PANEL_SIZES;
  scroll?: boolean;
  column?: boolean;
  roomy?: boolean;
  compact?: boolean;
  flush?: boolean;
  leaving?: boolean;
  maxHeight?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const descId = useId();
  const [hasDesc, setHasDesc] = useState(false);
  const pad = props.flush
    ? ""
    : props.roomy
      ? "dialog-pad-roomy px-6 pb-safe-offset-6 pt-6"
      : props.compact
        ? "dialog-pad-compact px-4 pb-safe-offset-4 pt-4 sm:px-5"
        : "dialog-pad px-5 pb-safe-offset-5 pt-5";
  return (
    <DialogTitleContext.Provider
      value={{ titleId, descId, registerDesc: setHasDesc }}
    >
    <div
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      aria-labelledby={props.label ? undefined : titleId}
      aria-describedby={hasDesc ? descId : undefined}
      tabIndex={-1}
      className={`glass-panel ${props.leaving ? "dialog-out" : "dialog-in"} w-full ${PANEL_SIZES[props.size ?? "md"]} ${
        props.column ? "flex flex-col" : ""
      } ${props.scroll ? "overflow-y-auto" : ""} ${
        props.flush
          ? "overflow-hidden r-xl"
          : "r-t-xl sm:r-xl"
      } ${pad}`}
      style={{
        // Scroll panels cap at 92% by default (item 111):
        // overflow-y-auto without a height never engages, and
        // long dialogs ran off small screens.
        maxHeight: props.maxHeight ?? (props.scroll ? "92%" : undefined),
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {props.children}
    </div>
    </DialogTitleContext.Provider>
  );
}

/** Fixed top bar of every dialog (v1.6.28): title / subtitle /
 *  close, sticky at the panel top with the panel background and
 *  a hairline, so scrolling the body never takes the title or
 *  the close button away. `children` replaces the title block
 *  for headers that are controls (data tabs, search field);
 *  `flush` matches flush panels. */
export function DialogHeader(props: {
  title?: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  closeLabel: string;
  flush?: boolean;
  children?: ReactNode;
}) {
  const titleCtx = useContext(DialogTitleContext);
  const hasSubtitle = props.subtitle != null && !props.children;
  const registerDesc = titleCtx?.registerDesc;
  useEffect(() => {
    registerDesc?.(hasSubtitle);
    return () => registerDesc?.(false);
  }, [registerDesc, hasSubtitle]);
  return (
    <div
      className={`dialog-header ${props.flush ? "dialog-header-flush" : ""} flex shrink-0 items-start justify-between gap-2`}
    >
      {props.children ?? (
        <div className="min-w-0">
          <h2
            id={titleCtx?.titleId}
            className="flex items-center gap-2 truncate text-lg font-semibold tracking-tight"
            title={typeof props.title === "string" ? props.title : undefined}
          >
            {props.title}
          </h2>
          {props.subtitle != null && (
            <p
              id={titleCtx?.descId}
              className="mt-0.5 truncate text-xs text-dim"
              title={typeof props.subtitle === "string" ? props.subtitle : undefined}
            >
              {props.subtitle}
            </p>
          )}
        </div>
      )}
      <IconButton
        type="button"
        aria-label={props.closeLabel}
        onClick={props.onClose}
        variant="plain"
        className="shrink-0"
      >
        <X size={17} />
      </IconButton>
    </div>
  );
}

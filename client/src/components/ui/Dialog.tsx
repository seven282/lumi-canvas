// centred card on desktop, safe-area, guards).
import { X } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconButton } from "./Button";
import { isTopmostDialog } from "../../lib/polish";
import { isComposingKey } from "../../lib/keyboard-yield";

// Keyboard contract: Esc closes the topmost dialog only, Tab trapped, focus in on open / back on close.
const dialogStack: number[] = [];
let nextDialogId = 1;

const FOCUSABLE = "button,[href],input,select,textarea,[tabindex]";

/** Keyboard contract as a hook for full-screen surfaces that cannot use DialogShell. Attach ref to the root. */
export function useDialogKeyboard(
  onClose: () => void,
  opts?: { enabled?: boolean; closeOnEscape?: boolean; skipRestoreWhenDisabled?: boolean },
) {
  const shellRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ onClose, closeOnEscape: opts?.closeOnEscape });
  propsRef.current = { onClose, closeOnEscape: opts?.closeOnEscape };
  const enabled = opts?.enabled !== false;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (!enabled) return;
    const id = nextDialogId++;
    dialogStack.push(id);
    const shell = shellRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Land focus inside unless the dialog already placed it (autoFocus inputs keep theirs).
    if (shell && !shell.contains(document.activeElement)) {
      // Focus a typing field, else the panel (never ✕).
      const first =
        shell.querySelector<HTMLElement>("[autofocus],input,textarea,select") ??
        shell.querySelector<HTMLElement>("[role=dialog]") ??
        (shell.getAttribute("role") === "dialog" ? shell : null);
      first?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (!isTopmostDialog(dialogStack, id)) return;
      if (isComposingKey(e)) return;
      if (e.key === "Escape" && !e.repeat && propsRef.current.closeOnEscape !== false) {
        e.preventDefault();
        e.stopPropagation();
        propsRef.current.onClose();
      } else if (e.key === "Tab" && shell) {
        const items = Array.from(shell.querySelectorAll<HTMLElement>(FOCUSABLE),).filter((el) => el.getClientRects().length > 0 && !el.hasAttribute("disabled") && el.tabIndex >= 0);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        const at = document.activeElement as HTMLElement;
        const inside = items.includes(at);
        const wrap = e.shiftKey ? (!inside || at === first) && last : (!inside || at === last) && first;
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
      const paused = !enabledRef.current && opts?.skipRestoreWhenDisabled;
      if (!paused && previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [enabled]);

  return shellRef;
}

export function DialogShell(props: {
  onClose: () => void;
  /** False while capturing keys (Esc cancels capture). */
  closeOnEscape?: boolean;
  /** Exit animation while the presence wrapper unmounts (help). */
  leaving?: boolean;
  children: ReactNode;
}) {
  const shellRef = useDialogKeyboard(props.onClose, { closeOnEscape: props.closeOnEscape, });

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

/** Panel owns titleId; header <h2> carries it, panel points aria-labelledby at it — accessible name = visible
 *  title. `label` is the fallback for control headers. */
const DialogTitleContext = createContext<{
  titleId: string;
  descId: string;
  registerDesc: (present: boolean) => void;
} | null>(null);

const PANEL_SIZES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "3xl": "max-w-3xl",
  "6xl": "max-w-6xl",
  full: "max-w-6xl",
} as const;

/** The sheet: `scroll` long content, `column` own scroll region, `roomy`/`compact`/`flush` padding. No hand-rolled
 *  sheets. */
export function DialogPanel(props: {
  /** Accessible name fallback; omit when DialogHeader has a title — the panel is then named by that title. */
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
    <DialogTitleContext.Provider value={{ titleId, descId, registerDesc: setHasDesc }} >
    <div
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      aria-labelledby={props.label ? undefined : titleId}
      aria-describedby={hasDesc ? descId : undefined}
      tabIndex={-1}
      className={`glass-panel ${props.leaving ? "dialog-out" : "dialog-in"} w-full ${PANEL_SIZES[props.size ?? "md"]} ${
        props.column ? "flex flex-col" : ""
      } ${props.column || props.flush ? "" : "overflow-y-auto scroll-fade-y"} ${
        props.flush
          ? "overflow-hidden r-xl"
          : "r-t-xl sm:r-xl"
      } ${pad}`}
      style={{
        // small screens.
        maxHeight: props.maxHeight ?? "92%",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {props.children}
    </div>
    </DialogTitleContext.Provider>
  );
}

/** Fixed dialog top bar (sticky). `children` replaces the title block for control headers; `flush` matches panels.
 */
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
  useEffect(() => { registerDesc?.(hasSubtitle); return () => registerDesc?.(false); }, [registerDesc, hasSubtitle]);
  return (
    <div
      className={`dialog-header ${props.flush ? "dialog-header-flush" : ""} flex shrink-0 items-start justify-between gap-2`}
    >
      {props.children ?? (
        <div className="min-w-0">
          <h2
            id={titleCtx?.titleId}
            className="u-row2 truncate text-lg font-semibold tracking-tight"
            title={typeof props.title === "string" ? props.title : undefined} data-tooltip-text={typeof props.title === "string" ? props.title : undefined}
          >
            {props.title}
          </h2>
          {props.subtitle != null && (
            <p
              id={titleCtx?.descId}
              className="mt-0.5 truncate u-xs-dim"
              title={typeof props.subtitle === "string" ? props.subtitle : undefined} data-tooltip-text={typeof props.subtitle === "string" ? props.subtitle : undefined}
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
        <X size={ICON_SIZE.md} />
      </IconButton>
    </div>
  );
}

// Unified dialog base (v1.2.2): every modal in the app is
// DialogShell (backdrop) + DialogPanel (the sheet) + DialogHeader
// (title / subtitle / close). One place owns the sheet chrome —
// bottom sheet on phones, centred card on desktop, safe-area
// padding, click-through guard — so dialogs cannot drift apart.
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./Button";

export function DialogShell(props: {
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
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
      aria-label={props.label}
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

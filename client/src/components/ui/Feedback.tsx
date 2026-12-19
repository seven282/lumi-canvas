// Unified feedback pieces: spinner, empty state, toast.
import type { ReactNode } from "react";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import { Button } from "./Button";

/** Loading spinner — the one spinning icon in the app. */
export function Spinner(props: { size?: number; className?: string }) {
  return (
    <Loader2
      size={props.size ?? 16}
      className={`animate-spin${props.className ? ` ${props.className}` : ""}`}
      aria-hidden="true"
    />
  );
}

/** One empty-state shape everywhere: medallion, title, hint, next step. */
export function EmptyState(props: {
  icon: ReactNode;
  title: string;
  hint: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rise-in flex flex-col items-center px-4 py-8 text-center">
      <span className="empty-medallion" aria-hidden="true">
        {props.icon}
      </span>
      <p className="mt-3 text-sm font-semibold tracking-tight">{props.title}</p>
      <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[var(--dim)]">
        {props.hint}
      </p>
      {props.actionLabel && props.onAction && (
        <Button
          variant="primary"
          aria-label={props.actionLabel}
          onClick={props.onAction}
          className="mt-4"
        >
          {props.actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface ToastNotice {
  text: string;
  kind: "success" | "error" | "info";
  actionLabel?: string;
  onAction?: () => void;
}

/** Typed toast (success / error / info) with an optional action
 *  button — 撤销 after a delete, 重试 after a failure. */
export function Toast(props: {
  notice: ToastNotice;
  leaving: boolean;
  onDismiss: () => void;
}) {
  const { notice } = props;
  return (
    <div
      role={notice.kind === "error" ? "alert" : "status"}
      aria-live={notice.kind === "error" ? "assertive" : "polite"}
      className={`${props.leaving ? "toast-out leaving" : "toast-in"} absolute bottom-[152px] left-2 right-2 z-[60] mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-medium shadow-xl sm:bottom-24 ${
        notice.kind === "error"
          ? "bg-[var(--danger)] text-white"
          : "bg-[var(--text)] text-[var(--bg)]"
      }`}
    >
      {notice.kind === "error" ? (
        <AlertTriangle size={15} className="toast-check shrink-0" />
      ) : (
        <Check size={15} className="toast-check shrink-0" />
      )}
      <span className="min-w-0">{notice.text}</span>
      {notice.onAction && (
        <button
          type="button"
          aria-label={notice.actionLabel ?? "执行"}
          onClick={() => {
            const act = notice.onAction;
            props.onDismiss();
            act?.();
          }}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${
            notice.kind === "error"
              ? "bg-white/20 text-white hover:bg-white/30"
              : "bg-[var(--accent)] text-[var(--on-accent)]"
          }`}
        >
          {notice.actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label="关闭提示"
        onClick={props.onDismiss}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          notice.kind === "error"
            ? "text-white/85 hover:bg-white/20"
            : "opacity-70 hover:opacity-100"
        }`}
        style={{ minHeight: 0 }}
      >
        <X size={15} />
      </button>
    </div>
  );
}

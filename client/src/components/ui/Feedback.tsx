// Unified feedback pieces: spinner, skeletons, empty state,
// favourite star, toast. One shape each, everywhere (v1.6.29).
import type { ReactNode } from "react";
import { AlertTriangle, Check, Loader2, Star, X } from "lucide-react";
import { Button, IconButton } from "./Button";

/** Favourite star — filled amber (--favorite) when on, outline
 *  in currentColor when off. The one star in the app. */
export function FavoriteStar(props: {
  size?: number;
  filled?: boolean;
  label?: string;
  className?: string;
}) {
  const filled = props.filled ?? true;
  return (
    <Star
      size={props.size ?? 13}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : true}
      className={`${filled ? "fill-[var(--favorite)] text-[var(--favorite)]" : "fill-none"}${props.className ? ` ${props.className}` : ""}`}
    />
  );
}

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

/** Skeleton list rows while a panel reads its data — same shape
 *  as the rows that replace them, instead of a lone "加载中…"
 *  line or spinner (v1.4.7 polish). */
export function SkeletonRows(props: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={props.label} className="space-y-2 p-3">
      {Array.from({ length: props.rows ?? 3 }, (_, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <div className="skeleton h-9 w-9 shrink-0" />
          <div className="flex-1 space-y-1.5">
            {[72 - i * 14, 44 - i * 8].map((w) => (
              <div key={w} className="skeleton h-3" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton block while an image/preview loads — same shimmer
 *  as SkeletonRows, sized by the caller (h-48 etc.). */
export function SkeletonBlock(props: { label: string; className?: string }) {
  return (
    <div
      role="status"
      aria-label={props.label}
      className={`skeleton flex items-center justify-center gap-2 text-sm text-[var(--dim)]${props.className ? ` ${props.className}` : ""}`}
    >
      <Spinner size={16} /> {props.label}
    </div>
  );
}

/** One empty-state shape everywhere: medallion, title, hint, next step.
 *  `compact` for menus / small panels where the full medallion
 *  would outweigh the surface; `inline` for a section inside a
 *  panel (one left-aligned line, no medallion); hint optional
 *  when the title already says the next step. Error states use
 *  compact + actionLabel 重新读取 — same shape, one retry. */
export function EmptyState(props: {
  icon?: ReactNode;
  title: string;
  hint?: string;
  compact?: boolean;
  inline?: boolean;
  actionLabel?: string;
  actionAriaLabel?: string;
  onAction?: () => void;
}) {
  const c = props.compact;
  if (props.inline) {
    return (
      <p role="status" className="py-1 text-xs leading-relaxed text-[var(--dim)]">
        {props.title}
        {props.hint ? ` ${props.hint}` : ""}
      </p>
    );
  }
  return (
    <div className={`rise-in text-center ${c ? "px-2.5 py-4" : "flex flex-col items-center px-4 py-8"}`}>
      {!c && (
        <span className="empty-medallion" aria-hidden="true">
          {props.icon}
        </span>
      )}
      <p className={`text-sm ${c ? "font-medium" : "mt-3 font-semibold"}`}>{props.title}</p>
      {props.hint && (
        <p className="mx-auto mt-1 max-w-[260px] text-xs text-[var(--dim)]">
          {props.hint}
        </p>
      )}
      {props.actionLabel && props.onAction && (
        <Button
          variant={c ? "ghost" : "primary"}
          aria-label={props.actionAriaLabel ?? props.actionLabel}
          onClick={props.onAction}
          className={c ? "mt-3" : "mt-4"}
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
          ? "bg-[var(--danger)] text-[var(--on-solid)]"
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
        <Button
          variant={notice.kind === "error" ? "overlay" : "primary"}
          size="sm"
          aria-label={notice.actionLabel ?? "执行"}
          onClick={() => {
            const act = notice.onAction;
            props.onDismiss();
            act?.();
          }}
          className={`shrink-0 text-sm font-semibold ${
            notice.kind === "error" ? "bg-[var(--solid-fill-hover)] text-[var(--on-solid)] hover:bg-[var(--solid-fill-strong)]" : ""
          }`}
        >
          {notice.actionLabel}
        </Button>
      )}
      <IconButton
        variant="overlay"
        size={32}
        aria-label="关闭提示"
        onClick={props.onDismiss}
        className={`min-h-0 ${
          notice.kind === "error"
            ? "text-[var(--on-solid)]"
            : "bg-transparent opacity-70 hover:bg-transparent hover:opacity-100"
        }`}
      >
        <X size={15} />
      </IconButton>
    </div>
  );
}

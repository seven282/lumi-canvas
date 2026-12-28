import type { HTMLAttributes, ReactNode } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { AlertTriangle, Check, Info, Loader2, Lock, Star, X } from "lucide-react";
import { Button, IconButton } from "./Button";

/** Favourite star — filled amber (--favorite) when on, outline in currentColor when off. The one star in the app.
 */
export function FavoriteStar(props: {
  size?: number;
  filled?: boolean;
  label?: string;
  className?: string;
}) {
  const filled = props.filled ?? true;
  return (
    <Star
      size={props.size ?? ICON_SIZE.xs}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : true}
      className={`${filled ? "fill-favorite text-favorite" : "fill-none"}${props.className ? ` ${props.className}` : ""}`}
    />
  );
}


/** Card-lock badge （卡片锁定）: one copy for every card body. */
export function LockedBadge(props: { className?: string }) {
  return (
    <span className={`${props.className ?? "ml-auto"} flex items-center gap-0.5 font-semibold text-accent`}>
      <Lock size={ICON_SIZE.badge} /> 卡片锁定
    </span>
  );
}

const BADGE_TONES = {
  neutral: "bg-surface-2 text-dim", accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger", info: "bg-info-soft text-info",
  overlay: "bg-overlay text-on-solid", accentSolid: "bg-accent text-on-accent",
} as const;
type BadgeTone = keyof typeof BADGE_TONES;
/** Read-only pill badge; layout/position via className. */
export function Badge({ tone = "neutral", size = "sm", className = "", ...rest }:
  HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; size?: "xs" | "sm" }) {
  return <span {...rest} className={`inline-flex items-center gap-1 rounded-full text-caption font-medium ${size === "xs" ? "px-1.5 py-px" : "px-2 py-0.5"} ${BADGE_TONES[tone]}${className ? ` ${className}` : ""}`} />;
}
/** Hairline divider; length/visibility via className. */
export function Divider({ vertical = false, className = "" }: { vertical?: boolean; className?: string }) {
  return <span aria-hidden="true" className={`${vertical ? "mx-0.5 h-4 w-px" : "my-1 h-px"} shrink-0 bg-border${className ? ` ${className}` : ""}`} />;
}

/** Loading spinner — the one spinning icon in the app. Review #411: every hand-written spinner carries status
 *  semantics; button loading still goes through Button / IconButton `loading` (spinner + disabled + aria-busy). */
export function Spinner(props: {
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <span
      role="status"
      aria-label={props.label ?? "加载中"}
      aria-busy="true"
      className="inline-flex shrink-0"
    >
      <Loader2
        size={props.size ?? ICON_SIZE.md}
        className={`animate-spin${props.className ? ` ${props.className}` : ""}`}
        aria-hidden="true"
      />
    </span>
  );
}

/** Non-button loading row: spinner + visible label, one shape. */
export function LoadingState(props: { label: string; className?: string }) {
  return (
    <p
      role="status"
      aria-busy="true"
      className={`u-row2 text-sm text-dim${props.className ? ` ${props.className}` : ""}`}
    >
      <Spinner size={ICON_SIZE.sm} label={props.label} />
      {props.label}
    </p>
  );
}

/** Progress bar — one shape for export/preview/presentation. */
export function ProgressBar(props: {
  pct: number;
  label: string;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, props.pct));
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-surface-2 ${props.className ?? ""}`}
      role="progressbar" aria-label={props.label}
      aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent trans-width dur-micro"
        style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Skeleton list rows while a panel reads its data — same shape as the rows that replace them, instead of a lone
 *  "加载中…" line or spinner. */
export function SkeletonRows(props: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={props.label} className="space-y-2 p-3">
      {Array.from({ length: props.rows ?? 3 }, (_, i) => (
        <div key={i} className="u-row2.5">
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

/** Skeleton block while an image/preview loads — same shimmer as SkeletonRows, sized by the caller (h-48 etc.). */
export function SkeletonBlock(props: { label: string; className?: string }) {
  return (
    <div
      role="status"
      aria-label={props.label}
      className={`skeleton flex u-cc gap-2 text-sm text-dim${props.className ? ` ${props.className}` : ""}`}
    >
      <Spinner size={ICON_SIZE.md} /> {props.label}
    </div>
  );
}

/** One empty-state shape everywhere: medallion, title, hint, next step. `compact` for menus / small panels where
 *  the full medallion would outweigh the surface; `inline` for a section inside a panel (one left-aligned line, no
 *  medallion); hint optional when the title already says the next step. Error states use compact + actionLabel 重新读取
 *  — same shape, one retry. */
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
      <p role="status" className="py-1 text-label leading-relaxed text-dim">
        {props.title}
        {props.hint ? ` ${props.hint}` : ""}
      </p>
    );
  }
  return (
    <div className={`rise-in text-center ${c ? "px-2.5 py-4" : "flex flex-col items-center px-4 py-8"}`}>
      {!c && (<span className="empty-medallion" aria-hidden="true"> {props.icon} </span>)}
      <p className={`text-sm ${c ? "font-medium" : "mt-3 font-semibold"}`}>{props.title}</p>
      {props.hint && (<p className="mx-auto mt-1 max-w-65 text-label text-dim"> {props.hint} </p>)}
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

/** Typed toast (success / error / info) with an optional action button — 撤销 after a delete, 重试 after a failure. */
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
      className={`${props.leaving ? "toast-out leaving" : "toast-in"} absolute bottom-38 left-2 right-2 z-toast mx-auto flex w-fit max-w-gutter items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-medium shadow-xl sm:bottom-24 ${
        notice.kind === "error"
          ? "bg-danger-fill text-on-solid"
          : "bg-text text-bg"
      }`}
    >
      {notice.kind === "error" ? (
        <AlertTriangle size={ICON_SIZE.sm} className="toast-check shrink-0" />
      ) : notice.kind === "info" ? (
        <Info size={ICON_SIZE.sm} className="toast-check shrink-0" />
      ) : (
        <Check size={ICON_SIZE.sm} className="toast-check shrink-0" />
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
            notice.kind === "error" ? "bg-solid-fill-hover text-on-solid hover:bg-solid-fill-strong" : ""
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
            ? "text-on-solid"
            : "bg-transparent opacity-70 hover:bg-transparent hover:opacity-100"
        }`}
      >
        <X size={ICON_SIZE.sm} />
      </IconButton>
    </div>
  );
}

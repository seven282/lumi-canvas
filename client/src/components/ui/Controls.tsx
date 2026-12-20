// Unified small controls: segmented row, advanced-params fold,
// help fold, chip scroll row. One shape each, reused by every
// panel and dialog.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";

/** Segmented control row （速度 / 循环 / 背景 …): label + pill options. */
export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mt-2.5 flex items-center gap-2">
      <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{props.label}</span>
      <div className="flex min-w-0 flex-1 gap-1" role="group" aria-label={props.label}>
        {props.options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-label={`${props.label}：${o.label}`}
            aria-pressed={props.value === o.value}
            disabled={props.disabled}
            onClick={() => props.onChange(o.value)}
            className={`min-w-0 flex-1 truncate min-h-9 rounded-full px-2 py-2 text-[13px] font-medium ${
              props.value === o.value
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-2)] text-[var(--dim)]"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Advanced parameters fold: collapsed by default so dialogs open
 *  on preview + necessary options + the primary button only. */
export function AdvancedFold(props: {
  label?: string;
  hint?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = props.label ?? "高级设置";
  return (
    <div className="mt-2.5 border-t border-[var(--border)] pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}${label}`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1.5 py-1.5 text-left text-[13px] font-medium text-[var(--dim)]"
      >
        <SlidersHorizontal size={14} className="shrink-0" />
        {label}
        {props.hint && (
          <span className="min-w-0 flex-1 truncate text-right text-[11px] font-normal">
            {props.hint}
          </span>
        )}
        <ChevronDown size={15} className="chevron-rotate shrink-0" />
      </button>
      {open && <div className="pb-1 pt-1">{props.children}</div>}
    </div>
  );
}

/** Help fold: one <details> shape for every help section.
 *  Controlled when `open` is passed (v1.6.20 help search forces
 *  matching groups open; the dialog owns which group is open so
 *  only the first group starts expanded). `hint` is the item
 *  count shown at the right of the title row. */
export function HelpSection(props: {
  title: string;
  hint?: string;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="help-section"
      open={props.open}
      onToggle={(e) => props.onToggle?.(e.currentTarget.open)}
    >
      <summary className="flex min-h-11 items-center gap-2 py-2.5 font-medium">
        <span className="min-w-0 flex-1">{props.title}</span>
        {props.hint && (
          <span className="shrink-0 text-xs font-normal text-[var(--dim)]">
            {props.hint}
          </span>
        )}
        <ChevronDown size={15} className="help-chevron shrink-0 text-[var(--dim)]" />
      </summary>
      {props.children}
    </details>
  );
}

/** Horizontally scrolling chip row with ‹ › page arrows
 *  (v1.6.20, ChatGPT/YouTube pattern): swipe / wheel scrolling
 *  stays, the arrows page by most of a screenful for mouse
 *  users who cannot drag-scroll, and each arrow hides at its
 *  end (both hide when everything fits). */
export function ChipScrollRow(props: {
  /** Row name for the arrow labels, e.g. "模板快捷标签". */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const syncEdges = () => {
    const el = scrollRef.current;
    if (!el) return;
    const next = {
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    };
    setEdges((prev) =>
      prev.left === next.left && prev.right === next.right ? prev : next,
    );
  };

  // Content changes (context switch, favourites) and panel
  // resizes both move the ends; re-sync after every render and
  // on container resize.
  useEffect(syncEdges);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncEdges);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const page = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: dir * Math.max(160, el.clientWidth * 0.8),
      behavior: reduced ? "auto" : "smooth",
    });
  };

  const arrowCls =
    "absolute top-1/2 z-10 flex h-9 min-h-0 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-md after:absolute after:-inset-1 after:content-[''] hover:bg-[var(--surface-2)]";

  return (
    <div className={`relative ${props.className ?? ""}`}>
      <div
        ref={scrollRef}
        onScroll={syncEdges}
        className="no-scrollbar scroll-fade-x flex items-center gap-2 overflow-x-auto"
      >
        {props.children}
      </div>
      {edges.left && (
        <button
          type="button"
          aria-label={`${props.label}向左翻页`}
          onClick={() => page(-1)}
          className={`${arrowCls} left-0`}
        >
          <ChevronLeft size={17} />
        </button>
      )}
      {edges.right && (
        <button
          type="button"
          aria-label={`${props.label}向右翻页`}
          onClick={() => page(1)}
          className={`${arrowCls} right-0`}
        >
          <ChevronRight size={17} />
        </button>
      )}
    </div>
  );
}

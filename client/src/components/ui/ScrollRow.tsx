// Unified horizontal scroll row (v1.6.21): the one shape for
// every sideways-scrolling strip in the app — chip rows, dark
// toolbars, thumbnail strips, tab rows, the timeline track.
// Replaces the v1.6.20 ChipScrollRow, whose arrows were
// absolutely positioned over the row and could drift out of
// line with the chips (reported on the AI chat dialog: the ›
// arrow floated up beside the close button). Here the arrows
// are in-flow flex siblings of the scroll area, vertically
// centred on the same row by construction, and keep their
// slot (invisible + disabled) at either end so the row never
// jumps sideways while paging. Swipe / wheel scrolling stays;
// arrows page by most of a screenful for mouse users who
// cannot drag-scroll, and both hide when everything fits.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function ScrollRow(props: {
  /** Row name for the arrow labels, e.g. "模板快捷标签". */
  label: string;
  /** Accessible name for the scroll region itself, when the
   *  strip needs one beyond its children. */
  regionLabel?: string;
  /** Role for the scroll region (tablist / toolbar / group). */
  role?: string;
  /** Page arrows on overflow. Off for the timeline track,
   *  which has its own transport controls; the scroll chrome
   *  (hidden scrollbar + edge fade) is still unified. */
  arrows?: boolean;
  /** Arrow colours: light surfaces vs the dark toolbars /
   *  prototype footer. */
  tone?: "light" | "dark";
  /** Arrow size: md beside chips, sm inside dark toolbars. */
  size?: "sm" | "md";
  /** Wrapper (the flex row holding arrows + scroll area). */
  className?: string;
  /** Scroll area extras: gap / alignment / padding. Defaults
   *  to the chip-row shape (centred, gap-2). */
  contentClassName?: string;
  children: ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({
    overflow: false,
    left: false,
    right: false,
  });

  const syncEdges = () => {
    const el = scrollRef.current;
    if (!el) return;
    const next = {
      overflow: el.scrollWidth > el.clientWidth + 4,
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    };
    setEdges((prev) =>
      prev.overflow === next.overflow &&
      prev.left === next.left &&
      prev.right === next.right
        ? prev
        : next,
    );
  };

  // Content changes (context switch, favourites) and panel
  // resizes both move the ends; re-sync before paint after
  // every render and on container resize, so arrows never
  // flash in a frame late.
  useLayoutEffect(syncEdges);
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

  const showArrows = (props.arrows ?? true) && edges.overflow;
  const arrowCls = `relative flex shrink-0 self-center items-center justify-center rounded-full border after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] ${
    props.size === "sm" ? "h-8 min-h-0 w-8" : "h-9 min-h-0 w-9"
  } ${
    props.tone === "dark"
      ? "border-white/15 bg-white/10 text-white hover:bg-white/20"
      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm hover:bg-[var(--surface-2)]"
  }`;

  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      type="button"
      aria-label={`${props.label}向${dir < 0 ? "左" : "右"}翻页`}
      aria-hidden={!enabled}
      tabIndex={enabled ? undefined : -1}
      disabled={!enabled}
      onClick={() => page(dir)}
      className={`${arrowCls} ${enabled ? "" : "pointer-events-none opacity-0"}`}
    >
      {dir < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
    </button>
  );

  return (
    <div className={`flex min-w-0 items-center gap-1 ${props.className ?? ""}`}>
      {showArrows && arrow(-1, edges.left)}
      <div
        ref={scrollRef}
        role={props.role}
        aria-label={props.regionLabel}
        onScroll={syncEdges}
        className={`no-scrollbar scroll-fade-x flex min-w-0 flex-1 overflow-x-auto ${
          props.contentClassName ?? "items-center gap-2"
        }`}
      >
        {props.children}
      </div>
      {showArrows && arrow(1, edges.right)}
    </div>
  );
}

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
import { IconButton } from "./Button";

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
  /** Scroll window for virtualized content (review #365):
   *  reported quantized to 160px cells so scrolling does not
   *  re-render the row per pixel. */
  onWindow?: (scrollLeft: number, viewportWidth: number) => void;
  children: ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({
    overflow: false,
    left: false,
    right: false,
  });

  const windowCellRef = useRef("");
  const syncEdges = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (props.onWindow) {
      const cell = `${Math.floor(el.scrollLeft / 160)}:${Math.round(el.clientWidth / 160)}`;
      if (cell !== windowCellRef.current) {
        windowCellRef.current = cell;
        props.onWindow(el.scrollLeft, el.clientWidth);
      }
    }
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
  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <IconButton
      variant={props.tone === "dark" ? "overlay" : "bordered"}
      size={props.size === "sm" ? 32 : 36}
      aria-label={`${props.label}向${dir < 0 ? "左" : "右"}翻页`}
      aria-hidden={!enabled}
      tabIndex={enabled ? undefined : -1}
      disabled={!enabled}
      onClick={() => page(dir)}
      className={`relative min-h-0 self-center after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] ${
        props.tone === "dark" ? "border border-solid-border text-on-solid" : ""
      } ${enabled ? "" : "pointer-events-none opacity-0"}`}
    >
      {dir < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
    </IconButton>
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

// Unified horizontal scroll row for every sideways strip.
// Arrows keep their slot at either end (no jump while
// paging), page by most of a screenful, hide when all fits.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ICON_SIZE } from "../../lib/tokens";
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
  /** Page arrows on overflow (off for timeline track). */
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
  /** Virtualized scroll window, quantized to 160px cells. */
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

  // Re-sync arrow state before paint + on resize.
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
      {dir < 0 ? <ChevronLeft size={ICON_SIZE.md} /> : <ChevronRight size={ICON_SIZE.md} />}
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

// Canvas image tile with resilient loading (see below).
import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, RefreshCw } from "lucide-react";
import { isDecoded, markDecoded } from "../../lib/image-cache";

/** Image with automatic retry: transient network drops reload the
 *  picture (cache-busted, twice, backing off) instead of leaving a
 *  broken tile; a persistent failure offers a manual retry. */
export function SafeImage(props: {
  src: string;
  alt: string;
  className?: string;
  compact?: boolean;
  /** Progressive loading: thumbnail shown blurred underneath while
   *  the full image loads, then crossfades in (no blank tile). */
  placeholderSrc?: string;
  /** Preview/hero images load eagerly; card thumbnails stay lazy
   *  so a big board opens on thumbnails first, full images on demand. */
  priority?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  // Already-decoded tiles (panned back into view) paint instantly,
  // no placeholder crossfade again.
  const [loaded, setLoaded] = useState(() => isDecoded(props.src));
  const timerRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    setAttempt(0);
    setFailed(false);
    setLoaded(isDecoded(props.src));
    return () => window.clearTimeout(timerRef.current);
  }, [props.src]);
  if (!props.src || failed) {
    return (
      <div
        className={`${props.className ?? ""} flex flex-col items-center justify-center gap-1.5 bg-[var(--surface-2)] px-2 text-center text-[var(--dim)]`}
        style={{ minHeight: props.compact ? 40 : 120 }}
        role="img"
        aria-label={props.alt || "图片没加载出来"}
      >
        <ImageIcon size={props.compact ? 16 : 22} strokeWidth={1.6} />
        {!props.compact && (
          <>
            <span className="text-xs">图片没加载出来</span>
            <button
              type="button"
              aria-label="重新加载这张图片"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setFailed(false);
                setAttempt((a) => a + 1);
              }}
              className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
              style={{ minHeight: 0 }}
            >
              <RefreshCw size={12} /> 重新加载
            </button>
          </>
        )}
      </div>
    );
  }
  const src =
    attempt === 0
      ? props.src
      : `${props.src}${props.src.includes("?") ? "&" : "?"}retry=${attempt}`;
  const showPlaceholder =
    !!props.placeholderSrc && props.placeholderSrc !== props.src && !loaded;
  const img = (
    <img
      src={src}
      alt={props.alt}
      loading={props.priority ? "eager" : "lazy"}
      fetchPriority={props.priority ? "high" : "low"}
      decoding="async"
      draggable={false}
      className={props.className}
      style={showPlaceholder || (props.placeholderSrc && props.placeholderSrc !== props.src)
        ? { opacity: loaded ? 1 : 0, transition: "opacity 240ms ease" }
        : undefined}
      onLoad={() => { markDecoded(props.src); setLoaded(true); }}
      onError={() => {
        if (attempt >= 2) {
          setFailed(true);
          return;
        }
        timerRef.current = window.setTimeout(
          () => setAttempt((a) => a + 1),
          700 * (attempt + 1),
        );
      }}
    />
  );
  if (!props.placeholderSrc || props.placeholderSrc === props.src) return img;
  return (
    <span className="relative block h-full w-full overflow-hidden">
      {showPlaceholder && (
        <img
          src={props.placeholderSrc}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          draggable={false}
          className={props.className}
          style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", filter: "blur(10px)", transform: "scale(1.04)" }}
        />
      )}
      {img}
    </span>
  );
}

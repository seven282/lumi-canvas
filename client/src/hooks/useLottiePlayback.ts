// Wires the pure Lottie playback policy (lib/lottie-playback.ts)
import { initialLottiePlayback, lottieIsPlaying, lottiePauseReason, reduceLottiePlayback } from "../lib/lottie-playback";
import { prefersReducedMotion } from "../lib/motion";
import { useCallback, useEffect, useReducer, useState } from "react";

export function useLottiePlayback() {
  const [state, dispatch] = useReducer(
    reduceLottiePlayback,
    undefined,
    () =>
      initialLottiePlayback(prefersReducedMotion(), typeof document === "undefined" || !document.hidden,),
  );
  const [host, setHost] = useState<HTMLElement | null>(null);

  // pause and manual play are handled by the state machine).
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    } catch {
      return;
    }
    const onChange = () =>
      dispatch({ type: "reduced-motion", value: mq.matches });
    onChange();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    // Older WebViews only have the deprecated listener pair.
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    const onChange = () =>
      dispatch({ type: "page-visible", value: !document.hidden });
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  // behaviour).
  useEffect(() => {
    if (!host || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          dispatch({ type: "in-view", value: entry.isIntersecting });
        }
      },
      { threshold: 0 },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, [host]);

  const toggle = useCallback(() => dispatch({ type: "toggle" }), []);
  return { playing: lottieIsPlaying(state), pauseReason: lottiePauseReason(state), toggle, observeRef: setHost };
}

// Wires the pure Lottie playback policy (lib/lottie-playback.ts)
// to the live browser signals: prefers-reduced-motion changes,
// page visibility, and whether the preview element is on screen
// (IntersectionObserver — canvas pan/zoom moves cards through the
// viewport, and the observer tracks transformed geometry).
// Used by the canvas Lottie card and the inspector Lottie preview;
// the existing play/pause button stays the only control.
import {
initialLottiePlayback,
lottieIsPlaying,
lottiePauseReason,
reduceLottiePlayback,
} from "../lib/lottie-playback";
import { prefersReducedMotion } from "../lib/motion";
import { useCallback, useEffect, useReducer, useState } from "react";

export function useLottiePlayback() {
  const [state, dispatch] = useReducer(
    reduceLottiePlayback,
    undefined,
    () =>
      initialLottiePlayback(
        prefersReducedMotion(),
        typeof document === "undefined" || !document.hidden,
      ),
  );
  const [host, setHost] = useState<HTMLElement | null>(null);

  // System reduced-motion setting, live: turning it on stops the
  // animation, turning it off resumes autoplay (manual pause and
  // manual play are handled by the state machine).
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

  // Background tab / app switch: pause, resume on return unless
  // the user paused manually.
  useEffect(() => {
    const onChange = () =>
      dispatch({ type: "page-visible", value: !document.hidden });
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  // Off-screen (panned/zoomed away or scrolled out of the panel):
  // pause so unseen Lotties do not burn frames; resume on return
  // unless manually paused. Without IntersectionObserver the
  // element counts as in view (previous behaviour).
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

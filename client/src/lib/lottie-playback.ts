// Lottie playback policy: one pure state machine decides
// whether a Lottie card / preview moves (card and inspector
// preview identical, unit-testable without a DOM). Rules:
// - Autoplay only without reduced motion, on screen, foreground.
// - Play overrides reduced motion, still pauses off-screen /
//   background and resumes on return.
// - Pause is sticky: view/foreground/reduced-motion changes
//   never restart it.
// - Reduced motion ON stops even manual play and drops the
//   override to auto (OFF resumes autoplay); ON while manually
//   paused keeps the manual pause.

export type LottieIntent = "auto" | "play" | "pause";

export interface LottiePlaybackState {
  intent: LottieIntent;
  reducedMotion: boolean;
  inView: boolean;
  pageVisible: boolean;
}

export type LottiePlaybackEvent =
  | { type: "toggle" }
  | { type: "reduced-motion"; value: boolean }
  | { type: "in-view"; value: boolean }
  | { type: "page-visible"; value: boolean };

export function initialLottiePlayback(
  reducedMotion: boolean,
  pageVisible = true,
): LottiePlaybackState {
  return { intent: "auto", reducedMotion, inView: true, pageVisible };
}

/** Whether the animation should be moving right now. */
export function lottieIsPlaying(state: LottiePlaybackState): boolean {
  if (state.intent === "pause") return false;
  if (!state.inView || !state.pageVisible) return false;
  if (state.intent === "play") return true;
  return !state.reducedMotion;
}

export type LottiePauseReason =
  | "manual"
  | "reduced-motion"
  | "offscreen"
  | "hidden";

/** Why it is stopped (null while playing); manual pause wins over
 *  the automatic reasons so callers never "resume" over the user. */
export function lottiePauseReason(
  state: LottiePlaybackState,
): LottiePauseReason | null {
  if (lottieIsPlaying(state)) return null;
  if (state.intent === "pause") return "manual";
  if (!state.pageVisible) return "hidden";
  if (!state.inView) return "offscreen";
  return "reduced-motion";
}

export function reduceLottiePlayback(
  state: LottiePlaybackState,
  event: LottiePlaybackEvent,
): LottiePlaybackState {
  switch (event.type) {
    case "toggle":
      return { ...state, intent: lottieIsPlaying(state) ? "pause" : "play" };
    case "reduced-motion": {
      if (event.value === state.reducedMotion) return state;
      return {
        ...state,
        reducedMotion: event.value,
        // A fresh reduced-motion request outranks an earlier manual
        // play; dropping to auto lets autoplay resume when the
        // setting is turned back off. Manual pause stays manual.
        intent:
          event.value && state.intent === "play" ? "auto" : state.intent,
      };
    }
    case "in-view":
      return event.value === state.inView
        ? state
        : { ...state, inView: event.value };
    case "page-visible":
      return event.value === state.pageVisible
        ? state
        : { ...state, pageVisible: event.value };
  }
}

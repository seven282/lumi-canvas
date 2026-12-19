// Lottie playback policy (v1.4.2): one pure state machine decides
// whether a Lottie card / preview actually moves, so the canvas
// card and the inspector preview behave identically and the rules
// are unit-testable without a DOM.
//
// Rules (dotLottie / platform guidance, no new UI entry points —
// the existing play/pause button is the only control):
// - Autoplay only when the system does not ask for reduced motion,
//   the card is on screen, and the page is in the foreground.
// - Pressing play is an explicit choice: it overrides reduced
//   motion (the animation the user asked for plays), but it still
//   pauses off-screen / in the background and resumes on return.
// - Pressing pause is sticky: returning to view, foregrounding the
//   page, or toggling reduced motion never restarts it.
// - Turning reduced motion ON stops even a manually started
//   animation and drops the manual override back to auto, so
//   turning it OFF resumes autoplay; turning it ON while manually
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

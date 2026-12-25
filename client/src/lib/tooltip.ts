// Unified tooltips: 450ms hover delay, instant on focus,
import { browserStorage } from "./compat";
import { isComposingKey } from "./keyboard-yield";

export const TOOLTIP_DELAY_MS = 450;
export const TOOLTIP_LONG_PRESS_MS = 500;
const TOOLTIP_PREF_KEY = "canvas-show-tooltips";

let enabled = true;
let installed = false;
// Review17 #582: module flag, not a dataset read per pointermove.
let tipsSuppressed = false;

export function readTooltipPref(
  storage: Pick<Storage, "getItem"> | null | undefined,
): boolean {
  try {
    return storage?.getItem(TOOLTIP_PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeTooltipPref(
  storage: Pick<Storage, "setItem"> | null | undefined,
  next: boolean,
): void {
  try {
    storage?.setItem(TOOLTIP_PREF_KEY, next ? "on" : "off");
  } catch {
    /* storage unavailable: preference lasts this session */
  }
}

/** Hover tips: mouse/pen only, and only when the preference is on.
 *  Keyboard-focus tips ignore the preference (a11y). */
export function shouldShowHoverTooltip(input: {
  enabled: boolean;
  pointerType: string;
}): boolean {
  return input.enabled && input.pointerType !== "touch";
}

/** Long-press tips: touch/pen only, preference respected. */
export function shouldShowLongPressTooltip(input: {
  enabled: boolean;
  pointerType: string;
}): boolean {
  return input.enabled && input.pointerType === "touch";
}

export function tooltipsEnabled(): boolean {
  return enabled;
}

export function setTooltipsEnabled(next: boolean): void {
  enabled = next;
  writeTooltipPref(browserStorage(), next);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.tooltips = next ? "on" : "off";
    if (!next) hideTip();
  }
}

let tipEl: HTMLDivElement | null = null;
let showTimer: number | null = null;
let currentTarget: HTMLElement | null = null;

function ensureTip(): HTMLDivElement {
  if (tipEl) return tipEl;
  const el = document.createElement("div");
  el.className = "app-tooltip";
  el.id = "app-tooltip";
  el.setAttribute("role", "tooltip");
  el.style.display = "none";
  document.body.appendChild(el);
  tipEl = el;
  return el;
}

function hideTip(): void {
  if (showTimer != null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }
  if (currentTarget) {
    const described = currentTarget.getAttribute("aria-describedby");
    if (described) {
      const rest = described.split(/\s+/).filter((id) => id && id !== "app-tooltip");
      if (rest.length) currentTarget.setAttribute("aria-describedby", rest.join(" "));
      else currentTarget.removeAttribute("aria-describedby");
    }
  }
  currentTarget = null;
  if (tipEl) tipEl.style.display = "none";
}

function placeTip(target: HTMLElement, text: string): void {
  const el = ensureTip();
  el.textContent = text;
  const described = target.getAttribute("aria-describedby");
  if (!described?.split(/\s+/).includes("app-tooltip")) {
    target.setAttribute("aria-describedby",
      described ? `${described} app-tooltip` : "app-tooltip");
  }
  el.style.display = "block";
  const rect = target.getBoundingClientRect();
  const tipRect = el.getBoundingClientRect();
  const margin = 8;
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - tipRect.width - margin),);
  // Above by default; below when there is no room (top bar buttons).
  let top = rect.top - tipRect.height - margin;
  if (top < margin) top = rect.bottom + margin;
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

/** Tooltip text: title if present (stashed), else nothing. */
function tooltipTextOf(el: HTMLElement): string {
  return el.dataset.tooltipText ?? el.getAttribute("title") ?? "";
}

function takeOverTitle(el: HTMLElement): string {
  const title = el.getAttribute("title");
  if (title) {
    el.dataset.tooltipText = title;
    el.removeAttribute("title");
  }
  return tooltipTextOf(el);
}

function scheduleTip(target: HTMLElement, delay: number): void {
  const text = takeOverTitle(target);
  if (!text) return;
  if (showTimer != null) window.clearTimeout(showTimer);
  currentTarget = target;
  showTimer = window.setTimeout(() => {
    showTimer = null;
    if (currentTarget === target && document.contains(target)) {
      placeTip(target, text);
    }
  }, delay);
}

function targetOf(event: Event): HTMLElement | null {
  const node = event.target;
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>("[title],[data-tooltip-text]");
  return el;
}

/** Install once at app start. Safe on old WebViews: plain DOM APIs, no new CSS features in the critical path. */
export function installTooltips(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  enabled = readTooltipPref(browserStorage());
  document.documentElement.dataset.tooltips = enabled ? "on" : "off";

  document.addEventListener(
    "pointerover",
    (event) => {
      if (
        !shouldShowHoverTooltip({ enabled, pointerType: event.pointerType })
      ) {
        return;
      }
      const target = targetOf(event);
      if (!target || target === currentTarget) return;
      scheduleTip(target, TOOLTIP_DELAY_MS);
    },
    true,
  );
  document.addEventListener(
    "pointerout",
    (event) => {
      const target = targetOf(event);
      if (target && target === currentTarget) hideTip();
    },
    true,
  );
  document.addEventListener(
    "focusin",
    (event) => {
      const target = targetOf(event);
      if (!target) return;
      // Keyboard focus only: mouse focus already had the hover path.
      let focusVisible = false;
      try {
        focusVisible = target.matches(":focus-visible");
      } catch {
        focusVisible = true;
      }
      if (focusVisible) scheduleTip(target, 0);
    },
    true,
  );
  document.addEventListener(
    "focusout",
    (event) => {
      const target = targetOf(event);
      if (target && target === currentTarget) hideTip();
    },
    true,
  );
  // Press/scroll dismisses; touch hold SHOWS the tip (no hover on touch).
  let longPressTimer: number | null = null;
  let longPressTarget: HTMLElement | null = null;
  let longPressFired = false;
  let pressX = 0;
  let pressY = 0;
  const cancelLongPress = () => {
    if (longPressTimer != null) window.clearTimeout(longPressTimer);
    longPressTimer = null;
    longPressTarget = null;
  };
  document.addEventListener(
    "pointerdown",
    (event) => {
      hideTip();
      longPressFired = false;
      if (
        !shouldShowLongPressTooltip({ enabled, pointerType: event.pointerType })
      ) {
        return;
      }
      const target = targetOf(event);
      if (!target || !tooltipTextOf(target)) return;
      longPressTarget = target;
      pressX = event.clientX;
      pressY = event.clientY;
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (longPressTarget === target && document.contains(target)) {
          longPressFired = true;
          currentTarget = target;
          placeTip(target, takeOverTitle(target));
        }
      }, TOOLTIP_LONG_PRESS_MS);
    },
    true,
  );
  // Review17 #582: ONE pointermove listener, early-out when
  // neither long-press nor Escape-suppression is active, so
  // canvas pan / card drag frames pay ~nothing here.
  document.addEventListener(
    "pointermove",
    (event) => {
      if (!longPressTarget && !tipsSuppressed) return;
      if (tipsSuppressed) {
        tipsSuppressed = false;
        delete document.documentElement.dataset.tipsSuppressed;
      }
      if (
        longPressTarget &&
        Math.hypot(event.clientX - pressX, event.clientY - pressY) > 10
      ) {
        cancelLongPress();
      }
    },
    true,
  );
  document.addEventListener("pointerup", cancelLongPress, true);
  document.addEventListener("pointercancel", cancelLongPress, true);
  // The release click after a fired long-press must not trigger the button the user was only reading about.
  document.addEventListener(
    "click",
    (event) => {
      if (longPressFired) {
        longPressFired = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
  document.addEventListener("scroll", hideTip, true);
  window.addEventListener("resize", hideTip);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || isComposingKey(event)) return;
    hideTip();
    tipsSuppressed = true;
    document.documentElement.dataset.tipsSuppressed = "1";
  }, true);
}

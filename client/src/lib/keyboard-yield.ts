// See shouldYieldNativeKey below.

/* ---- Native-key yield (v1.6.8, code-review P0) ---
 * Tab / Space / Enter / arrows belong to the focused control
 * first (iOS/HIG + WCAG keyboard contract): a focused button
 * activates with Space/Enter, Tab moves focus through chrome,
 * arrows move inside menus/sliders. The canvas only claims
 * these keys when focus is on the canvas itself (body / card),
 * and never while a dialog/menu/panel overlay is open — before
 * this, Tab cycled cards even inside dialogs (fighting the
 * dialog focus trap) and Space/Enter on a focused toolbar
 * button panned the canvas / opened the inspector instead of
 * pressing the button. Pure decision logic; the hook gathers
 * the target facts from the DOM. */

/* ---- IME composition (v1.7.11) ---
 * While an IME composition is active the key belongs to the
 * candidate window, never to a canvas/dialog shortcut: Enter
 * confirms the candidate, Escape cancels the composition,
 * arrows page candidates. Older Android WebViews report
 * keyCode 229 without isComposing, so both signals count. */
export function isComposingKey(
  e: { isComposing?: boolean; keyCode?: number } | null | undefined,
): boolean {
  return e?.isComposing === true || e?.keyCode === 229;
}

export interface KeyTargetInfo {
  tagName?: string;
  role?: string | null;
  isContentEditable?: boolean;
  inDialog?: boolean;
  inMenu?: boolean;
  isCard?: boolean;
}

const INTERACTIVE_TAGS = new Set(["BUTTON", "A", "INPUT", "TEXTAREA", "SELECT", "SUMMARY",]);
const INTERACTIVE_ROLES = new Set([
  "button", "link", "menuitem", "menuitemcheckbox", "menuitemradio",
  "tab", "checkbox", "radio", "switch", "slider", "spinbutton",
  "listbox", "option", "combobox", "textbox", "searchbox",
]);

function isTypingTarget(info: KeyTargetInfo): boolean {
  return (
    info.isContentEditable === true ||
    info.tagName === "INPUT" ||
    info.tagName === "TEXTAREA" ||
    info.tagName === "SELECT"
  );
}

export function isInteractiveTarget(info: KeyTargetInfo): boolean {
  if (info.isContentEditable) return true;
  if (info.tagName && INTERACTIVE_TAGS.has(info.tagName)) return true;
  return info.role != null && INTERACTIVE_ROLES.has(info.role);
}

/** True when the canvas must NOT claim this key: native focus / activation / menu / dialog behaviour wins.
 *  `overlayOpen` covers panels & menus whose focus may still sit on body. */
export function shouldYieldNativeKey(
  key: string,
  info: KeyTargetInfo,
  overlayOpen: boolean,
): boolean {
  if (isTypingTarget(info)) return true;
  const nativeKey =
    key === "Tab" || key === " " || key === "Enter" ||
    key.startsWith("Arrow") || key === "Home" || key === "End";
  if (!nativeKey) return false;
  if (info.inDialog || info.inMenu) return true;
  if (overlayOpen && (key === "Tab" || key === " " || key === "Enter")) {
    return true;
  }
  if (!isInteractiveTarget(info)) return false;
  // moves on to the next focusable element natively.
  if (info.isCard && key.startsWith("Arrow")) return false;
  return true;
}

/* ---- F6 focus zones (review 147) ---
 * Tab from canvas focus cycles cards, so chrome (top bar / left
 * rail) was unreachable by keyboard alone. F6 / Shift+F6 rotates
 * focus between the zones that are actually mounted; once focus
 * lands on a chrome button, Tab walks it natively (yield rule
 * above). Pure zone math here; the hook does the DOM focusing. */
export type FocusZone = "topbar" | "rail" | "canvas";
const FOCUS_ZONES: readonly FocusZone[] = ["topbar", "rail", "canvas"];

/** Next mounted zone after `current` (canvas when focus is nowhere in chrome), wrapping; Shift reverses. */
export function nextFocusZone(
  available: readonly FocusZone[],
  current: FocusZone | null,
  backwards: boolean,
): FocusZone | null {
  const zones = FOCUS_ZONES.filter((z) => available.includes(z));
  if (zones.length === 0) return null;
  const idx = current == null ? zones.indexOf("canvas") : zones.indexOf(current);
  if (idx < 0) return backwards ? (zones[zones.length - 1] ?? null) : (zones[0] ?? null);
  const delta = backwards ? -1 : 1;
  return zones[(idx + delta + zones.length) % zones.length] ?? null;
}

// visual-viewport changes must never leave that root scrolled, or the top bar/rail/bottom chrome drift as one
// shifted frame. The guard also publishes --kb-inset (v1.6.97): the layout-viewport bottom strip the soft
// keyboard (or other visual-viewport shrink) currently covers, so bottom-anchored chrome can sit on the
// visible bottom instead of under the keyboard. Desktop/no-keyboard inset is 0, preserving v1.6.83 alignment.

import { keyboardInsetPx } from "./visual-viewport";

export interface ShellRect {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface ScrollBox {
  scrollTop: number;
  scrollLeft: number;
}

interface ShellDocument {
  documentElement: ScrollBox;
  body: ScrollBox | null;
  querySelector: (selector: string) => ScrollBox | null;
}

interface ShellWindow {
  scrollX: number;
  scrollY: number;
  scrollTo: (x: number, y: number) => void;
}

const ROOT_SELECTORS = [
  "[data-generated-space-root]",
  ".hatch-space-root[data-hatch-space-root]",
] as const;

/** Reset only the document/host roots; panel and rail scrolling are user-owned regions and stay untouched. Returns
 *  how many root offsets were actually corrected. */
export function resetShellScroll(
  doc: ShellDocument = document,
  win: ShellWindow = window,
): number {
  let corrected = 0;
  const boxes: (ScrollBox | null)[] = [
    doc.documentElement,
    doc.body,
    ...ROOT_SELECTORS.map((selector) => doc.querySelector(selector)),
  ];
  for (const box of boxes) {
    if (!box || (box.scrollTop === 0 && box.scrollLeft === 0)) continue;
    box.scrollTop = 0;
    box.scrollLeft = 0;
    corrected += 1;
  }
  if (win.scrollX !== 0 || win.scrollY !== 0) {
    win.scrollTo(0, 0);
    corrected += 1;
  }
  return corrected;
}

function publishKeyboardInset(): void {
  const inset = keyboardInsetPx(window.innerHeight, window.visualViewport);
  document.documentElement.style?.setProperty("--kb-inset", `${inset}px`);
}

function isShellScrollTarget(target: EventTarget | null): boolean {
  if (target === document || target === window) return true;
  if (!(target instanceof Element)) return false;
  return ROOT_SELECTORS.some((selector) => target.matches(selector)) ||
    target === document.documentElement || target === document.body;
}

function repairChromeGeometry(): void {
  const shell = document.querySelector<HTMLElement>(".app-shell");
  const top = document.querySelector<HTMLElement>("header.chrome-top");
  const rail = document.querySelector<HTMLElement>('nav[aria-label="添加卡片"]',);
  const railFirst = rail?.querySelector<HTMLElement>("button");
  const bottom = document.querySelector<HTMLElement>(".chrome-zoom");
  if (!shell || !top || !rail || !railFirst || !bottom) return;
  const shellRect = shell.getBoundingClientRect();
  const topRect = top.getBoundingClientRect();
  if (shellRect.width === 0 || topRect.width === 0) return;
  const edge = Number.parseFloat(getComputedStyle(shell).getPropertyValue("--chrome-edge"),) || 12;
  const issues = chromeGeometryIssues({
    shell: shellRect,
    top: topRect,
    railFirst: railFirst.getBoundingClientRect(),
    bottom: bottom.getBoundingClientRect(),
    edge,
  });
  if (issues.length > 0) {
    resetShellScroll();
    rail.scrollTop = 0;
  }
}

/** Install the root-scroll guard for the app lifetime. The
 *  returned cleanup exists for tests and future shell remounts. */
export function installShellScrollGuard(): () => void {
  let frame = 0;
  const resetSoon = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { frame = 0; publishKeyboardInset(); resetShellScroll(); repairChromeGeometry(); });
  };
  const onScroll = (event: Event) => {
    if (isShellScrollTarget(event.target)) resetShellScroll();
  };
  document.addEventListener("scroll", onScroll, true);
  document.addEventListener("focusin", resetSoon, true);
  document.addEventListener("focusout", resetSoon, true);
  window.addEventListener("resize", resetSoon);
  window.addEventListener("orientationchange", resetSoon);
  window.visualViewport?.addEventListener("resize", resetSoon);
  window.visualViewport?.addEventListener("scroll", resetSoon);
  resetSoon();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("focusin", resetSoon, true);
    document.removeEventListener("focusout", resetSoon, true);
    document.documentElement.style?.removeProperty("--kb-inset");
    window.removeEventListener("resize", resetSoon);
    window.removeEventListener("orientationchange", resetSoon);
    window.visualViewport?.removeEventListener("resize", resetSoon);
    window.visualViewport?.removeEventListener("scroll", resetSoon);
  };
}

/** Geometry contract used by regression tests and device checks: top chrome starts at the shell edge, the rail's
 *  first tool is fully inside, and bottom chrome ends at the shell edge. */
export function chromeGeometryIssues(input: {
  shell: ShellRect;
  top: ShellRect;
  railFirst: ShellRect;
  bottom: ShellRect;
  edge: number;
  tolerance?: number;
}): string[] {
  const tolerance = input.tolerance ?? 1;
  const issues: string[] = [];
  if (Math.abs(input.top.top - input.shell.top) > tolerance) {
    issues.push("top chrome is not anchored to the shell top");
  }
  if (input.railFirst.top < input.shell.top + input.edge - tolerance ||
      input.railFirst.bottom > input.shell.bottom - input.edge + tolerance ||
      input.railFirst.left < input.shell.left - tolerance ||
      input.railFirst.right > input.shell.right + tolerance) {
    issues.push("first rail tool is outside the shell");
  }
  if (Math.abs(input.shell.bottom - input.bottom.bottom - input.edge) >
      tolerance) {
    issues.push("bottom chrome is not anchored to the shell bottom");
  }
  return issues;
}

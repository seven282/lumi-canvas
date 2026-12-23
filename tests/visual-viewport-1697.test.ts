// v1.6.97 soft keyboard / visualViewport visible rect.
// Audit found the guard only reset root scroll: bottom-anchored
// AI sheet, bottom bars, phone sheets and dialogs had no
// keyboard inset, so a visual-viewport-only shrink (layout
// viewport unchanged) left them under the keyboard.
import { describe, expect, test } from "bun:test";
import { installShellScrollGuard } from "../client/src/lib/shell-layout";
import { keyboardInsetPx } from "../client/src/lib/visual-viewport";
import { read } from "./source-read";

describe("keyboardInsetPx (v1.6.97)", () => {
  test("keyboard open: covered strip is innerHeight - visible bottom", () => {
    expect(keyboardInsetPx(800, { height: 500, offsetTop: 0 })).toBe(300);
    expect(keyboardInsetPx(800, { height: 500.4, offsetTop: 0 })).toBe(300);
  });

  test("keyboard closed / desktop: inset 0, v1.6.83 alignment kept", () => {
    expect(keyboardInsetPx(800, { height: 800, offsetTop: 0 })).toBe(0);
    expect(keyboardInsetPx(1080, { height: 1080, offsetTop: 0, scale: 1 }))
      .toBe(0);
    // URL bar hidden: visible rect taller than layout -> no lift.
    expect(keyboardInsetPx(800, { height: 840, offsetTop: 0 })).toBe(0);
    // Sub-2px residue is rounding, not a keyboard.
    expect(keyboardInsetPx(800, { height: 799, offsetTop: 0 })).toBe(0);
  });

  test("offsetTop counts toward the visible bottom", () => {
    // Visual rect scrolled down inside the layout viewport:
    // bottom edge at 120 + 500 = 620, covered strip 180.
    expect(keyboardInsetPx(800, { height: 500, offsetTop: 120 })).toBe(180);
    expect(keyboardInsetPx(800, { height: 500, offsetTop: -40 })).toBe(300);
    expect(keyboardInsetPx(800, { height: 500 })).toBe(300);
    expect(keyboardInsetPx(800, { height: 500, offsetTop: Number.NaN }))
      .toBe(300);
  });

  test("no visualViewport / bogus geometry falls back to 0", () => {
    expect(keyboardInsetPx(800, undefined)).toBe(0);
    expect(keyboardInsetPx(800, null)).toBe(0);
    expect(keyboardInsetPx(800, { height: Number.NaN })).toBe(0);
    expect(keyboardInsetPx(800, { height: 0 })).toBe(0);
    expect(keyboardInsetPx(0, { height: 500 })).toBe(0);
    expect(keyboardInsetPx(Number.NaN, { height: 500 })).toBe(0);
  });

  test("pinch-zoom scale is not a keyboard; inset is capped", () => {
    expect(keyboardInsetPx(800, { height: 400, offsetTop: 0, scale: 2 }))
      .toBe(0);
    expect(keyboardInsetPx(800, { height: 400, offsetTop: 0, scale: 1.005 }))
      .toBe(400);
    expect(keyboardInsetPx(800, { height: 40, offsetTop: 0 })).toBe(640);
  });
});

describe("guard publishes --kb-inset (v1.6.97)", () => {
  test("open -> inset, close -> 0, cleanup removes var + listeners", () => {
    const vars = new Map<string, string>();
    const docListeners = new Map<string, () => void>();
    const winListeners = new Map<string, () => void>();
    const vvListeners = new Map<string, () => void>();
    const visual = {
      height: 800,
      offsetTop: 0,
      scale: 1,
      addEventListener: (n: string, fn: () => void) => vvListeners.set(n, fn),
      removeEventListener: (n: string) => vvListeners.delete(n),
    };
    const doc = {
      documentElement: {
        scrollTop: 0,
        scrollLeft: 0,
        style: {
          setProperty: (k: string, v: string) => vars.set(k, v),
          removeProperty: (k: string) => vars.delete(k),
        },
      },
      body: { scrollTop: 0, scrollLeft: 0 },
      querySelector: () => null,
      addEventListener: (n: string, fn: () => void) => docListeners.set(n, fn),
      removeEventListener: (n: string) => docListeners.delete(n),
    };
    const win = {
      scrollX: 0,
      scrollY: 0,
      innerHeight: 800,
      scrollTo: () => undefined,
      addEventListener: (n: string, fn: () => void) => winListeners.set(n, fn),
      removeEventListener: (n: string) => winListeners.delete(n),
      visualViewport: visual,
    };
    const saved = new Map<string, PropertyDescriptor | undefined>();
    const globals: Record<string, unknown> = {
      document: doc,
      window: win,
      Element: class {},
      getComputedStyle: () => ({ getPropertyValue: () => "16px" }),
      requestAnimationFrame: (cb: FrameRequestCallback) => { cb(0); return 1; },
      cancelAnimationFrame: () => undefined,
    };
    for (const [name, value] of Object.entries(globals)) {
      saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
      Object.defineProperty(globalThis, name, {
        value, configurable: true, writable: true,
      });
    }
    try {
      const cleanup = installShellScrollGuard();
      expect(vars.get("--kb-inset")).toBe("0px");
      // Keyboard opens: visual viewport shrinks, layout does not.
      visual.height = 470;
      vvListeners.get("resize")?.();
      expect(vars.get("--kb-inset")).toBe("330px");
      // Burst of resize/scroll events coalesces through rAF and
      // republishes the latest rect (keyboard animation frames).
      visual.height = 460;
      vvListeners.get("resize")?.();
      vvListeners.get("scroll")?.();
      winListeners.get("resize")?.();
      expect(vars.get("--kb-inset")).toBe("340px");
      // Keyboard closes.
      visual.height = 800;
      docListeners.get("focusout")?.();
      expect(vars.get("--kb-inset")).toBe("0px");
      cleanup();
      expect(vars.has("--kb-inset")).toBe(false);
      expect(docListeners.size).toBe(0);
      expect(winListeners.size).toBe(0);
      expect(vvListeners.size).toBe(0);
    } finally {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  test("old WebView without visualViewport: guard still installs", () => {
    const vars = new Map<string, string>();
    const doc = {
      documentElement: {
        scrollTop: 0,
        scrollLeft: 0,
        style: {
          setProperty: (k: string, v: string) => vars.set(k, v),
          removeProperty: (k: string) => vars.delete(k),
        },
      },
      body: null,
      querySelector: () => null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    const win = {
      scrollX: 0,
      scrollY: 0,
      innerHeight: 640,
      scrollTo: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      visualViewport: undefined,
    };
    const saved = new Map<string, PropertyDescriptor | undefined>();
    const globals: Record<string, unknown> = {
      document: doc,
      window: win,
      Element: class {},
      getComputedStyle: () => ({ getPropertyValue: () => "16px" }),
      requestAnimationFrame: (cb: FrameRequestCallback) => { cb(0); return 1; },
      cancelAnimationFrame: () => undefined,
    };
    for (const [name, value] of Object.entries(globals)) {
      saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
      Object.defineProperty(globalThis, name, {
        value, configurable: true, writable: true,
      });
    }
    try {
      const cleanup = installShellScrollGuard();
      expect(vars.get("--kb-inset")).toBe("0px");
      cleanup();
      expect(vars.has("--kb-inset")).toBe(false);
    } finally {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });
});

describe("bottom chrome consumes --kb-inset (v1.6.97)", () => {
  test("AI sheet, bottom bars, sheets, dialogs lift by the inset", () => {
    const chrome = read("client/src/styles/chrome.css");
    const utils = read("client/src/styles/components-utilities.css");
    const sheet = read("client/src/hooks/useAiSheet.ts");
    const required: [string, string][] = [
      [chrome, ".chrome-bottom-left { bottom: calc(var(--chrome-edge) + var(--kb-inset, 0px));"],
      [chrome, ".chrome-bottom-right { bottom: calc(var(--chrome-edge) + var(--kb-inset, 0px));"],
      [chrome, ".chrome-minimap { bottom: calc(var(--chrome-minimap-bottom) + var(--kb-inset, 0px));"],
      [chrome, ".chrome-search { bottom: calc(var(--chrome-search-bottom) + var(--kb-inset, 0px));"],
      [chrome, ".ai-sheet { left: 0; right: 0; bottom: var(--kb-inset, 0px);"],
      [chrome, "height: min(var(--ai-sheet-h, 62%), calc(100% - var(--kb-inset, 0px)));"],
      [chrome, ".chrome-side-panel { bottom: var(--kb-inset, 0px); }"],
      [chrome, ".dialog-backdrop { padding-bottom: var(--kb-inset, 0px); }"],
      [chrome, "100dvh - var(--header-height, 0px)"],
      [sheet, "keyboardInsetPx(window.innerHeight, window.visualViewport)"],
      ...["xs", "sm", "md", "lg", "xl"].map((n): [string, string] =>
        [utils, `max-height: min(var(--sheet-h-${n}), calc(100% - var(--kb-inset, 0px)));`]),
    ];
    const missing = required.filter(([src, sub]) => !src.includes(sub))
      .map(([, sub]) => sub);
    expect(missing).toEqual([]);
  });
});

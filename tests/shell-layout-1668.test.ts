// v1.6.68 shell geometry: the reported frame had the top bar
// above the viewport, the rail's first tools clipped, and the
// bottom chrome floating far above the bottom. The fix anchors
// the shell inside the host root and resets root scroll after
// focus/dialog/visual-viewport changes.
import { describe, expect, test } from "bun:test";
import {
  chromeGeometryIssues, installShellScrollGuard, resetShellScroll,
} from "../client/src/lib/shell-layout";
import { read } from "./source-read";

describe("shell scroll guard (v1.6.68)", () => {
  test("timeline/export/AI focus offsets reset every host root", () => {
    for (const offset of [72, 148, 220]) {
      const boxes = new Map([
        ["[data-generated-space-root]", { scrollTop: offset, scrollLeft: 3 }],
        [".hatch-space-root[data-hatch-space-root]",
          { scrollTop: offset, scrollLeft: 0 }],
      ]);
      const doc = {
        documentElement: { scrollTop: offset, scrollLeft: 0 },
        body: { scrollTop: offset, scrollLeft: 2 },
        querySelector: (selector: string) => boxes.get(selector) ?? null,
      };
      const win = {
        scrollX: 4,
        scrollY: offset,
        scrollTo(x: number, y: number) {
          this.scrollX = x;
          this.scrollY = y;
        },
      };
      expect(resetShellScroll(doc, win)).toBe(5);
      expect(doc.documentElement).toEqual({ scrollTop: 0, scrollLeft: 0 });
      expect(doc.body).toEqual({ scrollTop: 0, scrollLeft: 0 });
      expect([...boxes.values()]).toEqual([
        { scrollTop: 0, scrollLeft: 0 },
        { scrollTop: 0, scrollLeft: 0 },
      ]);
      expect(win).toMatchObject({ scrollX: 0, scrollY: 0 });
      // A second pass is a no-op, so the scroll listener cannot loop.
      expect(resetShellScroll(doc, win)).toBe(0);
    }
  });

  test("installed guard repairs focus, scroll and resize shifts", () => {
    class FakeElement {
      scrollTop = 0;
      scrollLeft = 0;
      constructor(
        private selectors: string[],
        private rect: { top: number; right: number; bottom: number; left: number; width: number },
        private child: FakeElement | null = null,
      ) {}
      matches(selector: string) { return this.selectors.includes(selector); }
      querySelector() { return this.child; }
      getBoundingClientRect() { return this.rect; }
    }
    const rect = (top: number, bottom: number, left = 0, right = 1280) =>
      ({ top, right, bottom, left, width: right - left });
    const generated = new FakeElement(
      ["[data-generated-space-root]"], rect(0, 800));
    const hatch = new FakeElement(
      [".hatch-space-root[data-hatch-space-root]"], rect(0, 800));
    const shell = new FakeElement([], rect(0, 800));
    const top = new FakeElement([], rect(-148, -96));
    const railFirst = new FakeElement([], rect(-68, -32, 16, 52));
    const rail = new FakeElement([], rect(-72, 500, 16, 60), railFirst);
    rail.scrollTop = 180;
    const bottom = new FakeElement([], rect(600, 636, 16, 420));
    const bySelector = new Map<string, FakeElement>([
      ["[data-generated-space-root]", generated],
      [".hatch-space-root[data-hatch-space-root]", hatch],
      [".app-shell", shell],
      ["header.chrome-top", top],
      ['nav[aria-label="添加卡片"]', rail],
      [".chrome-zoom", bottom],
    ]);
    const listeners = new Map<string, (event: Event) => void>();
    const viewportListeners = new Map<string, () => void>();
    const doc = {
      documentElement: new FakeElement([], rect(0, 800)),
      body: new FakeElement([], rect(0, 800)),
      querySelector: (selector: string) => bySelector.get(selector) ?? null,
      addEventListener: (name: string, fn: (event: Event) => void) =>
        listeners.set(name, fn),
      removeEventListener: (name: string) => listeners.delete(name),
    };
    const win = {
      scrollX: 0,
      scrollY: 148,
      scrollTo(x: number, y: number) { this.scrollX = x; this.scrollY = y; },
      addEventListener: (name: string, fn: (event: Event) => void) =>
        listeners.set(name, fn),
      removeEventListener: (name: string) => listeners.delete(name),
      visualViewport: {
        addEventListener: (name: string, fn: () => void) =>
          viewportListeners.set(name, fn),
        removeEventListener: (name: string) => viewportListeners.delete(name),
      },
    };
    generated.scrollTop = 148;
    const saved = new Map<string, PropertyDescriptor | undefined>();
    const globals: Record<string, unknown> = {
      document: doc,
      window: win,
      Element: FakeElement,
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
      expect(generated.scrollTop).toBe(0);
      expect(win.scrollY).toBe(0);
      expect(rail.scrollTop).toBe(0);
      generated.scrollTop = 96;
      listeners.get("focusin")?.(new Event("focusin"));
      expect(generated.scrollTop).toBe(0);
      generated.scrollTop = 64;
      listeners.get("scroll")?.(
        { target: generated } as unknown as Event);
      expect(generated.scrollTop).toBe(0);
      generated.scrollTop = 32;
      viewportListeners.get("resize")?.();
      expect(generated.scrollTop).toBe(0);
      cleanup();
      expect(listeners.size).toBe(0);
      expect(viewportListeners.size).toBe(0);
    } finally {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  test("geometry contract catches the reported shifted frame", () => {
    const shell = { top: 0, right: 1280, bottom: 800, left: 0 };
    expect(chromeGeometryIssues({
      shell,
      top: { top: 0, right: 1280, bottom: 52, left: 0 },
      railFirst: { top: 80, right: 52, bottom: 116, left: 16 },
      bottom: { top: 748, right: 420, bottom: 784, left: 16 },
      edge: 16,
    })).toEqual([]);
    expect(chromeGeometryIssues({
      shell,
      top: { top: -148, right: 1280, bottom: -96, left: 0 },
      railFirst: { top: -68, right: 52, bottom: -32, left: 16 },
      bottom: { top: 600, right: 420, bottom: 636, left: 16 },
      edge: 16,
    })).toHaveLength(3);
  });
});

describe("shell anchoring contract (v1.6.68)", () => {
  test("app fills the padded host root and roots cannot scroll", () => {
    const base = read("client/src/styles/base.css");
    expect(base).toContain("html [data-generated-space-root] {");
    expect(base).toContain("html .hatch-space-root[data-hatch-space-root] {");
    expect(base).toContain("height: 100%;");
    expect(base).toContain("min-height: 0;");
    expect(base).toContain("max-height: 100%;");
    expect(base).toContain("overflow: hidden;");
    expect(base).toContain("overflow-anchor: none;");
    expect(base).toContain("scroll-margin: 0;");
    expect(base).toMatch(/\.app-shell \{\s+position: relative;/);
    expect(base).not.toContain(".app-shell { position: fixed");
    expect(base).not.toContain("height: 100dvh; }");
    const main = read("client/src/main.tsx");
    expect(main).toContain("installShellScrollGuard();");
    expect(main).not.toContain('position: "fixed"');
  });

  test("chrome slots share one token geometry", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const name of [
      "--chrome-edge", "--chrome-content-top", "--chrome-bottom-stack",
      "--chrome-minimap-bottom", "--chrome-timeline-bottom",
      "--chrome-viewport-h",
    ]) expect(tokens).toContain(name);
    const chrome = read("client/src/styles/chrome.css");
    for (const slot of [
      ".chrome-top", ".chrome-banner-stack", ".chrome-bottom-left",
      ".chrome-bottom-right", ".chrome-minimap", ".chrome-timeline",
      ".chrome-side-panel", ".tool-rail",
    ]) expect(chrome).toContain(slot);
    expect(chrome).toContain(
      "max-height: calc(100% - var(--chrome-content-top) - var(--chrome-bottom-stack));",
    );
    const slots: [string, string][] = [
      ["client/src/components/chrome/TopBar.tsx", "chrome-top"],
      ["client/src/components/chrome/LeftRail.tsx", "tool-rail"],
      ["client/src/components/chrome/CanvasBanners.tsx", "chrome-banner-stack"],
      ["client/src/components/chrome/ZoomBar.tsx", "chrome-bottom-left"],
      ["client/src/components/chrome/AiChatCapsule.tsx", "chrome-bottom-right"],
      ["client/src/components/panels/Minimap.tsx", "chrome-minimap"],
      ["client/src/components/panels/TimelinePanel.tsx", "chrome-timeline"],
      ["client/src/components/panels/AiChatComposer.tsx", "chrome-bottom-right"],
    ];
    for (const [file, slot] of slots) expect(read(file)).toContain(slot);
    const positioned = slots.map(([file]) => read(file)).join("\n");
    expect(positioned).not.toMatch(/bottom-safe-offset|pt-safe-offset/);
    expect(positioned).not.toMatch(/\btop-1[89]\b|\bsm:bottom-1[45689]\b/);
  });

  test("rail returns to the first tool on open and resize", () => {
    const rail = read("client/src/components/chrome/LeftRail.tsx");
    expect(rail).toContain("ref={railRef}");
    expect(rail).toContain("railRef.current.scrollTop = 0");
    expect(rail).toContain('window.addEventListener("resize", reset)');
    expect(rail).toContain("window.visualViewport?.addEventListener");
  });
});

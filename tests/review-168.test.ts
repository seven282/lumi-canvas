// v1.6.8 code-review fixes, pinned: keyboard native-key
// yield (P0), main-chrome 44px touch targets, one visible
// entry for layers/timeline, rail buttons on the unified
// IconButton, README badges not stale.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  isInteractiveTarget,
  shouldYieldNativeKey,
} from "../client/src/lib/keyboard-yield";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("keyboard: native keys belong to the focused control", () => {
  const body = { tagName: "BODY" };
  const button = { tagName: "BUTTON" };
  const card = { tagName: "DIV", role: "button", isCard: true };
  const menuItem = { tagName: "BUTTON", role: "menuitem", inMenu: true };
  const dialogBtn = { tagName: "BUTTON", inDialog: true };
  const slider = { tagName: "INPUT", role: "slider" };

  test("canvas focus: Tab/Space/Enter/arrows stay canvas keys", () => {
    for (const key of ["Tab", " ", "Enter", "ArrowLeft"]) {
      expect(shouldYieldNativeKey(key, body, false)).toBe(false);
    }
  });

  test("focused button: Space/Enter activate it, Tab moves focus", () => {
    for (const key of ["Tab", " ", "Enter"]) {
      expect(shouldYieldNativeKey(key, button, false)).toBe(true);
    }
  });

  test("dialog/menu focus: every native key yields (focus trap owns Tab)", () => {
    for (const key of ["Tab", " ", "Enter", "ArrowDown", "Home", "End"]) {
      expect(shouldYieldNativeKey(key, dialogBtn, true)).toBe(true);
      expect(shouldYieldNativeKey(key, menuItem, true)).toBe(true);
    }
  });

  test("overlay open with body focus: no card cycling behind it", () => {
    expect(shouldYieldNativeKey("Tab", body, true)).toBe(true);
    expect(shouldYieldNativeKey(" ", body, true)).toBe(true);
    expect(shouldYieldNativeKey("Enter", body, true)).toBe(true);
  });

  test("focused card: arrows nudge, Space/Enter are the card's own", () => {
    expect(shouldYieldNativeKey("ArrowRight", card, false)).toBe(false);
    expect(shouldYieldNativeKey(" ", card, false)).toBe(true);
    expect(shouldYieldNativeKey("Enter", card, false)).toBe(true);
    expect(shouldYieldNativeKey("Tab", card, false)).toBe(true);
  });

  test("typing and slider arrows always yield; tool keys unaffected", () => {
    expect(shouldYieldNativeKey("Tab", { tagName: "TEXTAREA" }, false)).toBe(true);
    expect(shouldYieldNativeKey("ArrowLeft", slider, false)).toBe(true);
    expect(shouldYieldNativeKey("v", button, false)).toBe(false);
    expect(isInteractiveTarget({ tagName: "A" })).toBe(true);
    expect(isInteractiveTarget(body)).toBe(false);
  });

  test("hook wires the yield into Space/Tab/Enter/arrows/Delete", () => {
    const hook = read("client/src/hooks/useKeyboardShortcuts.ts");
    expect(hook).toContain("shouldYieldNativeKey(e.key, keyInfo, overlayOpen)");
    expect(hook).toContain('e.code === "Space" && !typing && !yieldNative');
    expect(hook).toContain('e.key === "Tab" && !typing && !yieldNative');
    expect(hook).toContain('e.key === "Enter" && !typing && !yieldNative');
    expect(hook).toContain('e.key.startsWith("Arrow") && !yieldNative');
    expect(hook).toContain("!keyInfo.inDialog && !keyInfo.inMenu");
  });
});

describe("touch targets: main chrome reaches 44px on coarse pointers", () => {
  const css = read("client/src/styles/chrome.css");
  test("rail, plain icon, top bar and zoom capsule rules exist", () => {
    expect(css).toContain(".tool-rail-btn { width: var(--touch); height: var(--touch); }");
    expect(css).toContain(".ui-icon-plain { width: var(--touch); height: var(--touch); }");
    expect(css).toContain(".chrome-top button { min-height: var(--touch); }");
    expect(css).toContain(".chrome-zoom button");
    expect(css).toContain("min-height: var(--touch)");
  });
  test("containers carry the chrome classes", () => {
    expect(read("client/src/components/chrome/TopBar.tsx")).toContain("chrome-top");
    expect(read("client/src/components/chrome/ZoomBar.tsx")).toContain("chrome-zoom");
  });
});

describe("one visible entry: layers/timeline live in the zoom capsule", () => {
  test("more-tools menu no longer duplicates them", () => {
    const rail = read("client/src/components/chrome/LeftRail.tsx");
    expect(rail).not.toContain('aria-label="打开图层面板"');
    expect(rail).not.toContain('aria-label="打开时间线"');
    const zoom = read("client/src/components/chrome/ZoomBar.tsx");
    expect(zoom).toContain("打开图层面板");
    expect(zoom).toContain("打开时间线");
  });
});

describe("component adoption: rail + top bar on unified IconButton", () => {
  test("left rail has no raw buttons and no toolbarBtn string", () => {
    const rail = read("client/src/components/chrome/LeftRail.tsx");
    expect(rail).not.toContain("<button");
    expect(rail.match(/variant="rail"/g)?.length).toBe(12);
    expect(read("client/src/App.tsx")).not.toContain("toolbarBtn");
    expect(read("client/src/hooks/useCanvasDerived.ts")).not.toContain("toolbarBtn");
  });
  test("top bar asset/search/more use IconButton plain", () => {
    const top = read("client/src/components/chrome/TopBar.tsx") +
      read("client/src/components/chrome/TopBarActions.tsx");
    // v1.6.35: left capsule asset/history (2) + right capsule
    // undo/presentation/theme/search/export/more (6), all plain.
    expect(top.match(/variant="plain"/g)?.length).toBe(8);
  });
});

describe("README badges are not stale", () => {
  // Item 28: test-count/coverage badges drifted with no gate
  // to keep them fresh, so they were removed and check-version
  // now forbids their return. Only the version badge (gated
  // against VERSION above) remains.
  test("no ungated tests/coverage badges; version badge present", () => {
    const readme = read("README.md");
    expect(readme).not.toMatch(/badge\/(tests|coverage)-/);
    expect(readme).toMatch(/badge\/version-\d+\.\d+\.\d+-/);
    expect(read("scripts/check-version.mjs")).toContain("badge");
  });
});

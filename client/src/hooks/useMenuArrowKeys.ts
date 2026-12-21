// Global menu keyboard behaviour (v1.6.7 arrows + review 148
// focus management): one listener/observer for every role="menu"
// in the app instead of per-menu wiring.
// - ArrowUp/Down/Home/End move focus inside an open menu.
// - A menu opened from the keyboard focuses its first enabled
//   item, so arrows work immediately; a mouse-opened menu does
//   not steal focus (hover/click unchanged).
// - When a menu closes (Esc, pick, outside click) and focus was
//   inside it or dropped to <body>, focus returns to the trigger
//   that opened it.
import { useEffect } from "react";
import {
  firstMenuItemIndex,
  isMenuNavKey,
  nextMenuIndex,
  shouldAutoFocusMenu,
} from "../lib/menu-nav";

const ITEM_SELECTOR =
  '[role="menuitem"]:not([disabled]), button:not([disabled])';

function menuItems(menu: Element): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>(ITEM_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
}

export function useMenuArrowKeys(): void {
  useEffect(() => {
    let lastInputWasKeyboard = false;
    // Trigger element per open menu, for focus restore on close.
    const triggers = new WeakMap<Element, HTMLElement>();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key === "Enter" || e.key === " " ||
          e.key.startsWith("Arrow")) {
        lastInputWasKeyboard = true;
      }
      if (!isMenuNavKey(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const menu = target?.closest?.('[role="menu"]');
      if (!menu) return;
      const items = menuItems(menu);
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = nextMenuIndex(items.length, current, e.key);
      if (next < 0) return;
      e.preventDefault();
      items[next]?.focus({ preventScroll: true });
    };
    const onPointer = () => {
      lastInputWasKeyboard = false;
    };

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (!(node instanceof Element)) continue;
          const menus = node.matches('[role="menu"]')
            ? [node]
            : Array.from(node.querySelectorAll('[role="menu"]'));
          for (const menu of menus) {
            const active = document.activeElement as HTMLElement | null;
            if (active && active !== document.body && !menu.contains(active)) {
              triggers.set(menu, active);
            }
            if (shouldAutoFocusMenu(lastInputWasKeyboard)) {
              const items = menuItems(menu);
              const idx = firstMenuItemIndex(
                items.map((el) => el.hasAttribute("disabled")),
              );
              if (idx >= 0) items[idx]?.focus({ preventScroll: true });
            }
          }
        }
        for (const node of Array.from(record.removedNodes)) {
          if (!(node instanceof Element)) continue;
          const menus = node.matches('[role="menu"]')
            ? [node]
            : Array.from(node.querySelectorAll('[role="menu"]'));
          for (const menu of menus) {
            const trigger = triggers.get(menu);
            triggers.delete(menu);
            const active = document.activeElement;
            const focusLost =
              active == null || active === document.body || menu.contains(active);
            if (trigger && focusLost && trigger.isConnected) {
              trigger.focus({ preventScroll: true });
            }
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
}

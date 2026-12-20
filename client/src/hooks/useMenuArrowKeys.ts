// Global menu arrow-key navigation (v1.6.7): one listener for
// every role="menu" in the app instead of per-menu wiring.
// Only acts when focus is already inside a menu, so canvas
// arrow-key card nudging is untouched.
import { useEffect } from "react";
import { isMenuNavKey, nextMenuIndex } from "../lib/menu-nav";

export function useMenuArrowKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isMenuNavKey(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const menu = target?.closest?.('[role="menu"]');
      if (!menu) return;
      const items = Array.from(
        menu.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not([disabled]), button:not([disabled])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = nextMenuIndex(items.length, current, e.key);
      if (next < 0) return;
      e.preventDefault();
      items[next]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

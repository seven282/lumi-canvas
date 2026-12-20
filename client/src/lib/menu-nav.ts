// Menu keyboard navigation (v1.6.7): every role="menu" surface
// (card more-menu, context menu, top-bar menus, multi-select bar)
// gets ArrowUp/ArrowDown/Home/End focus movement, matching
// Figma/Linear menu behaviour. Pure index math lives here so it
// is unit-testable; the DOM wiring is hooks/useMenuArrowKeys.

export type MenuNavKey = "ArrowDown" | "ArrowUp" | "Home" | "End";

export function isMenuNavKey(key: string): key is MenuNavKey {
  return key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End";
}

/** Next focus index inside a menu; wraps at both ends. `current`
 *  is -1 when focus is not on an item yet (Down -> first, Up -> last). */
export function nextMenuIndex(
  count: number,
  current: number,
  key: MenuNavKey,
): number {
  if (count <= 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (current < 0) return key === "ArrowDown" ? 0 : count - 1;
  const delta = key === "ArrowDown" ? 1 : -1;
  return (current + delta + count) % count;
}

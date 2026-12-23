// Boot crash-page decisions (review18 #590): pure helpers so the
// entry's failure surface is unit-tested, not smoke-only.
import { CRASH_THEME } from "./tokens";

/** Theme for the crash page: anything but explicit light = dark. */
export function crashThemeOf(theme: string | null | undefined) {
  return theme !== "light" ? CRASH_THEME.dark : CRASH_THEME.light;
}

/** Local caches the crash page's "clear and reload" removes. */
export const BOOT_CACHE_KEYS = [
  "canvas-offline-cache",
  "canvas-tool-usage",
] as const;

export function clearBootCaches(
  storage: Pick<Storage, "removeItem"> | null | undefined,
): void {
  if (!storage) return;
  for (const key of BOOT_CACHE_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      /* storage may be unavailable; reload anyway */
    }
  }
}

/** Missing host root is a hard boot error, named for support. */
export function requireRootEl<T>(el: T | null): T {
  if (!el) throw new Error("missing generated space root element");
  return el;
}

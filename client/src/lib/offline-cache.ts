// Offline board cache: parsing is lazy — the cached JSON
// (up to 2.5MB) is read only when loading failed or the
// device is offline, never on a normal open, and the parsed
// copy is released once live data lands (savedAt stays).
// Parsing is the strict validator in prefs-payloads (one
// implementation; a corrupted cache must not crash the very
// fallback meant to survive a network drop).
export { parseOfflineCache, type OfflineCache } from "./prefs-payloads";

/** True only when the cache is actually needed: offline, or a
 *  workspace/board request already failed. A pending or healthy
 *  online open never pays the parse. */
export function shouldLoadOfflineCache(state: {
  isOnline: boolean;
  workspaceError: boolean;
  boardError: boolean;
}): boolean {
  return !state.isOnline || state.workspaceError || state.boardError;
}

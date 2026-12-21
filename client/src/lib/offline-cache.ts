// Offline board cache: parsing is lazy — the cached JSON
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

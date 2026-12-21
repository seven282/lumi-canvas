// Offline board cache: parsing is lazy — the cached JSON
export { parseOfflineCache, type OfflineCache } from "./prefs-payloads";

/** True only when the cache is actually needed: offline, or a workspace/board request already failed. A pending or
 *  healthy online open never pays the parse. */
export function shouldLoadOfflineCache(state: {
  isOnline: boolean;
  workspaceError: boolean;
  boardError: boolean;
}): boolean {
  return !state.isOnline || state.workspaceError || state.boardError;
}

/** 476: coarse-pointer (older phone) cache cap; hidden writes are skipped in
 *  the hook so a 1-2.5MB stringify never runs on the hide path. Pure. */
export function offlineCacheCapFor(coarse: boolean): number {
  return coarse ? 1_000_000 : 2_500_000;
}

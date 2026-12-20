// Offline board cache (review 153): parsing is lazy — the cached
// whole-board JSON (up to 2.5MB) is only read + parsed when the
// workspace/board actually failed or the device is offline, never
// on a normal online open, and the parsed copy is released once
// live data lands (only savedAt metadata stays). Pure helpers so
// the policy is behaviour-tested without a DOM.
//
// Parsing itself is the strict field-by-field validator in
// prefs-payloads (fix 271): this module used to carry a second,
// weak parseOfflineCache that trusted the stored shape, so a
// corrupted cache (boards not an array, malformed nodes) crashed
// the very fallback meant to survive a network drop. One
// implementation now; re-exported here so callers do not change.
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

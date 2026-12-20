// Offline board cache (review 153): parsing is lazy — the cached
// whole-board JSON (up to 2.5MB) is only read + parsed when the
// workspace/board actually failed or the device is offline, never
// on a normal online open, and the parsed copy is released once
// live data lands (only savedAt metadata stays). Pure helpers so
// the policy is behaviour-tested without a DOM.
import type { Board, BoardData } from "./types";

export interface OfflineCache {
  boards: Board[];
  boardId: number;
  boardData: BoardData;
  savedAt: number;
}

/** Parse the persisted cache payload; null on anything malformed. */
export function parseOfflineCache(raw: string | null): OfflineCache | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OfflineCache>;
    if (!parsed.boards || !parsed.boardData || parsed.boardId == null) {
      return null;
    }
    return {
      boards: parsed.boards,
      boardId: parsed.boardId,
      boardData: parsed.boardData,
      savedAt: parsed.savedAt ?? 0,
    };
  } catch {
    return null;
  }
}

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

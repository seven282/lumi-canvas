// Project archive （项目归档， v1.3.0): finished projects fold away
// in the project menu instead of competing with active work. The
// archived set is a per-device preference (like the smart cover) —
// archiving never deletes or moves server data, and unarchiving is
// one tap in the same menu.

/** Parse the stored JSON id list; anything malformed → empty. */
export function parseArchivedBoards(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [
      ...new Set(
        value.filter(
          (v): v is number =>
            typeof v === "number" && Number.isInteger(v) && v > 0,
        ),
      ),
    ];
  } catch {
    return [];
  }
}

export function toggleArchivedBoard(ids: number[], boardId: number): number[] {
  return ids.includes(boardId)
    ? ids.filter((id) => id !== boardId)
    : [...ids, boardId];
}

export interface BoardPartition<T> {
  active: T[];
  archived: T[];
}

/** Split boards into active / archived, order preserved. Archived
 *  ids that no longer exist are ignored. The currently open board
 *  always stays in the active list so the menu never hides where
 *  you are. */
export function partitionBoards<T extends { id: number }>(
  boards: T[],
  archivedIds: number[],
  activeId: number | null,
): BoardPartition<T> {
  const archived = new Set(archivedIds);
  const active: T[] = [];
  const folded: T[] = [];
  for (const board of boards) {
    if (archived.has(board.id) && board.id !== activeId) folded.push(board);
    else active.push(board);
  }
  return { active, archived: folded };
}

/** After archiving the open board, where to land: the first other
 *  non-archived board, else the first other board, else null. */
export function nextBoardAfterArchive<T extends { id: number }>(
  boards: T[],
  archivedIds: number[],
  archivingId: number,
): number | null {
  const archived = new Set([...archivedIds, archivingId]);
  const others = boards.filter((b) => b.id !== archivingId);
  return (
    others.find((b) => !archived.has(b.id))?.id ?? others[0]?.id ?? null
  );
}

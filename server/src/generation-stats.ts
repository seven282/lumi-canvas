// Generation cost statistics (v1.4.0): pure
// aggregation over generations rows, counted in generations (the
// hosted model bills no per-call price we can verify, so the UI
// never invents a money figure). Day buckets use the client's
// timezone offset so "today" matches the user's calendar.

export interface GenerationStatRow {
  createdAtMs: number;
  orientation: string;
  boardId: number;
}

export interface GenerationStats {
  sampled: number;
  today: number;
  last7Days: number;
  last30Days: number;
  byOrientation: { orientation: string; count: number }[];
  byDay: { day: string; count: number }[];
  byBoard: { boardId: number; boardName: string; count: number }[];
}

const DAY_MS = 86_400_000;

export function generationDayKey(ms: number, tzOffsetMin: number): string {
  return new Date(ms + tzOffsetMin * 60_000).toISOString().slice(0, 10);
}

export function aggregateGenerationStats(
  rows: GenerationStatRow[],
  boardNames: Record<number, string>,
  nowMs: number,
  tzOffsetMin: number,
): GenerationStats {
  const todayKey = generationDayKey(nowMs, tzOffsetMin);
  const dayCounts = new Map<string, number>();
  const orientationCounts = new Map<string, number>();
  const boardCounts = new Map<number, number>();
  let today = 0;
  let last7Days = 0;
  let last30Days = 0;
  for (const row of rows) {
    const key = generationDayKey(row.createdAtMs, tzOffsetMin);
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    if (key === todayKey) today += 1;
    if (row.createdAtMs > nowMs - 7 * DAY_MS) last7Days += 1;
    if (row.createdAtMs > nowMs - 30 * DAY_MS) last30Days += 1;
    orientationCounts.set(
      row.orientation,
      (orientationCounts.get(row.orientation) ?? 0) + 1,
    );
    boardCounts.set(row.boardId, (boardCounts.get(row.boardId) ?? 0) + 1);
  }
  const byDay = Array.from({ length: 14 }, (_, i) => {
    const day = generationDayKey(nowMs - (13 - i) * DAY_MS, tzOffsetMin);
    return { day, count: dayCounts.get(day) ?? 0 };
  });
  const byOrientation = [...orientationCounts.entries()]
    .map(([orientation, count]) => ({ orientation, count }))
    .sort((a, b) => b.count - a.count);
  const byBoard = [...boardCounts.entries()]
    .map(([boardId, count]) => ({
      boardId,
      boardName: boardNames[boardId] ?? "已删除项目",
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  return {
    sampled: rows.length,
    today,
    last7Days,
    last30Days,
    byOrientation,
    byDay,
    byBoard,
  };
}

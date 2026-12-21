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
export interface GenerationStatsGroups {
  sampled: number;
  today: number;
  last7Days: number;
  last30Days: number;
  byOrientation: { orientation: string; count: number }[];
  dayCounts: Map<string, number>;
  byBoard: { boardId: number; count: number }[];
}
export function assembleGenerationStats(
  groups: GenerationStatsGroups,
  boardNames: Record<number, string>,
  nowMs: number,
  tzOffsetMin: number,
): GenerationStats {
  const byDay = Array.from({ length: 14 }, (_, i) => {
    const day = generationDayKey(nowMs - (13 - i) * DAY_MS, tzOffsetMin);
    return { day, count: groups.dayCounts.get(day) ?? 0 };
  });
  return {
    sampled: groups.sampled,
    today: groups.today,
    last7Days: groups.last7Days,
    last30Days: groups.last30Days,
    byOrientation: [...groups.byOrientation]
      .sort((a, b) => b.count - a.count),
    byDay,
    byBoard: [...groups.byBoard]
      .map(({ boardId, count }) => ({
        boardId,
        boardName: boardNames[boardId] ?? "已删除项目",
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  };
}

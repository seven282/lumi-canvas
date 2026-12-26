// Gantt view maths （甘特图): each card spans data.start →
import { dayNumber, normalizeDue, todayKey } from "./card-due";

interface GanttCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

interface GanttRow<T extends GanttCard = GanttCard> {
  card: T;
  start: string;
  end: string;
  /** Bar geometry as % of the visible range. */
  leftPct: number;
  widthPct: number;
  days: number;
  /** 0..1 from workflow status: 待做 0 / 进行中.5 / 待确认.8 / 已完成 1. */
  progress: number;
  overdue: boolean;
  done: boolean;
}

interface GanttModel<T extends GanttCard = GanttCard> {
  rows: GanttRow<T>[];
  /** Cards with neither start nor due — listed for scheduling. */
  unscheduled: T[];
  rangeStart: string;
  rangeEnd: string;
  totalDays: number;
  /** Today marker position %, null when today is outside the range. */
  todayPct: number | null;
  summary: string;
}

const DAY_MS = 86400000;


function keyOfDay(day: number): string {
  const date = new Date(day * DAY_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function startOf(data: Record<string, string>): string {
  return normalizeDue(data.start);
}

const PROGRESS: Record<string, number> = { todo: 0, doing: 0.5, review: 0.8, done: 1, };

export function ganttModel<T extends GanttCard>(
  cards: T[],
  today: string = todayKey(),
): GanttModel<T> {
  const usable = cards.filter((c) => c.kind !== "frame");
  const dated: { card: T; start: string; end: string }[] = [];
  const unscheduled: T[] = [];
  for (const card of usable) {
    const start = startOf(card.data);
    const due = normalizeDue(card.data.due);
    if (!start && !due) {
      unscheduled.push(card);
      continue;
    }
    const from = start || due;
    const to = due || start;
    dated.push({ card, start: from <= to ? from : to, end: from <= to ? to : from, });
  }
  dated.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.card.id - b.card.id,);
  if (dated.length === 0) {
    return {
      rows: [],
      unscheduled,
      rangeStart: today,
      rangeEnd: today,
      totalDays: 1,
      todayPct: 50,
      summary: "还没有排期的卡：给卡设开始/截止日期后这里会出现时间条",
    };
  }
  // Pad the range by a day each side so bars never touch the edges,
  // and always include today so the marker is meaningful.
  const firstDay = Math.min(dayNumber(dated[0]?.start ?? today), dayNumber(today),) - 1;
  // v1.7.20: end-day max + row counts in plain loops (was a
  // spread-map for the max plus two filter scans over rows).
  let lastDay = dayNumber(today);
  for (const d of dated) {
    const endDay = dayNumber(d.end);
    if (endDay > lastDay) lastDay = endDay;
  }
  lastDay += 1;
  const totalDays = lastDay - firstDay + 1;
  const pct = (day: number) => ((day - firstDay) / totalDays) * 100;
  let overdueCount = 0;
  let doneCount = 0;
  const rows = dated.map(({ card, start, end }) => {
    const from = dayNumber(start);
    const to = dayNumber(end);
    const done = card.data.status === "done";
    const overdue = !done && end < today;
    if (overdue) overdueCount += 1;
    if (done) doneCount += 1;
    return {
      card,
      start,
      end,
      leftPct: pct(from),
      widthPct: Math.max(((to - from + 1) / totalDays) * 100, 1.5),
      days: to - from + 1,
      progress: PROGRESS[card.data.status ?? ""] ?? 0,
      overdue,
      done,
    };
  });
  return {
    rows,
    unscheduled,
    rangeStart: keyOfDay(firstDay),
    rangeEnd: keyOfDay(lastDay),
    totalDays,
    todayPct: pct(dayNumber(today)) + 50 / totalDays,
    summary:
      `${rows.length} 张已排期 · 跨度 ${totalDays} 天` +
      (doneCount ? ` · 已完成 ${doneCount}` : "") +
      (overdueCount ? ` · 逾期 ${overdueCount}` : "") +
      (unscheduled.length ? ` · 未排期 ${unscheduled.length}` : ""),
  };
}

/** Short range label for a bar: 12月19日 or 12月19日–12月25日 · 7 天. */
export function ganttRangeLabel(row: { start: string; end: string; days: number }): string {
  const fmt = (key: string) => {
    const [, mo = "1", d = "1"] = key.split("-");
    return `${Number(mo)}月${Number(d)}日`;
  };
  if (row.start === row.end) return fmt(row.start);
  return `${fmt(row.start)}–${fmt(row.end)} · ${row.days} 天`;
}

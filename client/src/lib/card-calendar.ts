// Calendar view + card reminders （日历视图 / 卡片提醒， v1.3.1):
// the same data.due deadlines the kanban board edits, laid out as a
// month grid. Reminders are derived, never stored per card: overdue
// or due today/tomorrow and not finished. Snoozing is per-device
// (prefs) and only silences the banner until tomorrow.
import { dueDaysLeft, dueKeyOf, dueOf, todayKey } from "./card-due";

export interface CalendarCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

export interface CalendarDay<T extends CalendarCard = CalendarCard> {
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  cards: T[];
  overdueCount: number;
}

export function monthKeyOf(date: Date): string {
  return dueKeyOf(date).slice(0, 7);
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [y = 1970, m = 1] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return monthKeyOf(date);
}

export function monthLabel(monthKey: string): string {
  const [y = 1970, m = 1] = monthKey.split("-").map(Number);
  return `${y} 年 ${m} 月`;
}

/** Monday-first 6-row grid covering the month, cards grouped by due. */
export function calendarMonth<T extends CalendarCard>(
  cards: T[],
  monthKey: string,
  today: string = todayKey(),
): CalendarDay<T>[] {
  const [y = 1970, m = 1] = monthKey.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(y, m - 1, 1 - lead);
  const byDue = new Map<string, T[]>();
  for (const card of cards) {
    if (card.kind === "frame") continue;
    const due = dueOf(card.data);
    if (!due) continue;
    byDue.set(due, [...(byDue.get(due) ?? []), card]);
  }
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = dueKeyOf(date);
    const dayCards = byDue.get(key) ?? [];
    return {
      key,
      day: date.getDate(),
      inMonth: date.getMonth() === m - 1,
      isToday: key === today,
      cards: dayCards,
      overdueCount: dayCards.filter(
        (c) => c.data.status !== "done" && key < today,
      ).length,
    };
  });
}

export function undatedCards<T extends CalendarCard>(cards: T[]): T[] {
  return cards.filter((c) => c.kind !== "frame" && !dueOf(c.data));
}

export interface CardReminders {
  overdue: CalendarCard[];
  today: CalendarCard[];
  tomorrow: CalendarCard[];
  /** Banner line, "" when nothing needs attention. */
  label: string;
}

export function cardReminders(
  cards: CalendarCard[],
  today: string = todayKey(),
): CardReminders {
  const open = cards.filter(
    (c) => c.kind !== "frame" && c.data.status !== "done" && dueOf(c.data),
  );
  const byDue = (a: CalendarCard, b: CalendarCard) =>
    dueOf(a.data).localeCompare(dueOf(b.data));
  const overdue = open.filter((c) => (dueDaysLeft(c.data, today) ?? 0) < 0).sort(byDue);
  const dueToday = open.filter((c) => dueDaysLeft(c.data, today) === 0);
  const tomorrow = open.filter((c) => dueDaysLeft(c.data, today) === 1);
  const parts: string[] = [];
  if (overdue.length) parts.push(`${overdue.length} 张已逾期`);
  if (dueToday.length) parts.push(`${dueToday.length} 张今天截止`);
  if (!parts.length && tomorrow.length) parts.push(`${tomorrow.length} 张明天截止`);
  return {
    overdue,
    today: dueToday,
    tomorrow,
    label: parts.length ? `卡片提醒：${parts.join("，")}` : "",
  };
}

/** Snooze value is a local date key; banner hides while today <= it. */
export function reminderSnoozed(
  snoozeKey: string,
  today: string = todayKey(),
): boolean {
  return snoozeKey !== "" && today <= snoozeKey;
}

export function calendarSummary(
  cards: CalendarCard[],
  monthKey: string,
  today: string = todayKey(),
): string {
  const dated = cards.filter(
    (c) => c.kind !== "frame" && dueOf(c.data).startsWith(monthKey),
  );
  const done = dated.filter((c) => c.data.status === "done").length;
  const reminders = cardReminders(cards, today);
  const bits = [`本月 ${dated.length} 张有截止日期`];
  if (dated.length) bits.push(`已完成 ${done}`);
  if (reminders.overdue.length) bits.push(`逾期 ${reminders.overdue.length}`);
  bits.push(`未排期 ${undatedCards(cards).length}`);
  return bits.join(" · ");
}

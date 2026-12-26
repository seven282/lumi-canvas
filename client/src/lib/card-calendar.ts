// Calendar view + card reminders （日历视图 / 卡片提醒):
import { dayNumber, dueKeyOf, dueOf, todayKey } from "./card-due";

export interface CalendarCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

interface CalendarDay<T extends CalendarCard = CalendarCard> {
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
    const sameDay = byDue.get(due);
    if (sameDay) sameDay.push(card);
    else byDue.set(due, [card]);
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
      overdueCount: dayCards.filter((c) => c.data.status !== "done" && key < today,).length,
    };
  });
}

export function undatedCards<T extends CalendarCard>(cards: T[]): T[] {
  return cards.filter((c) => c.kind !== "frame" && !dueOf(c.data));
}

interface CardReminders {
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
  // v1.7.20: one pass, each due derived once (was four scans);
  // overdue due-ascending via the derived key, stable on ties.
  const overdue: { card: CalendarCard; due: string }[] = [];
  const dueToday: CalendarCard[] = [];
  const tomorrow: CalendarCard[] = [];
  const todayNum = dayNumber(today);
  for (const card of cards) {
    if (card.kind === "frame" || card.data.status === "done") continue;
    const due = dueOf(card.data);
    if (!due) continue;
    const left = dayNumber(due) - todayNum;
    if (left < 0) overdue.push({ card, due });
    else if (left === 0) dueToday.push(card);
    else if (left === 1) tomorrow.push(card);
  }
  overdue.sort((a, b) => a.due.localeCompare(b.due));
  const parts: string[] = [];
  if (overdue.length) parts.push(`${overdue.length} 张已逾期`);
  if (dueToday.length) parts.push(`${dueToday.length} 张今天截止`);
  if (!parts.length && tomorrow.length) parts.push(`${tomorrow.length} 张明天截止`);
  return {
    overdue: overdue.map((entry) => entry.card),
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
  // v1.7.20: one pass (was filters + reminder/undated rescans).
  let dated = 0, done = 0, overdue = 0, undated = 0;
  for (const card of cards) {
    if (card.kind === "frame") continue;
    const due = dueOf(card.data);
    if (!due) { undated += 1; continue; }
    if (due.startsWith(monthKey)) {
      dated += 1;
      if (card.data.status === "done") done += 1;
    }
    if (card.data.status !== "done" && due < today) overdue += 1;
  }
  const bits = [`本月 ${dated} 张有截止日期`];
  if (dated) bits.push(`已完成 ${done}`);
  if (overdue) bits.push(`逾期 ${overdue}`);
  bits.push(`未排期 ${undated}`);
  return bits.join(" · ");
}

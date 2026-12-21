// Card due dates （卡片截止日期， v1.3.0): data.due = "YYYY-MM-DD"
// (local calendar day, empty = no deadline). The card badge, the
// kanban board and the right-click presets all read this one module
// so "逾期 / 今天 / 还剩 N 天" never disagrees between surfaces.

const DUE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valid due string or "" — rejects impossible dates like 2026-02-31. */
export function normalizeDue(value: string | undefined): string {
  const raw = (value ?? "").trim();
  const m = DUE_RE.exec(raw);
  if (!m) return "";
  const [, y = "0", mo = "0", d = "0"] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d));
  const ok =
    date.getFullYear() === Number(y) &&
    date.getMonth() === Number(mo) - 1 &&
    date.getDate() === Number(d);
  return ok ? raw : "";
}

export function dueOf(data: Record<string, string>): string {
  return normalizeDue(data.due);
}
/** Local "YYYY-MM-DD" for a Date (never UTC — deadlines are local). */
export function dueKeyOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function todayKey(now: Date = new Date()): string {
  return dueKeyOf(now);
}
export function dayNumber(key: string): number {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, mo - 1, d) / 86400000);
}
/** Whole days from today to the due date; null when no deadline. */
export function dueDaysLeft(
  data: Record<string, string>,
  today: string = todayKey(),
): number | null {
  const due = dueOf(data);
  if (!due) return null;
  return dayNumber(due) - dayNumber(today);
}
export type DueState = "overdue" | "today" | "soon" | "later" | "none";

export function dueState(
  data: Record<string, string>,
  today: string = todayKey(),
): DueState {
  const left = dueDaysLeft(data, today);
  if (left === null) return "none";
  if (left < 0) return "overdue";
  if (left === 0) return "today";
  if (left <= 2) return "soon";
  return "later";
}

export const DUE_STATE_COLORS: Record<Exclude<DueState, "none">, string> = {
  overdue: "var(--due-overdue)", today: "var(--due-today)",
  soon: "var(--due-soon)", later: "var(--due-later)",
};

/** Badge fills (fix 272): deepened so white badge text clears
 *  WCAG AA; DUE_STATE_COLORS stays the foreground/dot hue. */
export const DUE_STATE_FILLS: Record<Exclude<DueState, "none">, string> = {
  overdue: "var(--due-overdue-fill)", today: "var(--due-today-fill)",
  soon: "var(--due-soon-fill)", later: "var(--due-later-fill)",
};

/** Short badge text: 逾期 2 天 / 今天截止 / 明天 / 12月25日. */
export function dueLabel(
  data: Record<string, string>,
  today: string = todayKey(),
): string {
  const due = dueOf(data);
  const left = dueDaysLeft(data, today);
  if (!due || left === null) return "";
  if (left < 0) return `逾期 ${-left} 天`;
  if (left === 0) return "今天截止";
  if (left === 1) return "明天截止";
  if (left <= 6) return `还剩 ${left} 天`;
  const [, mo = "1", d = "1"] = due.split("-");
  return `${Number(mo)}月${Number(d)}日截止`;
}

/** Short chip label: 12月19日，跨年带年份；空/无效为 ""。
 *  DateField 用它，行里永不露 yyyy-mm-dd 原形。 */
export function dateChipLabel(value: string, today: string = todayKey()): string {
  const key = normalizeDue(value);
  if (!key) return "";
  const [y = "1970", mo = "1", d = "1"] = key.split("-");
  const base = `${Number(mo)}月${Number(d)}日`;
  return y === today.slice(0, 4) ? base : `${y}年${base}`;
}

/** Quick-set presets for the right-click menu, relative to today. */
export function duePresets(
  now: Date = new Date(),
): { key: string; label: string; due: string }[] {
  const add = (days: number) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return dueKeyOf(date);
  };
  // Next Monday (today if today is Monday → +7, a preset means future).
  const dow = now.getDay();
  const toMonday = dow === 1 ? 7 : (8 - dow) % 7 || 7;
  return [
    { key: "today", label: "今天", due: add(0) },
    { key: "tomorrow", label: "明天", due: add(1) },
    { key: "plus3", label: "3 天后", due: add(3) },
    { key: "next-monday", label: "下周一", due: add(toMonday) },
  ];
}

/** Cards past due and not finished, most overdue first. */
export function overdueCards<T extends { kind: string; data: Record<string, string> }>(
  nodes: T[],
  today: string = todayKey(),
): T[] {
  return nodes
    .filter(
      (n) =>
        n.kind !== "frame" &&
        n.data.status !== "done" &&
        dueState(n.data, today) === "overdue",
    )
    .sort((a, b) => dueOf(a.data).localeCompare(dueOf(b.data)));
}

/** Sort comparator: dated cards first (earliest first), undated last. */
export function compareByDue(
  a: { data: Record<string, string> },
  b: { data: Record<string, string> },
): number {
  const da = dueOf(a.data);
  const db = dueOf(b.data);
  if (da && db) return da.localeCompare(db);
  if (da) return -1;
  if (db) return 1;
  return 0;
}

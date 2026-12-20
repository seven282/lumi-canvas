// Kanban board view （看板视图， v1.3.0): the same cards grouped by
// their status mark into workflow columns. Pure grouping here; the
// dialog renders it and moves cards by writing data.status.
import { CARD_STATUSES, cardStatusOf, type CardStatusKey } from "./card-status";
import { compareByDue, dueState, todayKey } from "./card-due";

export type KanbanColumnKey = CardStatusKey | "none";

export interface KanbanColumn<T> {
  key: KanbanColumnKey;
  label: string;
  color: string;
  cards: T[];
  overdueCount: number;
}

type KanbanNode = { kind: string; title: string; data: Record<string, string> };

/** Columns in workflow order （未标记 last); cards sorted by due date,
 *  then title. Frames are containers, not work items — excluded. */
export function kanbanColumns<T extends KanbanNode>(
  nodes: T[],
  today: string = todayKey(),
): KanbanColumn<T>[] {
  const defs: { key: KanbanColumnKey; label: string; color: string }[] = [
    ...CARD_STATUSES.map((s) => ({
      key: s.key as KanbanColumnKey,
      label: s.label,
      color: s.color,
    })),
    { key: "none", label: "未标记", color: "var(--status-none)" },
  ];
  return defs.map((def) => {
    const cards = nodes
      .filter(
        (n) =>
          n.kind !== "frame" &&
          (cardStatusOf(n.data)?.key ?? "none") === def.key,
      )
      .sort(
        (a, b) =>
          compareByDue(a, b) || a.title.localeCompare(b.title, "zh-CN"),
      );
    return {
      ...def,
      cards,
      overdueCount: cards.filter(
        (n) => def.key !== "done" && dueState(n.data, today) === "overdue",
      ).length,
    };
  });
}

const ORDER: KanbanColumnKey[] = ["none", "todo", "doing", "review", "done"];

/** Status one step left/right in workflow order; null at the ends.
 *  Moving into 未标记 clears the mark (""). */
export function kanbanMoveTarget(
  data: Record<string, string>,
  dir: -1 | 1,
): CardStatusKey | "" | null {
  const current: KanbanColumnKey = cardStatusOf(data)?.key ?? "none";
  const next = ORDER[ORDER.indexOf(current) + dir];
  if (!next) return null;
  return next === "none" ? "" : next;
}

export interface KanbanSummary {
  total: number;
  done: number;
  overdue: number;
  dueToday: number;
  /** 0..100 completion among all cards; null when the board is empty. */
  progress: number | null;
  label: string;
}

export function kanbanSummary(
  nodes: KanbanNode[],
  today: string = todayKey(),
): KanbanSummary {
  const cards = nodes.filter((n) => n.kind !== "frame");
  const done = cards.filter((n) => cardStatusOf(n.data)?.key === "done").length;
  const overdue = cards.filter(
    (n) => n.data.status !== "done" && dueState(n.data, today) === "overdue",
  ).length;
  const dueToday = cards.filter(
    (n) => n.data.status !== "done" && dueState(n.data, today) === "today",
  ).length;
  const progress =
    cards.length === 0 ? null : Math.round((done / cards.length) * 100);
  const parts = [`共 ${cards.length} 张`, `已完成 ${done}`];
  if (overdue > 0) parts.push(`逾期 ${overdue}`);
  if (dueToday > 0) parts.push(`今天截止 ${dueToday}`);
  return {
    total: cards.length,
    done,
    overdue,
    dueToday,
    progress,
    label: parts.join(" · "),
  };
}

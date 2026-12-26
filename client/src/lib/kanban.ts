// the dialog renders it and moves cards by writing data.status.
import { CARD_STATUSES, cardStatusOf, type CardStatusKey } from "./card-status";
import { dueOf, todayKey } from "./card-due";

type KanbanColumnKey = CardStatusKey | "none";

interface KanbanColumn<T> {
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
    ...CARD_STATUSES.map((s) => ({ key: s.key as KanbanColumnKey, label: s.label, color: s.color, })),
    { key: "none", label: "未标记", color: "var(--status-none)" },
  ];
  // v1.7.20: one pass buckets every card (was a filter scan
  // per column); due derived once, reused by sort + overdue.
  const buckets = new Map<KanbanColumnKey, { node: T; due: string }[]>(
    defs.map((def) => [def.key, []]),
  );
  const overdueByKey = new Map<KanbanColumnKey, number>();
  for (const node of nodes) {
    if (node.kind === "frame") continue;
    const key = cardStatusOf(node.data)?.key ?? "none";
    const due = dueOf(node.data);
    buckets.get(key)?.push({ node, due });
    // due < today is exactly dueState "overdue" for valid keys.
    if (key !== "done" && due && due < today)
      overdueByKey.set(key, (overdueByKey.get(key) ?? 0) + 1);
  }
  return defs.map((def) => {
    const cards = (buckets.get(def.key) ?? [])
      .sort(
        (a, b) =>
          (a.due && b.due
            ? a.due.localeCompare(b.due)
            : a.due
              ? -1
              : b.due
                ? 1
                : 0) || a.node.title.localeCompare(b.node.title, "zh-CN"),
      )
      .map((entry) => entry.node);
    return { ...def, cards, overdueCount: overdueByKey.get(def.key) ?? 0 };
  });
}

const ORDER: KanbanColumnKey[] = ["none", "todo", "doing", "review", "done"];

/** Status one step left/right in workflow order; null at the ends. Moving into 未标记 clears the mark (""). */
export function kanbanMoveTarget(
  data: Record<string, string>,
  dir: -1 | 1,
): CardStatusKey | "" | null {
  const current: KanbanColumnKey = cardStatusOf(data)?.key ?? "none";
  const next = ORDER[ORDER.indexOf(current) + dir];
  if (!next) return null;
  return next === "none" ? "" : next;
}

interface KanbanSummary {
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
  // v1.7.20: single pass; raw data.status checks kept exact.
  let total = 0, done = 0, overdue = 0, dueToday = 0;
  for (const node of nodes) {
    if (node.kind === "frame") continue;
    total += 1;
    if (cardStatusOf(node.data)?.key === "done") done += 1;
    if (node.data.status === "done") continue;
    const due = dueOf(node.data);
    if (due && due < today) overdue += 1;
    else if (due === today) dueToday += 1;
  }
  const progress = total === 0 ? null : Math.round((done / total) * 100);
  const parts = [`共 ${total} 张`, `已完成 ${done}`];
  if (overdue > 0) parts.push(`逾期 ${overdue}`);
  if (dueToday > 0) parts.push(`今天截止 ${dueToday}`);
  return { total, done, overdue, dueToday, progress, label: parts.join(" · ") };
}

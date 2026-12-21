// Card status marks （卡片状态标记， v1.2.9): one workflow state per
// card in data.status — 待做 / 进行中 / 待确认 / 已完成， empty = 未标记.
// The badge on the card, the multi-select batch menu and the asset
// filter all read this one table so the labels never drift.
// Colours are theme tokens (styles/tokens.css --status-*), so
// badges follow light/dark instead of pinning iOS hexes.

export const CARD_STATUSES = [
  { key: "todo", label: "待做", color: "var(--status-todo)", fill: "var(--status-todo-fill)" },
  { key: "doing", label: "进行中", color: "var(--status-doing)", fill: "var(--status-doing-fill)" },
  { key: "review", label: "待确认", color: "var(--status-review)", fill: "var(--status-review-fill)" },
  { key: "done", label: "已完成", color: "var(--status-done)", fill: "var(--status-done-fill)" },
] as const;

export type CardStatusKey = (typeof CARD_STATUSES)[number]["key"];

export function isCardStatusKey(value: string): value is CardStatusKey {
  return CARD_STATUSES.some((s) => s.key === value);
}

export function cardStatusOf(
  data: Record<string, string>,
): (typeof CARD_STATUSES)[number] | null {
  const status = data.status ?? "";
  return isCardStatusKey(status)
    ? CARD_STATUSES.find((s) => s.key === status) ?? null
    : null;
}

/** Next state when the badge is tapped: 未标记→待做→…→已完成→未标记. */
export function nextCardStatus(
  data: Record<string, string>,
): CardStatusKey | "" {
  const current = cardStatusOf(data);
  if (!current) return "todo";
  const index = CARD_STATUSES.findIndex((s) => s.key === current.key);
  return CARD_STATUSES[index + 1]?.key ?? "";
}

export interface CardStatusCount {
  key: CardStatusKey | "none";
  label: string;
  color: string;
  count: number;
}

/** Counts per status (plus 未标记）, in workflow order, for filter chips. */
export function cardStatusCounts(
  nodes: { kind: string; data: Record<string, string> }[],
): CardStatusCount[] {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.kind === "frame") continue;
    const key = cardStatusOf(node.data)?.key ?? "none";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [
    ...CARD_STATUSES.map((s) => ({
      key: s.key as CardStatusKey | "none",
      label: s.label,
      color: s.color,
      count: counts.get(s.key) ?? 0,
    })),
    {
      key: "none" as const,
      label: "未标记",
      color: "var(--status-none)",
      count: counts.get("none") ?? 0,
    },
  ];
}

/** Completion share 0..1 among marked cards; null when nothing marked. */
export function cardStatusProgress(
  nodes: { kind: string; data: Record<string, string> }[],
): number | null {
  let marked = 0;
  let done = 0;
  for (const node of nodes) {
    if (node.kind === "frame") continue;
    const status = cardStatusOf(node.data);
    if (!status) continue;
    marked += 1;
    if (status.key === "done") done += 1;
  }
  return marked === 0 ? null : done / marked;
}

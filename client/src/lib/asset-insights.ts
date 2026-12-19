// Tag cloud + smart cleanup suggestions （标签云 / 智能清理
// 建议， v1.2.8). Both read the board as-is and never mutate:
// the cloud sizes tags by how many cards carry them, cleanup
// groups cards worth a look (untitled / untagged / hidden /
// unconnected / duplicate titles / empty) so the user can filter
// to them and decide — nothing is deleted automatically.

export interface TagCloudEntry {
  tag: string;
  count: number;
  /** 0..1 relative weight for font sizing. */
  weight: number;
}

export function tagCloud(
  nodes: { data: Record<string, string> }[],
  tagsOfNode: (n: { data: Record<string, string> }) => string[],
  cap = 40,
): TagCloudEntry[] {
  const counts = new Map<string, number>();
  for (const n of nodes) {
    for (const tag of new Set(tagsOfNode(n))) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const entries = [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"))
    .slice(0, cap);
  const max = entries[0]?.count ?? 1;
  const min = entries[entries.length - 1]?.count ?? 1;
  return entries.map((e) => ({
    ...e,
    weight: max === min ? 0.5 : (e.count - min) / (max - min),
  }));
}

/** Font size (px) for a cloud entry: 11..17 by weight. */
export function tagCloudFontSize(weight: number): number {
  return Math.round(11 + Math.min(1, Math.max(0, weight)) * 6);
}

export interface CleanupSuggestion {
  key: string;
  label: string;
  hint: string;
  nodeIds: number[];
}

interface CleanupNode {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
  imageUrl?: string | null;
}

const CONTENT_KEYS = [
  "prompt", "caption", "scene", "dialogue", "appearance", "text",
  "body", "note", "sound", "beat", "uiDesign",
];

export function cleanupSuggestions(
  nodes: CleanupNode[],
  edges: { fromId: number; toId: number }[],
  tagsOfNode: (n: CleanupNode) => string[],
): CleanupSuggestion[] {
  const connected = new Set<number>();
  for (const e of edges) {
    connected.add(e.fromId);
    connected.add(e.toId);
  }
  const titleCounts = new Map<string, number>();
  for (const n of nodes) {
    const t = n.title.trim();
    if (t) titleCounts.set(t, (titleCounts.get(t) ?? 0) + 1);
  }
  const groups: CleanupSuggestion[] = [
    {
      key: "untitled",
      label: "还没起名",
      hint: "补个名字，搜索和导出都好认",
      nodeIds: nodes.filter((n) => !n.title.trim()).map((n) => n.id),
    },
    {
      key: "untagged",
      label: "没有标签",
      hint: "打上标签后能按标签筛选和分组",
      nodeIds: nodes
        .filter((n) => n.kind !== "frame" && tagsOfNode(n).length === 0)
        .map((n) => n.id),
    },
    {
      key: "hidden",
      label: "隐藏中",
      hint: "确认还要不要，点眼睛可恢复显示",
      nodeIds: nodes.filter((n) => n.data.hidden === "1").map((n) => n.id),
    },
    {
      key: "unconnected",
      label: "没连线",
      hint: "孤立卡：连到相关卡，或确认是独立素材",
      nodeIds: nodes
        .filter((n) => n.kind !== "frame" && !connected.has(n.id))
        .map((n) => n.id),
    },
    {
      key: "duplicate-title",
      label: "标题重复",
      hint: "同名卡容易混，改名或批量重命名区分",
      nodeIds: nodes
        .filter((n) => (titleCounts.get(n.title.trim()) ?? 0) > 1)
        .map((n) => n.id),
    },
    {
      key: "empty",
      label: "内容为空",
      hint: "没图也没填字段，补内容或删掉",
      nodeIds: nodes
        .filter(
          (n) =>
            n.kind !== "frame" &&
            !n.imageUrl &&
            !CONTENT_KEYS.some((k) => (n.data[k] ?? "").trim()),
        )
        .map((n) => n.id),
    },
  ];
  return groups.filter((g) => g.nodeIds.length > 0);
}

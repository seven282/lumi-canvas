// Favourite collections （收藏夹） + batch export of a filtered
// asset list （批量导出， v1.2.3). A collection is a named folder
// stored on the card (data.collection) — one collection per card,
// orthogonal to the star （收藏） and tags. The asset list filters
// by collection and exports whatever list is currently shown as
// Markdown, so 收藏 / a collection / a tag all batch-export the
// same way. Pure logic; the download itself is save-file.ts.

export interface CollectableNode {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

export function collectionOf(node: CollectableNode): string {
  return (node.data.collection ?? "").trim();
}

/** Collections in use with member counts, biggest first. */
export function collectionCounts(
  nodes: CollectableNode[],
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of nodes) {
    const name = collectionOf(n);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}

/** Data patches that file `targets` into `name` (empty name =
 *  remove from any collection). Filing also stars the card —
 *  a collection is a kind of favourite. */
export function collectionPatches<T extends CollectableNode>(
  targets: T[],
  rawName: string,
): { id: number; data: Record<string, string> }[] {
  const name = rawName.trim().slice(0, 24);
  return targets.map((n) => ({
    id: n.id,
    data: {
      ...n.data,
      collection: name,
      ...(name ? { favorite: "1" } : {}),
    },
  }));
}

/** One-line summary fields worth exporting per card, in order. */
const EXPORT_FIELDS: [string, string][] = [
  ["prompt", "提示词"],
  ["negative", "负面提示词"],
  ["appearance", "外貌"],
  ["outfit", "服装"],
  ["caption", "说明"],
  ["dialogue", "台词"],
  ["duration", "时长"],
  ["tags", "标签"],
  ["note", "备注"],
];

/** Markdown batch export of an asset list: title, kind,
 *  collection and the fields a downstream tool actually reads.
 *  `kindLabel` is injected so this lib stays icon-free. */
export function assetListMarkdown(
  nodes: CollectableNode[],
  heading: string,
  kindLabel: (kind: string) => string,
): string {
  const lines: string[] = [
    `# ${heading}`,
    "",
    `共 ${nodes.length} 张卡。`,
    "",
  ];
  for (const n of nodes) {
    const collection = collectionOf(n);
    lines.push(
      `## ${n.title.trim() || "未命名"}（${kindLabel(n.kind)}${collection ? ` · 收藏夹「${collection}」` : ""}）`,
      "",
    );
    let wrote = false;
    for (const [key, label] of EXPORT_FIELDS) {
      const value = (n.data[key] ?? "").trim();
      if (value) {
        lines.push(`- ${label}：${value.replace(/\s*\n\s*/g, " ")}`);
        wrote = true;
      }
    }
    if (!wrote) lines.push("- （无文字字段）");
    lines.push("");
  }
  return lines.join("\n");
}

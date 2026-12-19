// Shot dependency graph （镜头依赖图， v1.3.0): what each shot in
// timeline order depends on — linked character / subject / prompt /
// audio / image cards and neighbouring shots — derived from canvas
// edges, so missing links (a shot with no character, no voice) are
// visible before export instead of after.

export interface DepNode {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

export interface DepEdge {
  fromId: number;
  toId: number;
  label: string;
}

export interface ShotDependency {
  nodeId: number;
  title: string;
  kind: string;
  kindLabel: string;
  /** Edge label when the user named the link. */
  label: string;
}

export interface ShotDepsRow {
  shotId: number;
  index: number;
  title: string;
  dependsOn: ShotDependency[];
  /** Human gaps: 没连角色 / 没连配音 / 没连提示词 / 孤立镜头. */
  gaps: string[];
}

export interface ShotDepsGraph {
  rows: ShotDepsRow[];
  /** Non-shot cards at least one shot depends on, most-used first. */
  shared: { nodeId: number; title: string; kindLabel: string; shotCount: number }[];
  orphanShotIndexes: number[];
  summary: string;
}

const KIND_LABELS: Record<string, string> = {
  character: "角色", subject: "主体", prompt: "提示词", audio: "音频",
  image: "图片", shot: "镜头", text: "文字", note: "便签",
  ipadapter: "参考", instantid: "参考", frame: "框", comment: "批注",
  shape: "形状", ui: "UI 画板", lottie: "动画",
};

export function shotDependencyGraph(
  shots: DepNode[],
  nodes: DepNode[],
  edges: DepEdge[],
): ShotDepsGraph {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const usage = new Map<number, number>();
  const rows = shots.map((shot, index) => {
    const seen = new Set<number>();
    const dependsOn: ShotDependency[] = [];
    for (const edge of edges) {
      const otherId =
        edge.fromId === shot.id
          ? edge.toId
          : edge.toId === shot.id
            ? edge.fromId
            : null;
      if (otherId === null || otherId === shot.id || seen.has(otherId)) continue;
      const other = byId.get(otherId);
      if (!other || other.kind === "frame") continue;
      seen.add(otherId);
      dependsOn.push({
        nodeId: other.id,
        title: other.title.trim() || KIND_LABELS[other.kind] || other.kind,
        kind: other.kind,
        kindLabel: KIND_LABELS[other.kind] ?? other.kind,
        label: edge.label.trim(),
      });
      if (other.kind !== "shot") {
        usage.set(other.id, (usage.get(other.id) ?? 0) + 1);
      }
    }
    const kinds = new Set(dependsOn.map((d) => d.kind));
    const gaps: string[] = [];
    if (dependsOn.length === 0) gaps.push("孤立镜头，没连任何卡");
    else {
      if (!kinds.has("character") && !kinds.has("subject")) gaps.push("没连角色/主体");
      if ((shot.data.dialogue ?? "").trim() && !kinds.has("audio")) {
        gaps.push("有台词但没连配音");
      }
    }
    return {
      shotId: shot.id,
      index,
      title: shot.title.trim() || `镜头 ${index + 1}`,
      dependsOn,
      gaps,
    };
  });
  const shared = [...usage.entries()]
    .map(([nodeId, shotCount]) => {
      const node = byId.get(nodeId);
      return {
        nodeId,
        title: node?.title.trim() || KIND_LABELS[node?.kind ?? ""] || "未命名",
        kindLabel: KIND_LABELS[node?.kind ?? ""] ?? "",
        shotCount,
      };
    })
    .sort((a, b) => b.shotCount - a.shotCount || a.title.localeCompare(b.title, "zh-CN"));
  const orphanShotIndexes = rows
    .filter((r) => r.dependsOn.length === 0)
    .map((r) => r.index);
  const gapCount = rows.filter((r) => r.gaps.length > 0).length;
  const summary =
    shots.length === 0
      ? "还没有镜头"
      : `${shots.length} 个镜头 · 共用素材 ${shared.length} 张` +
        (orphanShotIndexes.length > 0
          ? ` · 孤立镜头 ${orphanShotIndexes.length} 个`
          : "") +
        (gapCount > 0 ? ` · ${gapCount} 个镜头有缺口` : " · 依赖齐全");
  return { rows, shared, orphanShotIndexes, summary };
}

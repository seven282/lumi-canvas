// Project health + smart cover （项目健康度 / 智能封面， v1.2.9).
// Health folds the cleanup signals and status progress into one
// explainable 0..100 score; the cover pick ranks image cards by
// favourite / pinned / 定稿 tag / connections / size / recency and
// always says why it won. Neither mutates the board.
import { cleanupSuggestions } from "./asset-insights";
import { cardStatusProgress } from "./card-status";

export interface HealthIssue {
  key: string;
  label: string;
  count: number;
  nodeIds: number[];
}

export interface ProjectHealth {
  score: number;
  grade: string;
  issues: HealthIssue[];
  /** 0..1 done share among status-marked cards, null when unmarked. */
  progress: number | null;
  total: number;
}

interface HealthNode {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
  imageUrl?: string | null;
}

const ISSUE_WEIGHT: Record<string, number> = {
  untitled: 14,
  empty: 16,
  "duplicate-title": 10,
  untagged: 8,
  unconnected: 8,
  hidden: 4,
};

export function projectHealth(
  nodes: HealthNode[],
  edges: { fromId: number; toId: number }[],
  tagsOfNode: (n: HealthNode) => string[],
): ProjectHealth {
  const total = nodes.filter((n) => n.kind !== "frame").length;
  const progress = cardStatusProgress(nodes);
  if (total === 0) {
    return { score: 100, grade: "空项目", issues: [], progress, total };
  }
  const suggestions = cleanupSuggestions(nodes, edges, tagsOfNode);
  let penalty = 0;
  const issues = suggestions.map((s) => {
    const weight = ISSUE_WEIGHT[s.key] ?? 6;
    penalty += weight * Math.min(1, s.nodeIds.length / total);
    return { key: s.key, label: s.label, count: s.nodeIds.length, nodeIds: s.nodeIds };
  });
  // Marked-but-unfinished work is normal mid-project; only a board
  // with marks and zero completions loses a little.
  if (progress != null && progress === 0) penalty += 4;
  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  const grade =
    score >= 90 ? "很健康" : score >= 75 ? "良好" : score >= 55 ? "待整理" : "需要收拾";
  return { score, grade, issues, progress, total };
}

export interface CoverCandidate {
  nodeId: number;
  score: number;
  reasons: string[];
}

interface CoverNode extends HealthNode {
  w: number;
  h: number;
  updatedAt?: string;
}

/** Rank image cards as the project cover; best first, with reasons. */
export function smartCoverCandidates(
  nodes: CoverNode[],
  edges: { fromId: number; toId: number }[],
  tagsOfNode: (n: CoverNode) => string[],
  cap = 5,
): CoverCandidate[] {
  const degree = new Map<number, number>();
  for (const e of edges) {
    degree.set(e.fromId, (degree.get(e.fromId) ?? 0) + 1);
    degree.set(e.toId, (degree.get(e.toId) ?? 0) + 1);
  }
  const newest = Math.max(
    0,
    ...nodes.map((n) => Date.parse(n.updatedAt ?? "") || 0),
  );
  return nodes
    .filter((n) => n.imageUrl && n.data.hidden !== "1")
    .map((n) => {
      let score = 0;
      const reasons: string[] = [];
      if (n.data.favorite === "1") { score += 40; reasons.push("已收藏"); }
      if (n.data.pinned === "1") { score += 25; reasons.push("已置顶"); }
      if (tagsOfNode(n).some((t) => t.includes("定稿") || t.includes("封面"))) {
        score += 35;
        reasons.push("带定稿/封面标签");
      }
      if (n.data.status === "done") { score += 15; reasons.push("状态已完成"); }
      const links = degree.get(n.id) ?? 0;
      if (links > 0) {
        score += Math.min(20, links * 4);
        reasons.push(`连了 ${links} 张卡`);
      }
      score += Math.min(15, Math.round((n.w * n.h) / 20000));
      const age = newest - (Date.parse(n.updatedAt ?? "") || 0);
      if (newest > 0 && age < 7 * 24 * 3600 * 1000) {
        score += 8;
        reasons.push("最近更新");
      }
      if (reasons.length === 0) reasons.push("有图的卡里相对靠前");
      return { nodeId: n.id, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.nodeId - b.nodeId)
    .slice(0, cap);
}

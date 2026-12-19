// Shot rhythm analysis + export preflight （镜头节奏分析 / 导出
// 预检， v1.2.4). Rhythm reads the timeline's shot durations and
// says whether the cut breathes evenly or lurches; preflight scans
// the whole board before an export and lists what would ship
// broken (shots without pictures, characters without a final,
// empty prompts) so the export menu can warn before, not after.

export interface RhythmReport {
  shotCount: number;
  totalSec: number;
  avgSec: number;
  medianSec: number;
  longestSec: number;
  shortestSec: number;
  /** Index of the longest shot (0-based), -1 when empty. */
  longestIndex: number;
  /** Coefficient of variation: stdev / mean. 0 = metronome. */
  variation: number;
  verdict: string;
}

export function analyzeShotRhythm(durations: number[]): RhythmReport {
  const clean = durations.filter((d) => Number.isFinite(d) && d > 0);
  if (clean.length === 0) {
    return {
      shotCount: 0, totalSec: 0, avgSec: 0, medianSec: 0,
      longestSec: 0, shortestSec: 0, longestIndex: -1,
      variation: 0, verdict: "还没有带时长的镜头",
    };
  }
  const total = clean.reduce((a, b) => a + b, 0);
  const avg = total / clean.length;
  const sorted = [...clean].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? (sorted[mid] ?? avg)
      : ((sorted[mid - 1] ?? avg) + (sorted[mid] ?? avg)) / 2;
  const longest = Math.max(...clean);
  const shortest = Math.min(...clean);
  const variance =
    clean.reduce((sum, d) => sum + (d - avg) ** 2, 0) / clean.length;
  const variation = avg > 0 ? Math.sqrt(variance) / avg : 0;
  const verdict =
    clean.length < 3
      ? "镜头还少，节奏先不下结论"
      : variation <= 0.25
        ? "节奏均匀，剪辑点可预期"
        : variation <= 0.55
          ? "节奏有起伏，长短镜交替"
          : "节奏跳跃大，检查最长镜是否拖沓";
  return {
    shotCount: clean.length,
    totalSec: Math.round(total * 10) / 10,
    avgSec: Math.round(avg * 10) / 10,
    medianSec: Math.round(median * 10) / 10,
    longestSec: longest,
    shortestSec: shortest,
    longestIndex: clean.indexOf(longest),
    variation: Math.round(variation * 100) / 100,
    verdict,
  };
}

export interface PreflightIssue {
  nodeId: number;
  title: string;
  problem: string;
}

export interface PreflightReport {
  ok: boolean;
  issues: PreflightIssue[];
  summary: string;
}

interface PreflightNode {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
  imageBlobKey?: string | null;
}

/** Scan a board for export blockers. Only real gaps count: a shot
 *  with no picture and no linked frame, a character/subject with
 *  no final image, a prompt card with an empty prompt, a shot
 *  missing its duration. Hidden cards are skipped (they are not
 *  part of the deliverable). */
export function exportPreflight(
  nodes: PreflightNode[],
  linkedImageIds: Set<number> = new Set(),
): PreflightReport {
  const issues: PreflightIssue[] = [];
  for (const node of nodes) {
    if (node.data.hidden === "1") continue;
    const title = node.title || "未命名";
    const hasImage = Boolean(node.imageBlobKey) || linkedImageIds.has(node.id);
    if (node.kind === "shot") {
      if (!hasImage && !node.data.firstFrameId) {
        issues.push({ nodeId: node.id, title, problem: "镜头还没有画面/首帧" });
      }
      if (!(node.data.duration ?? "").trim()) {
        issues.push({ nodeId: node.id, title, problem: "镜头没填时长" });
      }
    } else if (node.kind === "character" || node.kind === "subject") {
      if (!hasImage) {
        issues.push({ nodeId: node.id, title, problem: "主体还没有定稿图" });
      }
    } else if (node.kind === "prompt") {
      if (!(node.data.prompt ?? "").trim()) {
        issues.push({ nodeId: node.id, title, problem: "提示词是空的" });
      }
    }
  }
  return {
    ok: issues.length === 0,
    issues,
    summary:
      issues.length === 0
        ? "导出预检通过"
        : `导出预检：${issues.length} 处待补（${issues
            .slice(0, 2)
            .map((i) => `「${i.title}」${i.problem}`)
            .join("；")}${issues.length > 2 ? "…" : ""}）`,
  };
}

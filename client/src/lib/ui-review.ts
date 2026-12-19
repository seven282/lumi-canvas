// Design review mode （设计评审模式， v1.3.2): one score + verdict
// aggregated from the rule critique, walkthrough checklist, state
// matrix and variant matrix, plus a Markdown 评审报告 export.
// The editor's review mode hides the editing panels and walks the
// findings; this module owns the maths so it stays testable.
import type { UiDesign } from "./ui-design";
import { critiqueDesign, type UiFinding } from "./ui-critique";
import { checklistProgress, designChecklist } from "./ui-checklist";
import { stateMatrix } from "./ui-state-matrix";
import { variantMatrixSummary } from "./ui-variant-matrix";

export interface UiReview {
  /** 0..100, deductions per finding severity + checklist gaps. */
  score: number;
  grade: string;
  verdict: string;
  findings: UiFinding[];
  highCount: number;
  checklistDone: number;
  checklistTotal: number;
  missingStates: string[];
}

const SEVERITY_COST = { high: 12, medium: 6, low: 2 } as const;

export function uiReview(design: UiDesign): UiReview {
  const findings = critiqueDesign(design);
  const checklist = designChecklist(design, design.checklist ?? {});
  const progress = checklistProgress(checklist);
  const missingStates = stateMatrix(design).flatMap((row) =>
    row.missing.map((s) => `${row.label}缺${s === "pressed" ? "按下" : s === "disabled" ? "禁用" : "默认"}态`),
  );
  let score = 100;
  for (const finding of findings) score -= SEVERITY_COST[finding.severity];
  score -= (progress.total - progress.done) * 3;
  score -= Math.min(missingStates.length * 2, 10);
  score = Math.max(0, Math.min(100, score));
  const grade =
    score >= 90 ? "可交付" : score >= 75 ? "接近交付" : score >= 55 ? "要返工" : "先大改";
  const highCount = findings.filter((f) => f.severity === "high").length;
  const verdict =
    findings.length === 0 && progress.done === progress.total
      ? "规则检查与走查清单全过，可以交付开发"
      : `${findings.length} 条规则问题（重要 ${highCount}）· 走查 ${progress.done}/${progress.total}` +
        (missingStates.length ? ` · ${missingStates.length} 个状态缺失` : "");
  return {
    score,
    grade,
    verdict,
    findings,
    highCount,
    checklistDone: progress.done,
    checklistTotal: progress.total,
    missingStates,
  };
}

/** Markdown review report for handing to a teammate / developer. */
export function buildReviewReport(
  design: UiDesign,
  title: string,
  dateLabel: string,
): string {
  const review = uiReview(design);
  const checklist = designChecklist(design, design.checklist ?? {});
  const lines = [
    `# 设计评审报告 · ${title || design.name || "UI 设计"}`,
    "",
    `- 日期：${dateLabel}`,
    `- 画板：${design.frame.w}×${design.frame.h} · ${design.elements.length} 个元素`,
    `- 评分：${review.score} 分（${review.grade}）`,
    `- 结论：${review.verdict}`,
    `- 变体：${variantMatrixSummary(design)}`,
    "",
    "## 规则问题（iOS HIG + 去 AI 味）",
    "",
  ];
  if (review.findings.length === 0) {
    lines.push("无。");
  } else {
    for (const f of review.findings) {
      const sev = f.severity === "high" ? "重要" : f.severity === "medium" ? "建议" : "打磨";
      lines.push(`- [${sev}·${f.category === "hig" ? "HIG" : "AI味"}] ${f.title}：${f.detail}`);
    }
  }
  lines.push("", "## 走查清单", "");
  for (const item of checklist) {
    lines.push(`- ${item.pass ? "✓" : "✗"} ${item.label}：${item.detail}`);
  }
  if (review.missingStates.length > 0) {
    lines.push("", "## 缺失状态", "", ...review.missingStates.map((s) => `- ${s}`));
  }
  lines.push("");
  return lines.join("\n");
}

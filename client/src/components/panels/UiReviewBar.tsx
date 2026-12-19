// Design review bar （设计评审模式， v1.3.2): shown at the editor's
// bottom in review mode (editing panels hidden) — score, verdict,
// findings walk (tap to locate the element), and 评审报告 export.
import { useState } from "react";
import { ClipboardCheck, Download } from "lucide-react";
import type { UiDesign } from "../../lib/ui-design";
import { buildReviewReport, uiReview } from "../../lib/ui-review";

export function UiReviewBar(props: {
  design: UiDesign;
  title: string;
  onSelectElement: (id: string) => void;
  downloadText: (filename: string, text: string, mime?: string) => void;
  showNotice: (text: string) => void;
}) {
  const review = uiReview(props.design);
  const [index, setIndex] = useState(0);
  const current = review.findings[Math.min(index, review.findings.length - 1)];
  const step = (dir: -1 | 1) => {
    if (review.findings.length === 0) return;
    const next =
      (Math.min(index, review.findings.length - 1) + dir + review.findings.length) %
      review.findings.length;
    setIndex(next);
    const finding = review.findings[next];
    if (finding?.targetId) props.onSelectElement(finding.targetId);
  };
  return (
    <div
      className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2 pb-safe-offset-2"
      role="group"
      aria-label="设计评审"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <ClipboardCheck size={15} className="shrink-0 text-[var(--accent)]" />
        <span className="text-sm font-semibold tabular-nums">
          评审 {review.score} 分 · {review.grade}
        </span>
        <span className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--dim)]">
          {review.verdict}
        </span>
        <button
          type="button"
          aria-label="导出设计评审报告 Markdown"
          className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)]"
          onClick={() => {
            props.downloadText(
              `${props.title || props.design.name || "ui-design"}-评审报告.md`,
              buildReviewReport(
                props.design,
                props.title,
                new Date().toLocaleDateString("zh-CN"),
              ),
              "text/markdown",
            );
            props.showNotice("评审报告已导出，可发给开发或队友对照改");
          }}
        >
          <Download size={12} /> 评审报告
        </button>
      </div>
      {current ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`text-xs font-semibold ${
              current.severity === "high"
                ? "text-[var(--danger)]"
                : current.severity === "medium"
                  ? "text-[var(--warning)]"
                  : "text-[var(--dim)]"
            }`}
          >
            {Math.min(index, review.findings.length - 1) + 1}/{review.findings.length}{" "}
            {current.severity === "high" ? "重要" : current.severity === "medium" ? "建议" : "打磨"}
          </span>
          <button
            type="button"
            aria-label={`定位评审问题：${current.title}`}
            className="min-w-0 flex-1 text-left text-xs leading-relaxed"
            onClick={() => current.targetId && props.onSelectElement(current.targetId)}
          >
            <span className="font-medium">{current.title}</span>
            <span className="text-[var(--dim)]">：{current.detail}</span>
          </button>
          <button
            type="button"
            aria-label="上一条评审问题"
            className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
            onClick={() => step(-1)}
          >
            上一条
          </button>
          <button
            type="button"
            aria-label="下一条评审问题"
            className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
            onClick={() => step(1)}
          >
            下一条
          </button>
        </div>
      ) : (
        <p className="mt-1 text-xs text-[var(--dim)]">规则问题清零，走查清单在右侧「走查」页签逐项确认。</p>
      )}
    </div>
  );
}

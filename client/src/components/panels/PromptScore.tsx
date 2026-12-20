// Prompt score （提示词评分， v1.2.9 split from AiPanels): score,
// grade and the missing dimensions, live under the instruction box.
import { Gauge } from "lucide-react";
import { scorePrompt } from "../../lib/prompt-score";

export function PromptScore(props: { text: string }) {
  if (!props.text.trim()) return null;
  const result = scorePrompt(props.text);
  return (
    <div
      className="mt-2 rounded-card bg-[var(--surface-2)] px-3 py-2"
      role="group"
      aria-label={`提示词评分 ${result.score} 分，${result.grade}`}
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <Gauge size={13} className="shrink-0 text-[var(--accent)]" />
        提示词评分 {result.score} 分 · {result.grade}
        <span className="font-normal text-[var(--dim)]">
          {result.dimensions
            .map((d) => `${d.hit ? "✓" : "·"}${d.label}`)
            .join(" ")}
        </span>
      </p>
      {result.suggestions.length > 0 && (
        <p className="pt-0.5 text-caption leading-relaxed text-[var(--dim)]">
          还可以补：{result.suggestions.join("；")}
        </p>
      )}
    </div>
  );
}

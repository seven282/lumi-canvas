// Prompt score （提示词评分， v1.2.9 split from AiPanels): score,
// grade and the missing dimensions, live under the instruction box.
import { Gauge } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { scorePrompt } from "../../lib/prompt-score";

export function PromptScore(props: { text: string }) {
  if (!props.text.trim()) return null;
  const result = scorePrompt(props.text);
  return (
    <div
      className="mt-2 rounded-card bg-surface-2 px-3 py-2"
      role="group"
      aria-label={`提示词评分 ${result.score} 分，${result.grade}`}
    >
      <p className="ui-row-title">
        <Gauge size={ICON_SIZE.xs} className="shrink-0 text-accent" />
        提示词评分 {result.score} 分 · {result.grade}
        <span className="font-normal text-dim">
          {result.dimensions
            .map((d) => `${d.hit ? "✓" : "·"}${d.label}`)
            .join(" ")}
        </span>
      </p>
      {result.suggestions.length > 0 && (
        <p className="pt-0.5 text-xs leading-relaxed text-dim">
          还可以补：{result.suggestions.join("；")}
        </p>
      )}
    </div>
  );
}

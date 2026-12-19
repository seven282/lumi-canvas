// Prompt A/B test fold （提示词 A/B 测试， v1.3.0) inside the
// generate panel: A is the instruction above, B is typed here; both
// are scored with the same checklist, then generated as a pair via
// the queue so the two results land side by side for a visual pick.
import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { comparePrompts } from "../../lib/prompt-ab";
import { AdvancedFold, Spinner } from "../ui";
import { FIELDS } from "../../lib/fields";

export function PromptAbTest(props: {
  instructionA: string;
  busy: boolean;
  onRun: (instructionB: string) => void;
}) {
  const [instructionB, setInstructionB] = useState("");
  const comparison = comparePrompts(props.instructionA, instructionB);
  const canRun =
    comparison.winner !== "empty" &&
    props.instructionA.trim() !== instructionB.trim() &&
    !props.busy;
  return (
    <AdvancedFold label="提示词 A/B 测试" hint="两句各生成一张比">
      <div className="flex flex-col gap-2">
        <p className="text-xs leading-relaxed text-[var(--dim)]">
          A 是上面的生成要求，在这里写 B 版。先看评分差在哪，再各生成一张，
          两张图会以「A 版 / B 版」落到画布上挨着比。
        </p>
        <textarea
          aria-label="B 版生成要求"
          {...FIELDS.generateFromCard.instruction}
          rows={2}
          className="w-full resize-none rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
          value={instructionB}
          placeholder="B 版要求，如：同一只小鹿挥手，黄昏暖光，森林背景"
          onChange={(e) => setInstructionB(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2" aria-label="A B 评分对比">
          {[comparison.a, comparison.b].map((side) => (
            <div
              key={side.key}
              className={`rounded-xl p-2.5 ${
                comparison.winner === side.key
                  ? "bg-[var(--accent-soft)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              <p className="text-[13px] font-semibold">
                {side.key} 版 · {side.score.score} 分
                <span className="ml-1 font-normal text-[var(--dim)]">
                  {side.score.grade}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--dim)]">
                {side.onlyHits.length > 0
                  ? `独有：${side.onlyHits.join("、")}`
                  : side.instruction
                    ? "没有独有维度"
                    : "还没写"}
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-[var(--dim)]" role="status">
          {comparison.verdict}
        </p>
        <button
          type="button"
          aria-label="A B 各生成一张对比"
          disabled={!canRun}
          className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          onClick={() => props.onRun(instructionB.trim())}
        >
          {props.busy ? <Spinner size={15} /> : <FlaskConical size={15} />}
          A / B 各生成一张
        </button>
      </div>
    </AdvancedFold>
  );
}

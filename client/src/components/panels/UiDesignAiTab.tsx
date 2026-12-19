// UI editor AI tab （一句话改稿/品评， v1.4.0 split from
// UiDesign.tsx): same editor state object as the left panel.
import type { ReactNode } from "react";
import { Sparkles, Wand2 } from "lucide-react";
import { Spinner } from "../ui";
import { FIELDS } from "../../lib/fields";
import type { useUiDesignEditor } from "../../hooks/useUiDesignEditor";

export function UiDesignAiTab(props: {
  ed: ReturnType<typeof useUiDesignEditor>;
  inputCls: string;
  renderFindings: () => ReactNode;
}) {
  const { aiText, setAiText, aiError, setAiError, aiBusy, aiFindings, aiSummary, runCritique, runAiRevise, runAiCritique } = props.ed;
  const { inputCls, renderFindings } = props;
  return (
          <div className="flex flex-col gap-3 pt-1">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
              一句话改稿
              <textarea {...FIELDS.reviseUiDesign.instruction} aria-label="AI 改稿要求" rows={3} className={inputCls} value={aiText}
                placeholder="如：改成记账 App 首页，主色换绿色，加本月支出图表和底部标签栏"
                onChange={(e) => { setAiText(e.target.value); setAiError(""); }} />
            {aiError && <p role="alert" className="text-xs text-[var(--danger)]">{aiError}</p>}
            </label>
            <button type="button" aria-label="AI 改稿" disabled={!aiText.trim() || aiBusy != null}
              className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              onClick={() => void runAiRevise()}>
              {aiBusy === "revise" ? <Spinner size={15} /> : <Wand2 size={15} />}
              AI 改稿
            </button>
            <button type="button" aria-label="AI 品评" disabled={aiBusy != null}
              className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium disabled:opacity-50"
              onClick={() => void runAiCritique()}>
              {aiBusy === "critique" ? <Spinner size={15} /> : <Sparkles size={15} />}
              AI 品评
            </button>
            <button type="button" aria-label="规则品评检查" className="rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium" onClick={runCritique}>
              规则检查（iOS HIG + 去 AI 味）
            </button>
            {aiSummary && <p className="rounded-[14px] bg-[var(--accent-soft)] p-3 text-sm leading-relaxed">{aiSummary}</p>}
            {aiFindings.map((f, i) => (
              <div key={i} className="rounded-[14px] bg-[var(--surface-2)] p-3">
                <p className="text-sm font-semibold">
                  <span className={f.severity === "high" ? "text-[var(--danger)]" : f.severity === "medium" ? "text-[var(--warning)]" : "text-[var(--dim)]"}>
                    {f.severity === "high" ? "重要" : f.severity === "medium" ? "建议" : "打磨"}
                  </span>{" "}{f.title}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</p>
              </div>
            ))}
            {renderFindings()}
          </div>
  );
}

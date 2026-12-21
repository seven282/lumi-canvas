// UI editor AI tab （一句话改稿/品评， v1.4.0 split from
// UiDesign.tsx): same editor state object as the left panel.
import type { ReactNode } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Sparkles, Wand2 } from "lucide-react";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Feedback";
import { Textarea } from "../ui/Input";
import { Field } from "../ui/Form";
import { FIELDS } from "../../lib/fields";
import type { useUiDesignEditor } from "../../hooks/useUiDesignEditor";

export function UiDesignAiTab(props: {
  ed: ReturnType<typeof useUiDesignEditor>;
  renderFindings: () => ReactNode;
}) {
  const { aiText, setAiText, aiError, setAiError, aiBusy, aiFindings, aiSummary, runCritique, runAiRevise, runAiCritique } = props.ed;
  const { renderFindings } = props;
  return (
          <div className="flex flex-col gap-3 pt-1">
            <Field label="一句话改稿">
              <Textarea variant="dense" {...FIELDS.reviseUiDesign.instruction} aria-label="AI 改稿要求" rows={3} value={aiText} placeholder="如：改成记账 App 首页，主色换绿色，加本月支出图表和底部标签栏" error={aiError || undefined} onChange={(e) => { setAiText(e.target.value); setAiError(""); }} />
            </Field>
            <Button variant="primary"  aria-label="AI 改稿" disabled={!aiText.trim() || aiBusy != null}
              onClick={() => void runAiRevise()}>
              {aiBusy === "revise" ? <Spinner size={ICON_SIZE.sm} /> : <Wand2 size={ICON_SIZE.sm} />}
              AI 改稿
            </Button>
            <Button variant="ghost"  aria-label="AI 品评" disabled={aiBusy != null}
              onClick={() => void runAiCritique()}>
              {aiBusy === "critique" ? <Spinner size={ICON_SIZE.sm} /> : <Sparkles size={ICON_SIZE.sm} />}
              AI 品评
            </Button>
            <Button variant="ghost"  aria-label="规则品评检查"  onClick={runCritique}>
              规则检查（iOS HIG + 去 AI 味）
            </Button>
            {aiSummary && <p className="r-md bg-accent-soft p-3 text-sm leading-relaxed">{aiSummary}</p>}
            {aiFindings.map((f, i) => (
              <div key={i} className="r-md bg-surface-2 p-3">
                <p className="text-sm font-semibold">
                  <span className={f.severity === "high" ? "text-danger" : f.severity === "medium" ? "text-warning" : "text-dim"}>
                    {f.severity === "high" ? "重要" : f.severity === "medium" ? "建议" : "打磨"}
                  </span>{" "}{f.title}
                </p>
                <p className="mt-1 text-label leading-relaxed text-dim">{f.detail}</p>
              </div>
            ))}
            {renderFindings()}
          </div>
  );
}

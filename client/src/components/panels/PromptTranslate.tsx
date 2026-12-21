// Prompt translation fold （提示词翻译， v1.3.2): translate the
// current instruction between 中/英/日/韩 via the server action,
// preview the result, then replace the input or copy it. Default
// direction follows the detected language of what's typed.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Languages } from "lucide-react";
import { api } from "../../api";
import {
TRANSLATE_TARGETS,
canTranslate,
defaultTranslateTarget,
translateTargetLabel,
type TranslateTarget,
} from "../../lib/prompt-translate";
import { Button } from "../ui/Button";
import { AdvancedFold } from "../ui/Controls";
import { Chip } from "../ui/Form";
import { Spinner } from "../ui/Feedback";
import { copyText } from "../../lib/app-shared";

export function PromptTranslate(props: {
  instruction: string;
  onReplace: (text: string) => void;
  showNotice: (text: string) => void;
}) {
  const [target, setTarget] = useState<TranslateTarget | null>(null);
  const [result, setResult] = useState("");
  const effectiveTarget = target ?? defaultTranslateTarget(props.instruction);
  const translate = useMutation({
    mutationFn: () =>
      api.translatePrompt({
        text: props.instruction.trim(),
        target: effectiveTarget,
      }),
    onSuccess: (r) => setResult(r.text),
    onError: (e) =>
      props.showNotice(e instanceof Error ? e.message : "翻译失败，请再试一次"),
  });
  if (!canTranslate(props.instruction)) return null;
  return (
    <AdvancedFold label="提示词翻译" hint={`译成${translateTargetLabel(effectiveTarget)}`}>
      <div className="space-y-2" aria-label="提示词翻译">
        <div className="wrap-row" role="group" aria-label="选择翻译目标语言">
          <span className="flex items-center gap-1 text-caption font-medium text-dim">
            <Languages size={13} /> 译成
          </span>
          {TRANSLATE_TARGETS.map((t) => (
            <Chip
              key={t.key}
              label={t.label}
              ariaLabel={`把提示词译成${t.label}（${t.hint}）`}
              pressed={effectiveTarget === t.key}
              onClick={() => {
                setTarget(t.key);
                setResult("");
              }}
            />
          ))}
          <Button variant="primary" size="sm" className="gap-1"
            aria-label={`翻译当前提示词为${translateTargetLabel(effectiveTarget)}`}
            disabled={translate.isPending}
            onClick={() => translate.mutate()}
          >
            {translate.isPending ? <Spinner size={13} /> : null}
            {translate.isPending ? "翻译中…" : "翻译"}
          </Button>
        </div>
        {result && (
          <div className="rounded-card bg-surface-2 p-2.5 text-xs leading-relaxed">
            <p className="break-words">{result}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button variant="surface" size="sm" className="text-accent"
                aria-label="用译文替换当前提示词"
                onClick={() => {
                  props.onReplace(result);
                  setResult("");
                  props.showNotice("已换译文，原文在历史里");
                }}
              >
                替换当前提示词
              </Button>
              <Button variant="surface" size="sm" className="text-accent"
                aria-label="复制译文"
                onClick={() => {
                  void copyText(result).then((ok) =>
                    props.showNotice(
                      ok ? "译文已复制" : "复制失败，长按译文手动复制",
                    ),
                  );
                }}
              >
                复制译文
              </Button>
            </div>
          </div>
        )}
      </div>
    </AdvancedFold>
  );
}

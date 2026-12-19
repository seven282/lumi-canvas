// Structured prompt fold （提示词结构化编辑， v1.3.4): the current
// instruction split into 主体/场景/动作/风格/光线/镜头 fields inside
// the generate panel. Editing a field rewrites the instruction
// itself, so the input above, history and generation stay in sync.
import {
  PROMPT_FIELDS,
  composeStructuredPrompt,
  parseStructuredPrompt,
  structuredSummary,
  type PromptFieldKey,
} from "../../lib/prompt-structured";
import { AdvancedFold } from "../ui";

export function PromptStructured(props: {
  instruction: string;
  onReplace: (text: string) => void;
}) {
  const fields = parseStructuredPrompt(props.instruction);
  const setField = (key: PromptFieldKey, value: string) => {
    props.onReplace(composeStructuredPrompt({ ...fields, [key]: value }));
  };
  return (
    <AdvancedFold label="结构化编辑" hint={structuredSummary(fields)}>
      <div className="grid grid-cols-2 gap-1.5" aria-label="提示词结构化编辑">
        {PROMPT_FIELDS.map((field) => (
          <label
            key={field.key}
            className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]"
          >
            {field.label}
            <input
              aria-label={`结构化提示词：${field.label}`}
              value={fields[field.key]}
              placeholder={field.placeholder}
              onChange={(e) => setField(field.key, e.target.value)}
              className="w-full min-w-0 rounded-[10px] border border-transparent bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px] text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
            />
          </label>
        ))}
      </div>
      <p className="pt-1.5 text-xs leading-relaxed text-[var(--dim)]">
        填哪格拼哪格，直接写进上面的要求里；只填主体时不加标签，和手写一样。
      </p>
    </AdvancedFold>
  );
}

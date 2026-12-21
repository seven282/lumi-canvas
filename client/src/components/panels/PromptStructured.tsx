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
import { AdvancedFold } from "../ui/Controls";
import { Input } from "../ui/Input";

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
            className="flex min-w-0 flex-col gap-1 text-label font-medium text-dim"
          >
            {field.label}
            <Input variant="dense" aria-label={`结构化提示词：${field.label}`} value={fields[field.key]} placeholder={field.placeholder} onChange={(e) => setField(field.key, e.target.value)} className="min-w-0 text-text" />
          </label>
        ))}
      </div>
      <p className="pt-1.5 text-xs leading-relaxed text-dim">
        填哪格拼哪格，直接写进上面的要求里；只填主体时不加标签，和手写一样。
      </p>
    </AdvancedFold>
  );
}

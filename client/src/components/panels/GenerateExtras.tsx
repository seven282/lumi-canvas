// Generate panel extras （模板变量 / 风格与构图预设， v1.2.5 split
// from AiPanels): suffix-preset folds and template-variable inputs,
// shared shape so style and composition behave identically.
import { STYLE_PRESETS, activeStylePreset, applyStylePreset } from "../../lib/style-presets";
import {
COMPOSITION_PRESETS,
activeCompositionPreset,
applyCompositionPreset,
type TemplateVar,
} from "../../lib/prompt-template";
import {
STYLE_TRANSFER_PRESETS,
activeStyleTransfer,
applyStyleTransfer,
} from "../../lib/style-transfer";
import { AdvancedFold, Chip } from "../ui";

export function TemplateVarsField(props: {
  vars: TemplateVar[];
  values: Record<string, string>;
  missing: string[];
  onChange: (name: string, value: string) => void;
  onInsertExample: () => void;
}) {
  if (props.vars.length === 0) {
    return (
      <button type="button" aria-label="插入提示词模板变量示例"
        onClick={props.onInsertExample}
        className="mt-1.5 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--dim)]">
        插入模板变量 {"{{表情}}"} {"{{背景}}"}
      </button>
    );
  }
  return (
    <div className="mt-2 space-y-1.5 rounded-2xl bg-[var(--surface-2)] p-2.5" aria-label="提示词模板变量">
      <p className="text-[11px] font-medium text-[var(--dim)]">模板变量 · 填好再生成，模板本身会进历史方便复用</p>
      {props.vars.map((v) => (
        <label key={v.name} className="flex items-center gap-2 text-[13px]">
          <span className="w-20 shrink-0 truncate font-medium">{v.name}</span>
          <input
            aria-label={`模板变量 ${v.name}`}
            value={props.values[v.name] ?? ""}
            onChange={(e) => props.onChange(v.name, e.target.value)}
            placeholder={v.defaultValue ? `默认：${v.defaultValue}` : `填${v.name}`}
            className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface)] px-3 py-1.5 text-[13px] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
          />
        </label>
      ))}
      {props.missing.length > 0 && (
        <p className="text-xs text-[var(--warning)]">还差：{props.missing.join("、")}</p>
      )}
    </div>
  );
}

export function SuffixPresetFolds(props: {
  instruction: string;
  onInstruction: (next: string) => void;
}) {
  const { instruction, onInstruction } = props;
  return (
    <>
      <AdvancedFold hint={`风格预设库${activeStylePreset(instruction) ? ` · ${activeStylePreset(instruction)?.label}` : ""}`}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="风格预设库">
          {STYLE_PRESETS.map((preset) => (
            <Chip
              key={preset.key}
              label={preset.label}
              ariaLabel={`${activeStylePreset(instruction)?.key === preset.key ? "移除" : "套用"}风格预设：${preset.label}`}
              pressed={activeStylePreset(instruction)?.key === preset.key}
              onClick={() => onInstruction(applyStylePreset(instruction, preset))}
            />
          ))}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
          点选把风格词缀加到补充要求末尾，换一个自动替换，再点一次移除。
        </p>
      </AdvancedFold>
      <AdvancedFold hint={`风格迁移预设${activeStyleTransfer(instruction) ? ` · ${activeStyleTransfer(instruction)?.label}` : ""}`}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="风格迁移预设">
          {STYLE_TRANSFER_PRESETS.map((preset) => (
            <Chip
              key={preset.key}
              label={preset.label}
              ariaLabel={`${activeStyleTransfer(instruction)?.key === preset.key ? "移除" : "套用"}风格迁移：${preset.label}，保持主体构图姿势不变`}
              pressed={activeStyleTransfer(instruction)?.key === preset.key}
              onClick={() => onInstruction(applyStyleTransfer(instruction, preset))}
            />
          ))}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
          保持主体、构图、姿势不变，只换画风介质；换一个自动替换，再点一次移除。
        </p>
      </AdvancedFold>
      <AdvancedFold hint={`构图预设${activeCompositionPreset(instruction) ? ` · ${activeCompositionPreset(instruction)?.label}` : ""}`}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="构图预设">
          {COMPOSITION_PRESETS.map((preset) => (
            <Chip
              key={preset.key}
              label={preset.label}
              ariaLabel={`${activeCompositionPreset(instruction)?.key === preset.key ? "移除" : "套用"}构图预设：${preset.label}`}
              pressed={activeCompositionPreset(instruction)?.key === preset.key}
              onClick={() => onInstruction(applyCompositionPreset(instruction, preset))}
            />
          ))}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
          点选把构图词缀加到补充要求末尾（特写/全身/三分法…），换一个自动替换，再点一次移除；可与风格预设叠加。
        </p>
      </AdvancedFold>
    </>
  );
}

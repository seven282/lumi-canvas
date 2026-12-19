// Reference-weight + style-strength sliders （参考图权重 /
// 风格强度， v1.2.7): two range inputs composing prompt language
// via lib/gen-strength. Defaults (70/50) compose nothing.
import { AdvancedFold } from "../ui";
import {
DEFAULT_GEN_STRENGTH,
strengthLabel,
type GenStrength,
} from "../../lib/gen-strength";

function StrengthSlider(props: {
  label: string;
  hint: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[13px]">
        <span className="font-medium">{props.label}</span>
        <span className="tabular-nums text-[var(--dim)]">
          {props.value} · {strengthLabel(props.value)}
        </span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={props.value}
        disabled={props.disabled}
        aria-label={`${props.label}，当前 ${props.value}`}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="mt-1 w-full accent-[var(--accent)] disabled:opacity-40"
      />
      <span className="text-[11px] leading-relaxed text-[var(--dim)]">
        {props.hint}
      </span>
    </label>
  );
}

export function StrengthSliders(props: {
  strength: GenStrength;
  useReference: boolean;
  hasReference: boolean;
  onChange: (next: GenStrength) => void;
}) {
  const { strength } = props;
  const changed =
    strength.referenceWeight !== DEFAULT_GEN_STRENGTH.referenceWeight ||
    strength.styleStrength !== DEFAULT_GEN_STRENGTH.styleStrength;
  return (
    <AdvancedFold
      hint={`参考权重与风格强度${changed ? ` · 参考 ${strength.referenceWeight} / 风格 ${strength.styleStrength}` : ""}`}
    >
      <div className="space-y-3">
        <StrengthSlider
          label="参考图权重"
          hint={
            props.hasReference
              ? "越高越严格贴合参考图的身份、比例与配色；越低越自由发挥。默认 70 不加额外要求。"
              : "这张卡还没有参考图，权重暂时不起作用；先放定稿图或连一张参考图。"
          }
          value={strength.referenceWeight}
          disabled={!props.hasReference || !props.useReference}
          onChange={(v) =>
            props.onChange({ ...strength, referenceWeight: v })
          }
        />
        <StrengthSlider
          label="风格强度"
          hint="越高风格越浓烈夸张，越低越朴素克制。默认 50 不加额外要求。"
          value={strength.styleStrength}
          onChange={(v) => props.onChange({ ...strength, styleStrength: v })}
        />
        {changed && (
          <button
            type="button"
            aria-label="恢复默认参考权重与风格强度"
            onClick={() => props.onChange({ ...DEFAULT_GEN_STRENGTH })}
            className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium"
          >
            恢复默认（参考 70 / 风格 50）
          </button>
        )}
      </div>
    </AdvancedFold>
  );
}

// Reference-weight + style sliders （参考图权重 / 风格强度 /
// 风格参考权重， v1.2.7 + v1.4.4): defaults compose nothing.
import { AdvancedFold } from "../ui";
import { type CanvasNode } from "../../lib/types";
import { DEFAULT_GEN_STRENGTH, strengthLabel, type GenStrength } from "../../lib/gen-strength";

function StrengthSlider(props: {
  label: string; hint: string; value: number; disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[13px]">
        <span className="font-medium">{props.label}</span>
        <span className="tabular-nums text-[var(--dim)]">{props.value} · {strengthLabel(props.value)}</span>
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
      <span className="text-[11px] leading-relaxed text-[var(--dim)]">{props.hint}</span>
    </label>
  );
}

export function StrengthSliders(props: {
  strength: GenStrength;
  useReference: boolean;
  hasReference: boolean;
  onChange: (next: GenStrength) => void;
  /** Style-reference candidates: board cards carrying a picture. */
  styleCandidates: CanvasNode[];
  styleRefId: number | null;
  onStyleRefChange: (id: number | null) => void;
}) {
  const { strength } = props;
  const changed =
    strength.referenceWeight !== DEFAULT_GEN_STRENGTH.referenceWeight ||
    strength.styleStrength !== DEFAULT_GEN_STRENGTH.styleStrength ||
    strength.styleRefWeight !== DEFAULT_GEN_STRENGTH.styleRefWeight ||
    props.styleRefId != null;
  return (
    <AdvancedFold
      label="参考权重与风格参考"
      hint={changed ? `参考 ${strength.referenceWeight} / 风格 ${strength.styleStrength}${props.styleRefId != null ? ` / 风格参考 ${strength.styleRefWeight}` : ""}` : "70"}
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
          onChange={(v) => props.onChange({ ...strength, referenceWeight: v })}
        />
        <StrengthSlider
          label="风格强度"
          hint="越高风格越浓烈夸张，越低越朴素克制。默认 50 不加额外要求。"
          value={strength.styleStrength}
          onChange={(v) => props.onChange({ ...strength, styleStrength: v })}
        />
        <label className="block">
          <span className="text-[13px] font-medium">风格参考图</span>
          <select
            aria-label="选择风格参考图"
            value={props.styleRefId ?? ""}
            onChange={(e) => props.onStyleRefChange(e.target.value ? Number(e.target.value) : null)}
            className="mt-1 w-full rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]"
          >
            <option value="">不用风格参考</option>
            {props.styleCandidates.map((n) => (
              <option key={n.id} value={n.id}>{n.title || "未命名图片"}</option>
            ))}
          </select>
          <span className="text-[11px] leading-relaxed text-[var(--dim)]">只借画风不借主体，可与主体参考图同时用。</span>
        </label>
        {props.styleRefId != null && (
          <StrengthSlider
            label="风格参考权重"
            hint="越高越贴合参考画风。默认 50。"
            value={strength.styleRefWeight}
            onChange={(v) => props.onChange({ ...strength, styleRefWeight: v })}
          />
        )}
        {changed && (
          <button
            type="button"
            aria-label="恢复默认参考权重、风格强度与风格参考"
            onClick={() => { props.onChange({ ...DEFAULT_GEN_STRENGTH }); props.onStyleRefChange(null); }}
            className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium"
          >
            恢复默认（参考 70 / 风格 50 / 无风格参考）
          </button>
        )}
      </div>
    </AdvancedFold>
  );
}

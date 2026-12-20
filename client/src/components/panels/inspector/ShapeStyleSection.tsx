// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { shapeStyleOf, type ShapeStyle, shapeStyleData, SHAPE_TYPES } from "../../../lib/core";
import { TEXT_COLORS } from "../../../lib/text-style";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { ColorInput, Slider, SwatchButton, ToggleChip } from "../../ui";
import { type CanvasNode } from "../../../lib/types";

export function ShapeStyleSection(props: {
  data: Record<string, string>;
  node: CanvasNode;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setTextStyleOpen: Dispatch<SetStateAction<boolean>>;
  textStyleOpen: boolean;
}) {
  const { data, node, setData, setTextStyleOpen, textStyleOpen } = props;
  return (
    <>
        {node.kind === "shape" &&
          (() => {
            const style = shapeStyleOf(data);
            const apply = (patch: Partial<ShapeStyle>) =>
              setData((d) => ({ ...d, ...shapeStyleData({ ...shapeStyleOf(d), ...patch }) }));
            const colorRow = (field: "fill" | "stroke", label: string) => (
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <SwatchButton
                    aria-label={field === "fill" ? "无填充" : "无描边"}
                    aria-pressed={style[field] === ""}
                    onClick={() => apply({ [field]: "" })}
                    size={28}
                    style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)", borderColor: style[field] === "" ? "var(--text)" : "var(--border)" }}
                  />
                  {TEXT_COLORS.map((hex) => (
                    <SwatchButton
                      key={hex}
                      aria-label={`${label} ${hex}`}
                      aria-pressed={style[field] === hex}
                      onClick={() => apply({ [field]: hex })}
                      size={28}
                      style={{ background: hex, borderColor: style[field] === hex ? "var(--text)" : "var(--border)" }}
                    />
                  ))}
                  <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white" title={`自定义${label}`} style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                    +
                    <ColorInput aria-label={`自定义${label}`} className="absolute inset-0 cursor-pointer opacity-0" value={style[field] || "#2f8fc4"} onChange={(e) => apply({ [field]: e.target.value })} />
                  </label>
                </div>
              </div>
            );
            const slider = (label: string, value: number, min: number, max: number, unit: string, onChange: (v: number) => void) => (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <Slider label={label} min={min} max={max} value={value} onChange={onChange} />
                <span className="w-12 shrink-0 text-right text-[13px] tabular-nums">{value}{unit}</span>
              </div>
            );
            return (
              <InspectorSection title="图形样式" hint={SHAPE_TYPES.find((t) => t.key === style.shapeType)?.label} open={textStyleOpen} onToggle={() => setTextStyleOpen((o) => !o)}>
                <div className="flex flex-wrap gap-1.5">
                  {SHAPE_TYPES.map((t) => (
                    <ToggleChip
                      key={t.key}
                      aria-label={`改为${t.label}`}
                      aria-pressed={style.shapeType === t.key}
                      onClick={() => apply({ shapeType: t.key })}
                      active={style.shapeType === t.key} size="sm" className="px-3.5 py-1.5 text-[13px]"
                    >
                      {t.label}
                    </ToggleChip>
                  ))}
                </div>
                {colorRow("fill", "填充")}
                {colorRow("stroke", "描边")}
                {slider("描边宽", style.strokeWidth, 0, 16, "px", (v) => apply({ strokeWidth: v }))}
                {style.shapeType === "rect" && slider("圆角", style.radius, 0, 80, "px", (v) => apply({ radius: v }))}
                {slider("透明度", Math.round(style.opacity * 100), 5, 100, "%", (v) => apply({ opacity: v / 100 }))}
                {slider("旋转", Math.round(style.rotation), -180, 180, "°", (v) => apply({ rotation: v }))}
              </InspectorSection>
            );
          })()}
    </>
  );
}

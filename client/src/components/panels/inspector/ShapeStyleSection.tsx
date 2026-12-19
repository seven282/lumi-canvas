// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { shapeStyleOf, type ShapeStyle, shapeStyleData, SHAPE_TYPES } from "../../../lib/core";
import { TEXT_COLORS } from "../../../lib/text-style";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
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
                  <button
                    type="button"
                    aria-label={field === "fill" ? "无填充" : "无描边"}
                    aria-pressed={style[field] === ""}
                    onClick={() => apply({ [field]: "" })}
                    className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                    style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)", borderColor: style[field] === "" ? "var(--text)" : "var(--border)" }}
                  />
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`${label} ${hex}`}
                      aria-pressed={style[field] === hex}
                      onClick={() => apply({ [field]: hex })}
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{ background: hex, borderColor: style[field] === hex ? "var(--text)" : "var(--border)" }}
                    />
                  ))}
                  <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white" title={`自定义${label}`} style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                    +
                    <input type="color" aria-label={`自定义${label}`} className="absolute inset-0 cursor-pointer opacity-0" value={style[field] || "#2f8fc4"} onChange={(e) => apply({ [field]: e.target.value })} />
                  </label>
                </div>
              </div>
            );
            const slider = (label: string, value: number, min: number, max: number, unit: string, onChange: (v: number) => void) => (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <input type="range" aria-label={label} min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1" />
                <span className="w-12 shrink-0 text-right text-[13px] tabular-nums">{value}{unit}</span>
              </div>
            );
            return (
              <InspectorSection title="图形样式" hint={SHAPE_TYPES.find((t) => t.key === style.shapeType)?.label} open={textStyleOpen} onToggle={() => setTextStyleOpen((o) => !o)}>
                <div className="flex flex-wrap gap-1.5">
                  {SHAPE_TYPES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      aria-label={`改为${t.label}`}
                      aria-pressed={style.shapeType === t.key}
                      onClick={() => apply({ shapeType: t.key })}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${style.shapeType === t.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                    >
                      {t.label}
                    </button>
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

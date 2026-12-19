// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { textStyleOf, type TextStyle, textStyleData, TEXT_PRESETS, TEXT_COLORS } from "../../../lib/text-style";
import { Bold, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function TextStyleSection(props: {
  data: Record<string, string>;
  node: CanvasNode;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setTextStyleOpen: Dispatch<SetStateAction<boolean>>;
  textStyleOpen: boolean;
}) {
  const { data, node, setData, setTextStyleOpen, textStyleOpen } = props;
  return (
    <>
        {node.kind === "text" &&
          (() => {
            const style = textStyleOf(data);
            const apply = (patch: Partial<TextStyle>) =>
              setData((d) => ({
                ...d,
                ...textStyleData({ ...textStyleOf(d), ...patch }),
              }));
            const swatch = (
              hex: string,
              field: "color" | "bg",
              label: string,
            ) => (
              <button
                key={`${field}-${hex || "none"}`}
                type="button"
                aria-label={label}
                aria-pressed={style[field] === hex}
                title={label}
                onClick={() => apply({ [field]: hex, preset: "" })}
                className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex
                    ? hex
                    : "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                  borderColor:
                    style[field] === hex ? "var(--text)" : "var(--border)",
                }}
              />
            );
            return (
              <InspectorSection
                title="文字样式"
                hint={
                  TEXT_PRESETS.find((pr) => pr.key === style.preset)
                    ?.label ?? `${Math.round(style.fontSize)}px`
                }
                open={textStyleOpen}
                onToggle={() => setTextStyleOpen((o) => !o)}
              >
                <div className="flex flex-wrap gap-1.5">
                  {TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      aria-label={`套用${preset.label}预设`}
                      aria-pressed={style.preset === preset.key}
                      onClick={() =>
                        apply({ ...preset.style, preset: preset.key })
                      }
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
                        style.preset === preset.key
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    字号
                  </span>
                  <input
                    type="range"
                    aria-label="字号"
                    min={12}
                    max={96}
                    step={1}
                    value={Math.round(style.fontSize)}
                    onChange={(e) =>
                      apply({ fontSize: Number(e.target.value), preset: "" })
                    }
                    className="min-w-0 flex-1"
                  />
                  <span className="w-10 shrink-0 text-right text-[13px] tabular-nums">
                    {Math.round(style.fontSize)}px
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={style.bold ? "取消加粗" : "加粗"}
                    aria-pressed={style.bold}
                    onClick={() => apply({ bold: !style.bold, preset: "" })}
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      style.bold
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <Bold size={16} />
                  </button>
                  {(
                    [
                      ["left", AlignLeft, "左对齐"],
                      ["center", AlignCenter, "居中对齐"],
                      ["right", AlignRight, "右对齐"],
                    ] as const
                  ).map(([align, Icon, label]) => (
                    <button
                      key={align}
                      type="button"
                      aria-label={label}
                      aria-pressed={style.align === align}
                      onClick={() => apply({ align, preset: "" })}
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        style.align === align
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={style.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={style.stroke}
                    onClick={() =>
                      apply({ stroke: !style.stroke, preset: "" })
                    }
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                      style.stroke
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    描边
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    颜色
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "color", "跟随主题颜色")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "color", `文字颜色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义文字颜色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义文字颜色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.color || "#f96302"}
                        onChange={(e) =>
                          apply({ color: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    背景
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "bg", "无背景")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "bg", `背景色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义背景色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义背景色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.bg || "#000000"}
                        onChange={(e) =>
                          apply({ bg: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
              </InspectorSection>
            );
          })()}
    </>
  );
}

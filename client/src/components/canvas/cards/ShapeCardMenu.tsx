// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { SHAPE_TYPES, type ShapeStyle } from "../../../lib/card-layers";
import { TEXT_COLORS } from "../../../lib/text-style";
import { CONTENT_SHAPE_FILL, SWATCH_NONE, SWATCH_RAINBOW } from "../../../lib/tokens";
import { ColorInput, MenuItem, Slider, SwatchButton } from "../../ui";
import { Circle, Triangle, Diamond, MoveUpRight, Minus, Square } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type NodeCardProps } from "../NodeCard";

export function ShapeCardMenu(input: {
  barFlipped: boolean;
  isShape: boolean;
  props: NodeCardProps;
  setShapeMenu: Dispatch<SetStateAction<"type" | "fill" | "stroke" | null>>;
  shapeMenu: "type" | "fill" | "stroke" | null;
  shapeStyle: ShapeStyle;
}) {
  const { barFlipped, isShape, props, setShapeMenu, shapeMenu, shapeStyle } = input;
  return (
    <>
            {isShape && shapeMenu && (
              <div
                role="menu"
                aria-label={shapeMenu === "type" ? "图形类型" : shapeMenu === "fill" ? "填充色" : "描边色"}
                className={`dark-menu menu-panel absolute left-0 z-rail whitespace-normal ${barFlipped ? "menu-up-in bottom-full mb-1.5" : "menu-in top-full mt-1.5"}`}
                style={{ width: 232, transformOrigin: barFlipped ? "0 100%" : "0 0" }}
              >
                {shapeMenu === "type" &&
                  SHAPE_TYPES.map((t) => (
                    <MenuItem
                      key={t.key}
                      type="button"
                      role="menuitem"
                      aria-label={`改为${t.label}`}
                      aria-pressed={shapeStyle.shapeType === t.key}

                      onClick={() => { setShapeMenu(null); props.onShapeStyle({ shapeType: t.key }); }}
                    >
                      {t.key === "ellipse" ? <Circle size={15} /> : t.key === "triangle" ? <Triangle size={15} /> : t.key === "diamond" ? <Diamond size={15} /> : t.key === "arrow" ? <MoveUpRight size={15} /> : t.key === "line" ? <Minus size={15} /> : <Square size={15} />}
                      {t.label}
                    </MenuItem>
                  ))}
                {shapeMenu !== "type" && (
                  <div className="p-1.5">
                    <div className="wrap-row">
                      <SwatchButton
                        aria-label={shapeMenu === "fill" ? "无填充" : "无描边"}
                        aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === ""}
                        title={shapeMenu === "fill" ? "无填充" : "无描边"}
                        onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: "" } : { stroke: "" }); }}
                        size={32} className="min-h-0 h-8 border border-[var(--solid-border)]"
                        style={{ background: SWATCH_NONE }}
                      />
                      {TEXT_COLORS.map((hex) => (
                        <SwatchButton
                          key={hex}
                          aria-label={`${shapeMenu === "fill" ? "填充色" : "描边色"} ${hex}`}
                          aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex}
                          onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: hex } : { stroke: hex }); }}
                          size={32}
                          style={{ background: hex, borderColor: (shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex ? "var(--on-solid)" : "var(--solid-border)" }}
                        />
                      ))}
                      <label className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--solid-border)] text-label text-[var(--on-solid)]" title="自定义颜色" style={{ background: SWATCH_RAINBOW }}>
                        <span aria-hidden="true" className="drop-shadow">+</span>
                        <ColorInput
                          aria-label={shapeMenu === "fill" ? "自定义填充色" : "自定义描边色"}
                          className="absolute inset-0 cursor-pointer opacity-0"
                          value={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) || CONTENT_SHAPE_FILL}
                          onChange={(e) => props.onShapeStyle(shapeMenu === "fill" ? { fill: e.target.value } : { stroke: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 px-1">
                      <span className="w-12 shrink-0 text-xs text-[var(--on-solid-dim)]">{shapeMenu === "fill" ? "透明度" : "描边宽"}</span>
                      {shapeMenu === "fill" ? (
                        <Slider label="图形透明度" min={5} max={100} value={Math.round(shapeStyle.opacity * 100)} onChange={(v) => props.onShapeStyle({ opacity: v / 100 })} />
                      ) : (
                        <Slider label="描边宽度" min={0} max={16} value={shapeStyle.strokeWidth} onChange={(v) => props.onShapeStyle({ strokeWidth: v })} />
                      )}
                      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-[var(--on-solid-dim)]">
                        {shapeMenu === "fill" ? `${Math.round(shapeStyle.opacity * 100)}%` : `${shapeStyle.strokeWidth}px`}
                      </span>
                    </div>
                    {shapeStyle.shapeType === "rect" && (
                      <div className="mt-2 flex items-center gap-2 px-1">
                        <span className="w-12 shrink-0 text-xs text-[var(--on-solid-dim)]">圆角</span>
                        <Slider label="矩形圆角" min={0} max={80} value={shapeStyle.radius} onChange={(v) => props.onShapeStyle({ radius: v })} />
                        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-[var(--on-solid-dim)]">{shapeStyle.radius}px</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
    </>
  );
}

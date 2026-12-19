// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { SHAPE_TYPES, type ShapeStyle } from "../../../lib/core";
import { TEXT_COLORS } from "../../../lib/text-style";
import { MenuItem } from "../../ui";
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
                className={`dark-menu menu-panel absolute left-0 z-30 whitespace-normal ${barFlipped ? "menu-up-in bottom-full mb-1.5" : "menu-in top-full mt-1.5"}`}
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={shapeMenu === "fill" ? "无填充" : "无描边"}
                        aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === ""}
                        title={shapeMenu === "fill" ? "无填充" : "无描边"}
                        onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: "" } : { stroke: "" }); }}
                        className="h-8 w-8 min-h-0 rounded-full border border-white/30"
                        style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)" }}
                      />
                      {TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`${shapeMenu === "fill" ? "填充色" : "描边色"} ${hex}`}
                          aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex}
                          onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: hex } : { stroke: hex }); }}
                          className="color-swatch box-border h-8 w-8 min-h-0 shrink-0 rounded-full border-2 p-0"
                          style={{ background: hex, borderColor: (shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex ? "#fff" : "rgba(255,255,255,0.25)" }}
                        />
                      ))}
                      <label className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 text-[11px] text-white/85" title="自定义颜色" style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                        <span aria-hidden="true" className="drop-shadow">+</span>
                        <input
                          type="color"
                          aria-label={shapeMenu === "fill" ? "自定义填充色" : "自定义描边色"}
                          className="absolute inset-0 cursor-pointer opacity-0"
                          value={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) || "#2f8fc4"}
                          onChange={(e) => props.onShapeStyle(shapeMenu === "fill" ? { fill: e.target.value } : { stroke: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 px-1">
                      <span className="w-12 shrink-0 text-xs text-white/60">{shapeMenu === "fill" ? "透明度" : "描边宽"}</span>
                      {shapeMenu === "fill" ? (
                        <input type="range" aria-label="图形透明度" min={5} max={100} step={1} value={Math.round(shapeStyle.opacity * 100)} onChange={(e) => props.onShapeStyle({ opacity: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
                      ) : (
                        <input type="range" aria-label="描边宽度" min={0} max={16} step={1} value={shapeStyle.strokeWidth} onChange={(e) => props.onShapeStyle({ strokeWidth: Number(e.target.value) })} className="min-w-0 flex-1" />
                      )}
                      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-white/70">
                        {shapeMenu === "fill" ? `${Math.round(shapeStyle.opacity * 100)}%` : `${shapeStyle.strokeWidth}px`}
                      </span>
                    </div>
                    {shapeStyle.shapeType === "rect" && (
                      <div className="mt-2 flex items-center gap-2 px-1">
                        <span className="w-12 shrink-0 text-xs text-white/60">圆角</span>
                        <input type="range" aria-label="矩形圆角" min={0} max={80} step={1} value={shapeStyle.radius} onChange={(e) => props.onShapeStyle({ radius: Number(e.target.value) })} className="min-w-0 flex-1" />
                        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-white/70">{shapeStyle.radius}px</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
    </>
  );
}

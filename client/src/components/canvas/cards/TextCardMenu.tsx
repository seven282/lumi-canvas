// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { TEXT_PRESETS, hexToRgba, textStrokeShadow, TEXT_COLORS, type TextStyle } from "../../../lib/text-style";
import { MenuItem } from "../../ui";
import { type Dispatch, type SetStateAction } from "react";
import { type NodeCardProps } from "../NodeCard";

export function TextCardMenu(input: {
  barFlipped: boolean;
  isText: boolean;
  props: NodeCardProps;
  setTextMenu: Dispatch<SetStateAction<"color" | "preset" | "bg" | null>>;
  textMenu: "color" | "preset" | "bg" | null;
  textStyle: TextStyle;
}) {
  const { barFlipped, isText, props, setTextMenu, textMenu, textStyle } = input;
  return (
    <>
            {isText && textMenu && (
              <div
                role="menu"
                aria-label={
                  textMenu === "preset"
                    ? "文字预设"
                    : textMenu === "color"
                      ? "文字颜色"
                      : "文字背景色"
                }
                className={`dark-menu menu-panel absolute left-0 z-30 whitespace-normal ${
                  barFlipped
                    ? "menu-up-in bottom-full mb-1.5"
                    : "menu-in top-full mt-1.5"
                }`}
                style={{
                  width: 232,
                  transformOrigin: barFlipped ? "0 100%" : "0 0",
                }}
              >
                {textMenu === "preset" &&
                  TEXT_PRESETS.map((preset) => (
                    <MenuItem
                      key={preset.key}
                      type="button"
                      role="menuitem"
                      aria-label={`套用${preset.label}预设`}
                      aria-pressed={textStyle.preset === preset.key}
                      
                      onClick={() => {
                        setTextMenu(null);
                        props.onTextStyle({
                          ...preset.style,
                          preset: preset.key,
                        });
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg"
                        style={{
                          background: preset.style.bg
                            ? hexToRgba(
                                preset.style.bg,
                                preset.key === "annotation" ? 0.92 : 0.55,
                              )
                            : "rgba(255,255,255,0.08)",
                          color: preset.style.color || "#f4f4f6",
                          fontSize: Math.min(20, preset.style.fontSize),
                          fontWeight: preset.style.bold ? 700 : 400,
                          textShadow: preset.style.stroke
                            ? textStrokeShadow(
                                preset.style.color || "#ffffff",
                                16,
                              )
                            : undefined,
                        }}
                      >
                        {preset.label}
                      </span>
                      {preset.label}
                      <span className="menu-hint">
                        {preset.style.fontSize}px
                        {preset.style.bold ? " · 粗" : ""}
                      </span>
                    </MenuItem>
                  ))}
                {textMenu !== "preset" && (
                  <div className="p-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={
                          textMenu === "color" ? "跟随主题颜色" : "无背景"
                        }
                        aria-pressed={
                          textMenu === "color"
                            ? !textStyle.color
                            : !textStyle.bg
                        }
                        title={textMenu === "color" ? "跟随主题" : "无背景"}
                        onClick={() => {
                          setTextMenu(null);
                          props.onTextStyle(
                            textMenu === "color"
                              ? { color: "", preset: "" }
                              : { bg: "", preset: "" },
                          );
                        }}
                        className="flex h-8 w-8 min-h-0 items-center justify-center rounded-full border border-white/30 text-[11px] text-white/80"
                        style={{
                          background:
                            "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                        }}
                      >
                        {textMenu === "color" ? "自" : ""}
                      </button>
                      {TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`${
                            textMenu === "color" ? "文字颜色" : "背景色"
                          } ${hex}`}
                          aria-pressed={
                            (textMenu === "color"
                              ? textStyle.color
                              : textStyle.bg) === hex
                          }
                          onClick={() => {
                            setTextMenu(null);
                            props.onTextStyle(
                              textMenu === "color"
                                ? { color: hex, preset: "" }
                                : { bg: hex, preset: "" },
                            );
                          }}
                          className="color-swatch box-border h-8 w-8 min-h-0 shrink-0 rounded-full border-2 p-0"
                          style={{
                            background: hex,
                            borderColor:
                              (textMenu === "color"
                                ? textStyle.color
                                : textStyle.bg) === hex
                                ? "#fff"
                                : "rgba(255,255,255,0.25)",
                          }}
                        />
                      ))}
                      <label
                        className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 text-[11px] text-white/85"
                        title="自定义颜色"
                        style={{
                          background:
                            "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                        }}
                      >
                        <span aria-hidden="true" className="drop-shadow">
                          +
                        </span>
                        <input
                          type="color"
                          aria-label={
                            textMenu === "color"
                              ? "自定义文字颜色"
                              : "自定义背景色"
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                          value={
                            (textMenu === "color"
                              ? textStyle.color
                              : textStyle.bg) || "#f96302"
                          }
                          onChange={(e) =>
                            props.onTextStyle(
                              textMenu === "color"
                                ? { color: e.target.value, preset: "" }
                                : { bg: e.target.value, preset: "" },
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
    </>
  );
}

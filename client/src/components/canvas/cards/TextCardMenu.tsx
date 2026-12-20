// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { TEXT_PRESETS, hexToRgba, textStrokeShadow, TEXT_COLORS, type TextStyle } from "../../../lib/text-style";
import { SwatchColorInput, MenuItem, SwatchButton, MenuPanel } from "../../ui";
import { CONTENT_BRAND, CONTENT_MIST, CONTENT_PAPER, SWATCH_NONE, SWATCH_RAINBOW } from "../../../lib/tokens";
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
              <MenuPanel
                role="menu"
                aria-label={
                  textMenu === "preset"
                    ? "文字预设"
                    : textMenu === "color"
                      ? "文字颜色"
                      : "文字背景色"
                }
                tone="dark" layer="rail" flipUp={barFlipped} className={`left-0 whitespace-normal ${
                  barFlipped ? "bottom-full mb-1.5" : "top-full mt-1.5"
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
                          color: preset.style.color || CONTENT_MIST,
                          fontSize: Math.min(20, preset.style.fontSize),
                          fontWeight: preset.style.bold ? 700 : 400,
                          textShadow: preset.style.stroke
                            ? textStrokeShadow(
                                preset.style.color || CONTENT_PAPER,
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
                    <div className="wrap-row">
                      <SwatchButton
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
                        size={32} className="justify-center min-h-0 h-8 border text-caption text-[var(--on-solid)] border-[var(--solid-border)]"
                        style={{
                          background:
                            SWATCH_NONE,
                        }}
                      >
                        {textMenu === "color" ? "自" : ""}
                      </SwatchButton>
                      {TEXT_COLORS.map((hex) => (
                        <SwatchButton
                          key={hex}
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
                          size={32}
                          style={{
                            background: hex,
                            borderColor:
                              (textMenu === "color"
                                ? textStyle.color
                                : textStyle.bg) === hex
                                ? "var(--on-solid)"
                                : "var(--solid-border)",
                          }}
                        />
                      ))}
                      <SwatchColorInput labelClassName="h-8 w-8 border border-[var(--solid-border)] text-label text-[var(--on-solid)]"

                        title="自定义颜色"
                        style={{
                          background:
                            SWATCH_RAINBOW,
                        }}

                          aria-label={
                            textMenu === "color"
                              ? "自定义文字颜色"
                              : "自定义背景色"
                          }
                          value={
                            (textMenu === "color"
                              ? textStyle.color
                              : textStyle.bg) || CONTENT_BRAND
                          }
                          onChange={(e) =>
                            props.onTextStyle(
                              textMenu === "color"
                                ? { color: e.target.value, preset: "" }
                                : { bg: e.target.value, preset: "" },
                            )
                          }
                        >
                        <span aria-hidden="true" className="drop-shadow">
                          +
                        </span>
                      </SwatchColorInput>
                    </div>
                  </div>
                )}
              </MenuPanel>
            )}
    </>
  );
}

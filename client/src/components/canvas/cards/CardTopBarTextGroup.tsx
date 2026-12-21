import { DarkBarButton, DarkBarDivider } from "../../ui/Button";
import { ICON_SIZE } from "../../../lib/tokens";
import { clamp } from "../../../lib/primitives";
import { ChevronDown, Minus, Plus, Bold, AlignLeft, AlignCenter, AlignRight } from "lucide-react";
import type { CardTopBarProps } from "./CardTopBarProps";

export function CardTopBarTextGroup(input: CardTopBarProps) {
  const { isText, props, setTextMenu, textMenu, textStyle } = input;
  return (
    <>
      {isText && (
        <>
          <DarkBarButton
            type="button"
            aria-label="文字预设：标题、正文、字幕、标注"
            aria-haspopup="menu"
            aria-expanded={textMenu === "preset"}
            data-tooltip-text="预设样式"

            onClick={() =>
              setTextMenu((m) => (m === "preset" ? null : "preset"))
            }
          >
            预设
            <ChevronDown size={ICON_SIZE.xs} />
          </DarkBarButton>
          <DarkBarDivider />
          <DarkBarButton
            type="button"
            aria-label="减小字号"
            data-tooltip-text="减小字号"
            iconOnly
            onClick={() =>
              props.onTextStyle({ fontSize: clamp(textStyle.fontSize - 2, 12, 96), preset: "", })
            }
          >
            <Minus size={ICON_SIZE.sm} />
          </DarkBarButton>
          <span
            aria-label={`当前字号 ${Math.round(textStyle.fontSize)}`}
            className="min-w-7.5 text-center text-label font-medium tabular-nums"
          >
            {Math.round(textStyle.fontSize)}
          </span>
          <DarkBarButton
            type="button"
            aria-label="加大字号"
            data-tooltip-text="加大字号"
            iconOnly
            onClick={() =>
              props.onTextStyle({ fontSize: clamp(textStyle.fontSize + 2, 12, 96), preset: "", })
            }
          >
            <Plus size={ICON_SIZE.sm} />
          </DarkBarButton>
          <DarkBarButton
            type="button"
            aria-label={textStyle.bold ? "取消加粗" : "加粗"}
            aria-pressed={textStyle.bold}
            data-tooltip-text="加粗"
            iconOnly
            onClick={() =>
              props.onTextStyle({ bold: !textStyle.bold, preset: "" })
            }
          >
            <Bold size={ICON_SIZE.md} />
          </DarkBarButton>
          <DarkBarButton
            type="button"
            aria-label={`对齐方式：${
              textStyle.align === "left"
                ? "左对齐"
                : textStyle.align === "center"
                  ? "居中"
                  : "右对齐"
            }，点击切换`}
            data-tooltip-text="对齐"
            iconOnly
            onClick={() =>
              props.onTextStyle({
                align:
                  textStyle.align === "left"
                    ? "center"
                    : textStyle.align === "center"
                      ? "right"
                      : "left",
                preset: "",
              })
            }
          >
            {textStyle.align === "left" ? (
              <AlignLeft size={ICON_SIZE.md} />
            ) : textStyle.align === "center" ? (
              <AlignCenter size={ICON_SIZE.md} />
            ) : (
              <AlignRight size={ICON_SIZE.md} />
            )}
          </DarkBarButton>
          <DarkBarDivider />
          <DarkBarButton
            type="button"
            aria-label="文字颜色"
            aria-haspopup="menu"
            aria-expanded={textMenu === "color"}
            data-tooltip-text="文字颜色"
            iconOnly
            onClick={() =>
              setTextMenu((m) => (m === "color" ? null : "color"))
            }
          >
            <span
              aria-hidden="true"
              className="h-4.5 w-4.5 rounded-full border border-solid-border"
              style={{ background: textStyle.color || "var(--text)", }}
            />
          </DarkBarButton>
          <DarkBarButton
            type="button"
            aria-label="文字背景色"
            aria-haspopup="menu"
            aria-expanded={textMenu === "bg"}
            data-tooltip-text="背景色"
            iconOnly
            onClick={() =>
              setTextMenu((m) => (m === "bg" ? null : "bg"))
            }
          >
            <span
              aria-hidden="true"
              className="flex h-4.5 w-4.5 items-center justify-center rounded-xs border border-solid-border text-caption font-bold"
              style={{
                background: textStyle.bg || "transparent",
                color: textStyle.bg ? "var(--on-solid)" : "var(--on-solid-dim)",
              }}
            >
              A
            </span>
          </DarkBarButton>
          <DarkBarButton
            type="button"
            aria-label={textStyle.stroke ? "关闭描边" : "开启描边"}
            aria-pressed={textStyle.stroke}
            data-tooltip-text="描边（压图更清楚）"

            onClick={() =>
              props.onTextStyle({ stroke: !textStyle.stroke, preset: "", })
            }
          >
            描边
          </DarkBarButton>
          <DarkBarDivider />
        </>
      )}
    </>
  );
}

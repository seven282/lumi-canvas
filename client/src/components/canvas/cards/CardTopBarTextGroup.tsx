import { DarkBarButton, DarkBarDivider } from "../../ui/Button";
import { ICON_SIZE } from "../../../lib/tokens";
import { clamp } from "../../../lib/primitives";
import { Minus, Plus, Bold } from "lucide-react";
import type { CardTopBarProps } from "./CardTopBarProps";

// Review17 #558: toolbar keeps only font-size/bold quick actions;
// presets/colors/align/stroke live solely in the inspector panel.
export function CardTopBarTextGroup(input: CardTopBarProps) {
  const { isText, props, textStyle } = input;
  if (!isText) return null;
  return (
    <>
      <DarkBarButton
        type="button"
        aria-label="减小字号"
        data-tooltip-text="减小字号"
        iconOnly
        onClick={() =>
          props.onTextStyle({ fontSize: clamp(textStyle.fontSize - 2, 12, 96), preset: "" })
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
          props.onTextStyle({ fontSize: clamp(textStyle.fontSize + 2, 12, 96), preset: "" })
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
        onClick={() => props.onTextStyle({ bold: !textStyle.bold, preset: "" })}
      >
        <Bold size={ICON_SIZE.md} />
      </DarkBarButton>
      <DarkBarDivider />
    </>
  );
}

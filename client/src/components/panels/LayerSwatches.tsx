// Component engineering (v1.3.4): layer colour swatches + type
// labels split verbatim from panels/LayersPanel.tsx — see
// docs/COMPONENTS.md. Behaviour unchanged; LayersPanel
// re-exports them.
import type { CardLayerType } from "../../lib/core";
import { TEXT_COLORS } from "../../lib/text-style";
import { Image as ImageIcon, Paintbrush, Shapes, Square, Type } from "lucide-react";

/** Colour swatches for layer editors (background / text / fill /
 *  stroke), with a custom colour picker and an optional 无/默认. */
export function LayerSwatches(props: {
  label: string;
  value: string;
  disabled?: boolean;
  noneLabel?: string;
  onPick: (color: string) => void;
}) {
  const colors = ["#ffffff", "#17171a", ...TEXT_COLORS.filter((c) => c !== "#ffffff" && c !== "#17171a")];
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={props.label}>
      {props.noneLabel && (
        <button
          type="button"
          aria-label={`${props.label}：${props.noneLabel}`}
          aria-pressed={props.value === ""}
          disabled={props.disabled}
          onClick={() => props.onPick("")}
          className={`flex h-7 items-center rounded-full px-2.5 text-xs font-medium disabled:opacity-40 ${props.value === "" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
        >
          {props.noneLabel}
        </button>
      )}
      {colors.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={`${props.label} ${hex}`}
          aria-pressed={props.value.toLowerCase() === hex}
          disabled={props.disabled}
          onClick={() => props.onPick(hex)}
          className="h-7 w-7 shrink-0 rounded-full border-2 disabled:opacity-40"
          style={{
            background: hex,
            borderColor: props.value.toLowerCase() === hex ? "var(--selection)" : "var(--border)",
          }}
        />
      ))}
      <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[var(--border)] text-[var(--dim)]" title="自定义颜色">
        <Paintbrush size={13} aria-hidden="true" />
        <input
          type="color"
          aria-label={`${props.label}：自定义颜色`}
          disabled={props.disabled}
          value={/^#[0-9a-f]{6}$/i.test(props.value) ? props.value : "#f96302"}
          onChange={(e) => props.onPick(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export const LAYER_TYPE_LABEL: Record<CardLayerType, string> = {
  background: "背景层",
  image: "图片层",
  text: "文字层",
  shape: "图形层",
  stroke: "描边层",
};

export function layerTypeIcon(type: CardLayerType) {
  switch (type) {
    case "background": return <Square size={15} fill="currentColor" />;
    case "image": return <ImageIcon size={15} />;
    case "text": return <Type size={15} />;
    case "shape": return <Shapes size={15} />;
    case "stroke": return <Square size={15} />;
  }
}

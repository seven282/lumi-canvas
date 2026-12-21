// Single-image PNG export with fine cutout: original or
// transparent. Transparent mode previews the edge on
// checker/dark/light before download, with feather/shrink/
// decontamination sliders and an erase/restore brush. Brush
// edits live in an override layer, so slider moves recompute
// the cutout without losing repair work.

import { Slider } from "../ui/Toggles";

export function CutoutSlider(props: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="ui-field-row">
      <span className="w-19 shrink-0">
        {props.label} {props.valueLabel}
      </span>
      <Slider
        label={props.label}
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={props.onChange}
      />
    </label>
  );
}

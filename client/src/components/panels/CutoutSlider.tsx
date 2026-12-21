// Single-image PNG export with fine cutout: original or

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

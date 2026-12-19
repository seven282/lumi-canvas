// Component engineering (v1.3.3): cutout slider split verbatim
// from ImageEditor.tsx — see docs/COMPONENTS.md.
// ---- Single-image PNG export with fine cutout ----
// One card -> one PNG: original (with background) or transparent
// (fine cutout). The transparent mode previews the edge on checker /
// dark / light backgrounds before download, with feather / shrink /
// decontamination sliders and an erase/restore brush for local
// repair. Brush edits live in an override layer, so moving a slider
// recomputes the cutout without losing the repair work.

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
    <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
      <span className="w-[76px] shrink-0">
        {props.label} {props.valueLabel}
      </span>
      <input
        aria-label={props.label}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="min-w-0 flex-1"
      />
    </label>
  );
}

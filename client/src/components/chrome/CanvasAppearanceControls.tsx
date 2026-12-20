// Canvas appearance controls （画布网格密度 + 画布背景色，
// v1.2.8 split from ShortcutPanel): both are per-device canvas
// preferences, switchable here and from the command palette.
import { CANVAS_BG_PRESETS } from "../../lib/canvas-appearance";
import { GRID_DENSITIES, type GridDensity } from "../../lib/shortcuts";
import { ToggleChip } from "../ui";

export function CanvasAppearanceControls(props: {
  gridDensity: GridDensity;
  onGridDensity: (density: GridDensity) => void;
  canvasBg: string;
  onCanvasBg: (key: string) => void;
}) {
  return (
    <>
      <div
        className="mt-4 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="画布网格密度"
      >
        <span className="field-label">画布网格</span>
        {GRID_DENSITIES.map((density) => (
          <ToggleChip
            key={density.key}
            aria-label={`画布网格密度 ${density.label}`}
            aria-pressed={props.gridDensity === density.key}
            onClick={() => props.onGridDensity(density.key)}
            active={props.gridDensity === density.key} size="xs"
          >
            {density.label}
          </ToggleChip>
        ))}
      </div>
      <div
        className="mt-3 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="画布背景色"
      >
        <span className="field-label">画布背景</span>
        {CANVAS_BG_PRESETS.map((preset) => (
          <ToggleChip
            key={preset.key}
            aria-label={`画布背景色 ${preset.label}`}
            aria-pressed={props.canvasBg === preset.key}
            onClick={() => props.onCanvasBg(preset.key)}
            active={props.canvasBg === preset.key} size="xs" className="gap-1.5"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 rounded-full border border-[var(--border)]"
              style={{ background: preset.bg ?? "var(--canvas)" }}
            />
            {preset.label}
          </ToggleChip>
        ))}
      </div>
    </>
  );
}

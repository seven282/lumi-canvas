// Canvas appearance controls （画布网格密度 + 画布背景色，
// v1.2.8 split from ShortcutPanel): both are per-device canvas
// preferences, switchable here and from the command palette.
import { CANVAS_BG_PRESETS } from "../../lib/canvas-appearance";
import { GRID_DENSITIES, type GridDensity } from "../../lib/shortcuts";

const chipCls = (active: boolean) =>
  `rounded-full px-2.5 py-1 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`;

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
        <span className="text-xs font-medium text-[var(--dim)]">画布网格</span>
        {GRID_DENSITIES.map((density) => (
          <button
            key={density.key}
            type="button"
            aria-label={`画布网格密度 ${density.label}`}
            aria-pressed={props.gridDensity === density.key}
            onClick={() => props.onGridDensity(density.key)}
            className={chipCls(props.gridDensity === density.key)}
          >
            {density.label}
          </button>
        ))}
      </div>
      <div
        className="mt-3 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="画布背景色"
      >
        <span className="text-xs font-medium text-[var(--dim)]">画布背景</span>
        {CANVAS_BG_PRESETS.map((preset) => (
          <button
            key={preset.key}
            type="button"
            aria-label={`画布背景色 ${preset.label}`}
            aria-pressed={props.canvasBg === preset.key}
            onClick={() => props.onCanvasBg(preset.key)}
            className={`${chipCls(props.canvasBg === preset.key)} flex items-center gap-1.5`}
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 rounded-full border border-[var(--border)]"
              style={{ background: preset.bg ?? "var(--canvas)" }}
            />
            {preset.label}
          </button>
        ))}
      </div>
    </>
  );
}

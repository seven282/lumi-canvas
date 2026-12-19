// Batch generation sizes （生成批量改尺寸， v1.2.9): one tap sets the
// aspect for every selected card — stored as data.genSize so the
// generate panel opens on that orientation, and the card frame
// reshapes to match (area roughly preserved) so the board preview
// already shows the final proportion.
import type { GenOrientation } from "./types";

export const GEN_SIZE_PRESETS = [
  { key: "9:16", label: "竖版 9:16", ratio: 9 / 16, orientation: "portrait" },
  { key: "3:4", label: "竖版 3:4", ratio: 3 / 4, orientation: "portrait" },
  { key: "1:1", label: "方形 1:1", ratio: 1, orientation: "square" },
  { key: "4:3", label: "横版 4:3", ratio: 4 / 3, orientation: "landscape" },
  { key: "16:9", label: "横版 16:9", ratio: 16 / 9, orientation: "landscape" },
] as const;

export type GenSizeKey = (typeof GEN_SIZE_PRESETS)[number]["key"];

export function genSizeOf(key: string | undefined) {
  return GEN_SIZE_PRESETS.find((p) => p.key === key) ?? null;
}

/** Orientation a card's stored genSize asks the generate panel for. */
export function genOrientationOf(
  data: Record<string, string>,
): GenOrientation | null {
  return genSizeOf(data.genSize)?.orientation ?? null;
}

const clampSize = (v: number, lo: number) =>
  Math.round(Math.min(3000, Math.max(lo, v)));

/** Patches for a batch size change: data.genSize + reshaped frame.
 *  Unknown preset keys change nothing. */
export function genSizePatches(
  targets: { id: number; w: number; h: number; data: Record<string, string> }[],
  key: string,
): { id: number; w: number; h: number; data: Record<string, string> }[] {
  const preset = genSizeOf(key);
  if (!preset) return [];
  return targets.map((t) => {
    const area = Math.max(40 * 24, t.w * t.h);
    const w = clampSize(Math.sqrt(area * preset.ratio), 40);
    const h = clampSize(w / preset.ratio, 24);
    return { id: t.id, w, h, data: { ...t.data, genSize: preset.key } };
  });
}

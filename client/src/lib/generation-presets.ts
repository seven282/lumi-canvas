// Generation seed reuse + parameter presets （种子复用 / 参数
// 预设， v1.2.3). The hosted model takes no seed parameter, so
// the seed is recorded on the card (data.genSeed), written into
// the prompt and remembered per device; it travels with
// prompt-pack / ComfyUI exports where a real seed field exists.
// Presets bundle instruction + orientation + seed + reference.

import { GEN_PRESETS_CAP } from "./constants";
export { GEN_PRESETS_CAP };
export type GenOrientation = "portrait" | "square" | "landscape";

export interface GenPreset {
  name: string;
  instruction: string;
  orientation: GenOrientation;
  seed: string;
  useReference: boolean;
  /** Reference weight / style strength (v1.2.7), optional so
   *  presets saved earlier keep loading. */
  referenceWeight?: number;
  styleStrength?: number;
}

/** Normalise a typed seed: digits only, up to 10 of them (the
 *  ComfyUI seed range), empty stays empty (= no seed). */
export function normalizeSeed(raw: string | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "").slice(0, 10);
  if (!digits) return "";
  return String(Number(digits) % 2_147_483_648);
}

/** A fresh random seed (caller may pass a fixed source in tests). */
export function randomSeed(rand: () => number = Math.random): string {
  return String(Math.floor(rand() * 2_147_483_647));
}

/** The prompt suffix that carries the seed into generation and
 *  exports; empty when no seed is set. */
export function seedPromptSuffix(seed: string | undefined): string {
  const s = normalizeSeed(seed);
  return s ? `, seed: ${s}` : "";
}

/** Default preset name from its contents, so saving is one tap. */
export function presetNameOf(preset: Omit<GenPreset, "name">): string {
  const head = preset.instruction.trim().slice(0, 10);
  const orient =
    preset.orientation === "landscape"
      ? "横版"
      : preset.orientation === "square"
        ? "方形"
        : "竖版";
  const seed = normalizeSeed(preset.seed);
  return [head || "生成预设", orient, seed ? `种子 ${seed}` : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Insert/replace a preset by name, most recent first, capped. */
export function upsertGenPreset(
  list: GenPreset[],
  preset: GenPreset,
): GenPreset[] {
  const name = preset.name.trim().slice(0, 40) || presetNameOf(preset);
  const entry: GenPreset = {
    name,
    instruction: preset.instruction.trim().slice(0, 200),
    orientation: preset.orientation,
    seed: normalizeSeed(preset.seed),
    useReference: preset.useReference,
    ...(preset.referenceWeight != null
      ? { referenceWeight: Math.min(100, Math.max(0, Math.round(preset.referenceWeight))) }
      : {}),
    ...(preset.styleStrength != null
      ? { styleStrength: Math.min(100, Math.max(0, Math.round(preset.styleStrength))) }
      : {}),
  };
  return [entry, ...list.filter((p) => p.name !== name)].slice(
    0,
    GEN_PRESETS_CAP,
  );
}

export function removeGenPreset(
  list: GenPreset[],
  name: string,
): GenPreset[] {
  return list.filter((p) => p.name !== name);
}

export function parseGenPresets(raw: string | null): GenPreset[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p): p is GenPreset =>
          typeof p === "object" &&
          p != null &&
          typeof (p as GenPreset).name === "string" &&
          (p as GenPreset).name.trim().length > 0,
      )
      .map((p) => ({
        name: p.name.trim().slice(0, 40),
        instruction: String(p.instruction ?? "").slice(0, 200),
        orientation: (p.orientation === "landscape" ||
        p.orientation === "square"
          ? p.orientation
          : "portrait") as GenOrientation,
        seed: normalizeSeed(String(p.seed ?? "")),
        useReference: p.useReference !== false,
        ...(Number.isFinite(p.referenceWeight)
          ? { referenceWeight: Math.min(100, Math.max(0, Math.round(Number(p.referenceWeight)))) }
          : {}),
        ...(Number.isFinite(p.styleStrength)
          ? { styleStrength: Math.min(100, Math.max(0, Math.round(Number(p.styleStrength)))) }
          : {}),
      }))
      .slice(0, GEN_PRESETS_CAP);
  } catch {
    return [];
  }
}

/** Model-parameter comparison （模型参数对比， v1.2.8): two saved
 *  parameter presets side by side, one row per parameter, with
 *  differing rows flagged so the recipe difference is obvious
 *  before applying either. */
export interface PresetCompareRow {
  key: string;
  label: string;
  a: string;
  b: string;
  differs: boolean;
}

const ORIENTATION_LABEL: Record<GenOrientation, string> = {
  portrait: "竖版",
  square: "方形",
  landscape: "横版",
};

export function compareGenPresets(
  a: GenPreset,
  b: GenPreset,
): PresetCompareRow[] {
  const rows: [string, string, string, string][] = [
    ["instruction", "补充要求", a.instruction || "（空）", b.instruction || "（空）"],
    ["orientation", "方向", ORIENTATION_LABEL[a.orientation], ORIENTATION_LABEL[b.orientation]],
    ["seed", "种子", a.seed || "随机", b.seed || "随机"],
    ["reference", "参考转描述", a.useReference ? "开" : "关", b.useReference ? "开" : "关"],
    [
      "referenceWeight",
      "参考描述强度",
      a.referenceWeight != null ? String(a.referenceWeight) : "默认 70",
      b.referenceWeight != null ? String(b.referenceWeight) : "默认 70",
    ],
    [
      "styleStrength",
      "风格强度",
      a.styleStrength != null ? String(a.styleStrength) : "默认 50",
      b.styleStrength != null ? String(b.styleStrength) : "默认 50",
    ],
  ];
  return rows.map(([key, label, va, vb]) => ({
    key,
    label,
    a: va,
    b: vb,
    differs: va !== vb,
  }));
}

// Multi-angle generation presets.
export const ANGLE_DEFS = [
  { key: "front", label: "正面", slot: "slotFront", instruction: "front view, facing the camera straight on, full body, character turnaround sheet style, plain clean background" },
  { key: "side", label: "侧面", slot: "slotSide", instruction: "side profile view, facing left, full body, character turnaround sheet style, plain clean background" },
  { key: "back", label: "背面", slot: "slotBack", instruction: "back view, seen from behind, full body, character turnaround sheet style, plain clean background" },
  { key: "top", label: "俯视", slot: "", instruction: "top-down high angle view looking down at the character, full body, plain clean background" },
  { key: "expressions", label: "表情集", slot: "slotExpressions", instruction: "expression sheet, same character head in a 3x3 grid with nine different expressions, plain clean background" },
] as const;

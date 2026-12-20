// Reference-description strength + style sliders （参考描述强度 /
// 风格强度， v1.2.7). The hosted image model takes no numeric
// weight parameter, so — like the seed (generation-presets.ts) —
// the sliders compose explicit prompt language at the chosen
// strength and travel with the instruction into history, presets
// and prompt-pack exports. Defaults compose nothing, so existing
// generations are byte-identical until the user moves a slider.

export interface GenStrength {
  /** 0-100: how hard to follow the reference image. */
  referenceWeight: number;
  /** 0-100: how hard to push the chosen style. */
  styleStrength: number;
  /** 0-100: style-reference weight (sref-style, v1.4.4). */
  styleRefWeight: number;
}

export const DEFAULT_GEN_STRENGTH: GenStrength = {
  referenceWeight: 70,
  styleStrength: 50,
  styleRefWeight: 50,
};

export function clampStrength(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function normalizeGenStrength(
  raw: Partial<GenStrength> | null | undefined,
): GenStrength {
  return {
    referenceWeight: clampStrength(
      raw?.referenceWeight ?? DEFAULT_GEN_STRENGTH.referenceWeight,
    ),
    styleStrength: clampStrength(
      raw?.styleStrength ?? DEFAULT_GEN_STRENGTH.styleStrength,
    ),
    styleRefWeight: clampStrength(
      raw?.styleRefWeight ?? DEFAULT_GEN_STRENGTH.styleRefWeight,
    ),
  };
}

export function parseGenStrength(raw: string | null): GenStrength {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed !== "object" || parsed == null) {
      return { ...DEFAULT_GEN_STRENGTH };
    }
    const p = parsed as Record<string, unknown>;
    return normalizeGenStrength({
      referenceWeight: Number(p.referenceWeight),
      styleStrength: Number(p.styleStrength),
      styleRefWeight: p.styleRefWeight == null ? undefined : Number(p.styleRefWeight),
    });
  } catch {
    return { ...DEFAULT_GEN_STRENGTH };
  }
}

/** Human band label for a slider value. */
export function strengthLabel(value: number): string {
  const v = clampStrength(value);
  if (v <= 15) return "很弱";
  if (v <= 40) return "偏弱";
  if (v <= 65) return "适中";
  if (v <= 85) return "偏强";
  return "很强";
}

/** Prompt phrase for the reference weight; empty at the default
 *  band so untouched panels compose exactly what they did before.
 *  Only meaningful when a reference image is actually attached. */
export function referenceWeightSuffix(
  weight: number,
  useReference: boolean,
): string {
  if (!useReference) return "";
  const v = clampStrength(weight);
  if (v === DEFAULT_GEN_STRENGTH.referenceWeight) return "";
  if (v <= 15) {
    return ", use the reference image only as loose inspiration, freely reinterpret the subject";
  }
  if (v <= 40) {
    return ", loosely follow the reference image, keep the general look but allow clear variation";
  }
  if (v <= 65) {
    return ", follow the reference image closely in identity and proportions, minor variation allowed";
  }
  if (v <= 85) {
    return ", strictly match the reference image identity, proportions and colours";
  }
  return ", replicate the reference image identity exactly, same character, same proportions, same colours, no deviation";
}

/** Prompt phrase for the style strength; empty at the default. */
export function styleStrengthSuffix(strength: number): string {
  const v = clampStrength(strength);
  if (v === DEFAULT_GEN_STRENGTH.styleStrength) return "";
  if (v <= 15) return ", very subtle styling, almost plain and neutral";
  if (v <= 40) return ", gentle styling, keep the look restrained";
  if (v <= 65) return ", clearly stylised, style reads at a glance";
  if (v <= 85) return ", strong distinctive style throughout every detail";
  return ", extreme stylisation, bold exaggerated style dominates the image";
}

/** Append both strength phrases to an instruction (idempotent:
 *  re-applying replaces phrases this module added before). */
export function applyGenStrength(
  instruction: string,
  strength: GenStrength,
  useReference: boolean,
): string {
  const base = stripGenStrength(instruction);
  const suffix =
    referenceWeightSuffix(strength.referenceWeight, useReference) +
    styleStrengthSuffix(strength.styleStrength);
  if (!suffix) return base;
  return base ? `${base}${suffix}` : suffix.replace(/^, /, "");
}

const STRENGTH_PHRASES = [
  "use the reference image only as loose inspiration, freely reinterpret the subject",
  "loosely follow the reference image, keep the general look but allow clear variation",
  "follow the reference image closely in identity and proportions, minor variation allowed",
  "strictly match the reference image identity, proportions and colours",
  "replicate the reference image identity exactly, same character, same proportions, same colours, no deviation",
  "very subtle styling, almost plain and neutral",
  "gentle styling, keep the look restrained",
  "clearly stylised, style reads at a glance",
  "strong distinctive style throughout every detail",
  "extreme stylisation, bold exaggerated style dominates the image",
];

/** Remove strength phrases this module appended earlier. */
export function stripGenStrength(instruction: string): string {
  let out = instruction;
  for (const phrase of STRENGTH_PHRASES) {
    out = out.split(`, ${phrase}`).join("");
    if (out.trim() === phrase) out = "";
  }
  return out.trim();
}

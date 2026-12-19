// Prompt template variables + composition presets （提示词模板变量 /
// 构图预设， v1.2.5). A template instruction carries {{变量}} or
// {{变量:默认值}} placeholders; the generate panel renders one input
// per variable and fills them before generating, so a saved preset /
// history entry becomes a reusable recipe instead of fixed text.
// Composition presets mirror style presets: a named prompt suffix
// that swaps instead of stacking.

export interface TemplateVar {
  name: string;
  defaultValue: string;
}

const VAR_RE = /\{\{\s*([^{}:]+?)\s*(?::([^{}]*))?\}\}/g;

/** Variables in first-appearance order, deduped by name. */
export function templateVarsOf(text: string): TemplateVar[] {
  const seen = new Map<string, string>();
  for (const m of text.matchAll(VAR_RE)) {
    const name = (m[1] ?? "").trim();
    if (name && !seen.has(name)) seen.set(name, (m[2] ?? "").trim());
  }
  return [...seen.entries()].map(([name, defaultValue]) => ({
    name,
    defaultValue,
  }));
}

export function hasTemplateVars(text: string): boolean {
  return templateVarsOf(text).length > 0;
}

/** Fill placeholders from values, falling back to each default.
 *  A variable with neither stays visible as {{name}} so the user
 *  notices before generating instead of silently dropping it. */
export function fillTemplate(
  text: string,
  values: Record<string, string>,
): string {
  return text.replace(VAR_RE, (whole, rawName: string, rawDefault?: string) => {
    const name = rawName.trim();
    const value = (values[name] ?? "").trim() || (rawDefault ?? "").trim();
    return value || whole;
  });
}

/** Names still unfilled (no value and no default). */
export function missingTemplateVars(
  text: string,
  values: Record<string, string>,
): string[] {
  return templateVarsOf(text)
    .filter((v) => !(values[v.name] ?? "").trim() && !v.defaultValue)
    .map((v) => v.name);
}

export interface CompositionPreset {
  key: string;
  label: string;
  suffix: string;
}

export const COMPOSITION_PRESETS: CompositionPreset[] = [
  { key: "closeup", label: "特写", suffix: "extreme close-up, face fills the frame, shallow depth of field" },
  { key: "fullbody", label: "全身", suffix: "full body shot, head to toe in frame, generous headroom" },
  { key: "thirds", label: "三分法", suffix: "rule of thirds composition, subject on a third line, negative space" },
  { key: "centered", label: "居中对称", suffix: "centered symmetrical composition, subject dead center" },
  { key: "lowangle", label: "低角度仰拍", suffix: "low angle shot looking up, heroic perspective" },
  { key: "topdown", label: "俯拍", suffix: "top-down overhead shot, flat lay composition" },
  { key: "over-shoulder", label: "过肩镜头", suffix: "over-the-shoulder shot, foreground shoulder softly blurred" },
  { key: "wide", label: "大远景", suffix: "extreme wide shot, small subject in a vast environment" },
];

export function activeCompositionPreset(
  instruction: string,
): CompositionPreset | null {
  return COMPOSITION_PRESETS.find((p) => instruction.includes(p.suffix)) ?? null;
}

/** Apply / swap / toggle-off a composition preset, same contract as
 *  applyStylePreset so the two suffix libraries behave identically. */
export function applyCompositionPreset(
  instruction: string,
  preset: CompositionPreset,
): string {
  let base = instruction.trim();
  for (const p of COMPOSITION_PRESETS) {
    if (base.includes(p.suffix)) {
      base = base
        .replace(p.suffix, "")
        .replace(/[,，、\s]+$/, "")
        .replace(/^[,，、\s]+/, "")
        .trim();
      if (p.key === preset.key) return base;
    }
  }
  return base ? `${base}, ${preset.suffix}` : preset.suffix;
}

// Structured prompt editing （提示词结构化编辑， v1.3.4): split the
// one-line generation instruction into 主体/场景/动作/风格/光线/镜头
// fields and compose it back. The composed text is the instruction
// itself (labels inline), so history, favourites, translation and
// generation all see exactly what the fields show — no second copy
// of the prompt to drift. Negative terms already have their own
// fold in the generate panel and are deliberately not repeated here.

export const PROMPT_FIELDS = [
  { key: "subject", label: "主体", placeholder: "如：一只圆滚滚的小鹿" },
  { key: "scene", label: "场景", placeholder: "如：清晨的森林空地" },
  { key: "action", label: "动作", placeholder: "如：挥手打招呼" },
  { key: "style", label: "风格", placeholder: "如：3D 毛绒，皮克斯风" },
  { key: "light", label: "光线", placeholder: "如：暖色逆光" },
  { key: "camera", label: "镜头", placeholder: "如：中景，平视" },
] as const;

export type PromptFieldKey = (typeof PROMPT_FIELDS)[number]["key"];
export type StructuredPrompt = Record<PromptFieldKey, string>;

const LABEL_TO_KEY = new Map<string, PromptFieldKey>(
  PROMPT_FIELDS.map((f) => [f.label, f.key]),
);
const MARKER = /(主体|场景|动作|风格|光线|镜头)\s*[:：]/g;

function emptyFields(): StructuredPrompt {
  return { subject: "", scene: "", action: "", style: "", light: "", camera: "" };
}

/** Parse an instruction into fields. Unlabelled text is the subject;
 *  text before the first label joins the subject too, so nothing the
 *  user typed is dropped when the fold opens. */
export function parseStructuredPrompt(text: string): StructuredPrompt {
  const fields = emptyFields();
  const markers = [...text.matchAll(MARKER)];
  if (markers.length === 0) {
    fields.subject = text.trim();
    return fields;
  }
  const head = text.slice(0, markers[0]?.index ?? 0).replace(/[，,、\s]+$/, "").trim();
  if (head) fields.subject = head;
  markers.forEach((m, i) => {
    const key = LABEL_TO_KEY.get(m[1] ?? "");
    if (!key) return;
    const start = (m.index ?? 0) + m[0].length;
    const end = markers[i + 1]?.index ?? text.length;
    const value = text
      .slice(start, end)
      .replace(/^[，,、\s]+|[，,、\s]+$/g, "")
      .trim();
    // A repeated label appends instead of overwriting.
    fields[key] = fields[key] ? `${fields[key]}，${value}` : value;
  });
  return fields;
}

/** Compose fields back into one instruction. A lone subject stays
 *  unlabelled so plain instructions round-trip untouched. */
export function composeStructuredPrompt(fields: StructuredPrompt): string {
  const filled = PROMPT_FIELDS.filter((f) => fields[f.key].trim());
  if (filled.length === 0) return "";
  if (filled.length === 1 && filled[0]?.key === "subject") {
    return fields.subject.trim();
  }
  return filled.map((f) => `${f.label}：${fields[f.key].trim()}`).join("，");
}

/** Fold hint: how many fields are filled and which. */
export function structuredSummary(fields: StructuredPrompt): string {
  const filled = PROMPT_FIELDS.filter((f) => fields[f.key].trim());
  if (filled.length === 0) return "主体 / 场景 / 动作拆开填";
  return `已填 ${filled.length}/${PROMPT_FIELDS.length} · ${filled.map((f) => f.label).join("、")}`;
}

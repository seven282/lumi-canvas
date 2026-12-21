// #483 aiAssist context whitelist: only creative fields reach the
// model; internal ids, locks, layers and server-owned generation
// state never leave the board through the assistant prompt.
export const AI_CONTEXT_KEYS = [
  "prompt", "negative", "appearance", "scene", "action", "text",
  "dialogue", "camera", "duration", "shotSize", "angle", "lighting",
  "beats", "voice", "alias", "description", "summary", "note",
  "scriptSetting", "scriptOutline", "scriptBody", "category",
  "personality", "outfit", "expression", "pose", "background",
  "style", "mood", "sound", "subtitle",
] as const;
export function aiContextLines(
  data: Record<string, string>,
): string[] {
  const allow = new Set<string>(AI_CONTEXT_KEYS);
  return Object.entries(data)
    .filter(([k, v]) => allow.has(k) && v.trim())
    .map(([k, v]) => `- ${k}：${v.slice(0, 600)}`);
}

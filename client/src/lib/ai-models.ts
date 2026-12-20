// BYOK AI model presets (v1.6.39): vendor shortcuts that only
// prefill the OpenAI-compatible base URL — the model name and
// key are always the user's own, stored server-side.
export interface AiProviderPreset {
  key: string;
  label: string;
  baseUrl: string;
  modelHint: string;
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  { key: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", modelHint: "如 gpt-4o-mini" },
  { key: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com", modelHint: "如 deepseek-chat" },
  { key: "qwen", label: "通义千问", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", modelHint: "如 qwen-plus" },
  { key: "kimi", label: "Kimi", baseUrl: "https://api.moonshot.cn/v1", modelHint: "如 moonshot-v1-8k" },
  { key: "zhipu", label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelHint: "如 glm-4-flash" },
  { key: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", modelHint: "如 openai/gpt-4o-mini" },
  { key: "custom", label: "自定义", baseUrl: "", modelHint: "填服务商给的模型名" },
];

export const aiProviderPreset = (key: string): AiProviderPreset =>
  AI_PROVIDER_PRESETS.find((p) => p.key === key) ??
  AI_PROVIDER_PRESETS[AI_PROVIDER_PRESETS.length - 1]!;

/** Selected chat model per device: "" = built-in, else config id. */
const SELECTED_KEY = "lumi-ai-model-id";
export function rememberedAiModelId(): number | null {
  try {
    const raw = window.localStorage.getItem(SELECTED_KEY);
    const id = raw ? Number(raw) : NaN;
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}
export function rememberAiModelId(id: number | null): void {
  try {
    if (id == null) window.localStorage.removeItem(SELECTED_KEY);
    else window.localStorage.setItem(SELECTED_KEY, String(id));
  } catch {
    // Remembering is a nicety, never a blocker (sandboxed iframe).
  }
}

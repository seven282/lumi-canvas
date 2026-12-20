// BYOK AI model presets (v1.6.39, defaults v1.6.40): vendor
// shortcuts that prefill the OpenAI-compatible base URL plus a
// sensible default model name and display name — all editable,
// the key is always the user's own, stored server-side.
export interface AiProviderPreset {
  key: string;
  label: string;
  baseUrl: string;
  modelHint: string;
  /** Prefilled model name; "" for custom. */
  defaultModel: string;
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  { key: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", modelHint: "如 gpt-4o-mini", defaultModel: "gpt-4o-mini" },
  { key: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com", modelHint: "如 deepseek-chat", defaultModel: "deepseek-chat" },
  { key: "qwen", label: "通义千问", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", modelHint: "如 qwen-plus", defaultModel: "qwen-plus" },
  { key: "kimi", label: "Kimi", baseUrl: "https://api.moonshot.cn/v1", modelHint: "如 moonshot-v1-8k", defaultModel: "moonshot-v1-8k" },
  { key: "zhipu", label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelHint: "如 glm-4-flash", defaultModel: "glm-4-flash" },
  { key: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", modelHint: "如 openai/gpt-4o-mini", defaultModel: "openai/gpt-4o-mini" },
  { key: "custom", label: "自定义", baseUrl: "", modelHint: "填服务商给的模型名", defaultModel: "" },
];

const CUSTOM_PRESET: AiProviderPreset = {
  key: "custom", label: "自定义", baseUrl: "",
  modelHint: "填服务商给的模型名", defaultModel: "",
};

export const aiProviderPreset = (key: string): AiProviderPreset =>
  AI_PROVIDER_PRESETS.find((p) => p.key === key) ?? CUSTOM_PRESET;

export interface AiModelDraftFields {
  provider: string;
  name: string;
  baseUrl: string;
  model: string;
}

/** Switching vendor refills address/name/model only where the
 *  user has not typed their own value (empty, or still the
 *  previous vendor's default) — never clobbers typed input. */
export function applyProviderPreset<T extends AiModelDraftFields>(
  draft: T,
  key: string,
): T {
  const preset = aiProviderPreset(key);
  const previous = aiProviderPreset(draft.provider);
  const untouched = (value: string, defaults: string[]) =>
    !value.trim() || defaults.includes(value.trim());
  return {
    ...draft,
    provider: key,
    baseUrl:
      key === "custom"
        ? draft.baseUrl
        : untouched(draft.baseUrl, [previous.baseUrl])
          ? preset.baseUrl
          : draft.baseUrl,
    name: untouched(draft.name, [previous.label]) && key !== "custom"
      ? preset.label
      : draft.name,
    model: untouched(draft.model, [previous.defaultModel])
      ? preset.defaultModel
      : draft.model,
  };
}

/** Selected chat model per device: "" = built-in, else config id. */
const SELECTED_KEY = "lumi-ai-model-id";
/** Fired on rememberAiModelId so the composer picker and the
 *  settings dialog stay in sync without lifting state. */
export const AI_MODEL_CHANGED_EVENT = "lumi-ai-model-changed";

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
  try {
    window.dispatchEvent(new CustomEvent(AI_MODEL_CHANGED_EVENT));
  } catch {
    // Non-browser test env.
  }
}

/** Targeted fallback copy per failure reason (item 121). */
export function fellBackNotice(
  reason: string | null | undefined,
  suffix: string,
): string {
  const head =
    reason === "auth"
      ? "自有模型拒绝了 Key，已回落内置"
      : reason === "timeout"
        ? "自有模型响应超时，已回落内置"
        : reason === "shape"
          ? "自有模型返回格式不对，已回落内置"
          : reason === "config-gone"
            ? "自有模型配置不存在了，已回落内置"
            : "自有模型没连上，已回落内置";
  return `${head}${suffix}`;
}

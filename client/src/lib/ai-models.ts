// BYOK AI model presets: vendor presets at fixed official
// addresses. Public edition (v1.7.18) offers only these — no
// custom baseUrl; the server whitelist in
// server/src/provider-presets.ts mirrors this list.
import { PUBLIC_BUILD } from "./flavor";
interface AiProviderPreset {
  key: string;
  label: string;
  baseUrl: string;
  modelHint: string;
  /** Prefilled model name; "" for custom. */
  defaultModel: string;
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = ([["openai","OpenAI","https://api.openai.com/v1","如 gpt-4o-mini","gpt-4o-mini"],["deepseek","DeepSeek","https://api.deepseek.com","如 deepseek-chat","deepseek-chat"],["qwen","通义千问","https://dashscope.aliyuncs.com/compatible-mode/v1","如 qwen-plus","qwen-plus"],["kimi","Kimi","https://api.moonshot.cn/v1","如 moonshot-v1-8k","moonshot-v1-8k"],["zhipu","智谱 GLM","https://open.bigmodel.cn/api/paas/v4","如 glm-4-flash","glm-4-flash"],["openrouter","OpenRouter","https://openrouter.ai/api/v1","如 openai/gpt-4o-mini","openai/gpt-4o-mini"],["custom","自定义","","填服务商给的模型名",""]] as [string,string,string,string,string][]).map(([key,label,baseUrl,modelHint,defaultModel])=>({key,label,baseUrl,modelHint,defaultModel}));

/** Image-to-video vendors: same config table and settings dialog as chat models; the composer picker filters these
 *  out, the timeline 图生视频 dialog lists only these. Base URLs are the vendor roots the server adapters append their
 *  native paths to — all editable. */
export const VIDEO_PROVIDER_PRESETS: AiProviderPreset[] = ([["kling","可灵 Kling · 视频","https://api.klingai.com","Key 填 AK:SK 或静态 API Key","kling-v2-1"],["seedance","即梦 Seedance · 视频","https://ark.cn-beijing.volces.com","火山方舟控制台开通的模型 ID","doubao-seedance-2-0-260128"],["vidu","Vidu · 视频","https://api.vidu.cn","如 viduq2 / viduq2-pro","viduq2"],["wanxiang","通义万相 · 视频","https://dashscope.aliyuncs.com","如 wan2.6-i2v-flash（不收主体参考图）","wan2.6-i2v-flash"],["hailuo","海螺 Hailuo · 视频","https://api.minimaxi.com","如 MiniMax-Hailuo-02（S2V 才收参考图）","MiniMax-Hailuo-02"],["veo","Veo · 视频","https://generativelanguage.googleapis.com/v1beta","Gemini API Key，参考图需 8 秒","veo-3.1-generate-preview"],["custom-video","自定义视频","","OpenAI 兼容 /videos/generations 形状",""]] as [string,string,string,string,string][]).map(([key,label,baseUrl,modelHint,defaultModel])=>({key,label,baseUrl,modelHint,defaultModel}));

export const isVideoProviderKey = (key: string): boolean =>
  VIDEO_PROVIDER_PRESETS.some((p) => p.key === key);

const CUSTOM_PRESET: AiProviderPreset = {
  key: "custom", label: "自定义", baseUrl: "",
  modelHint: "填服务商给的模型名", defaultModel: "",
};

export const aiProviderPreset = (key: string): AiProviderPreset =>
  AI_PROVIDER_PRESETS.find((p) => p.key === key) ??
  VIDEO_PROVIDER_PRESETS.find((p) => p.key === key) ??
  CUSTOM_PRESET;

interface AiModelDraftFields {
  provider: string;
  name: string;
  baseUrl: string;
  model: string;
}

/** Switching vendor refills address/name/model only where the user has not typed their own value (empty, or still
 *  the previous vendor's default) — never clobbers typed input. */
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
    baseUrl: PUBLIC_BUILD
      ? preset.baseUrl
      : key === "custom"
        ? draft.baseUrl
        : untouched(draft.baseUrl, [previous.baseUrl]) ? preset.baseUrl : draft.baseUrl,
    name: untouched(draft.name, [previous.label]) && key !== "custom" ? preset.label : draft.name,
    model: untouched(draft.model, [previous.defaultModel]) ? preset.defaultModel : draft.model,
  };
}

/** Selected chat model per device: "" = built-in, else config id. */
const SELECTED_KEY = "lumi-ai-model-id";
/** Fired on rememberAiModelId so the composer picker and the settings dialog stay in sync without lifting state. */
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

/** Targeted fallback copy per failure reason. */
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

/** Server video errors arrive as "video:<code>" (copy lives
 *  client-side for i18n); raw vendor messages pass through. */
const VIDEO_ERRORS: Record<string, string> = {
  "owner-only": "只有画布所有者能用自己的视频模型生成。",
  "bad-image": "参考图格式不对，只支持 PNG/JPEG/WebP 图片。",
  "model-gone": "这个模型配置不存在了，刷新后再试。",
  "not-video-model": "选的不是视频模型，在 AI 模型设置里添加视频模型。",
  "no-key": "这个视频模型还没有保存 Key，先补填再逐镜生成真视频。",
  "not-shot": "只能给镜头卡生成视频。",
  "no-refs-note": "这个厂商不收主体参考图，已用首帧 + 主体文字描述生成；真参考图可选可灵/Seedance/Vidu/Veo。",
  "no-download-channel": "服务商返回了文件 ID 但没有下载通道。",
  "no-task-id": "服务商没有返回任务 ID，检查模型名和额度。",
  "no-video-url": "服务商返回成功但没有视频地址。",
  "gen-failed": "生成失败，只重出这一镜。",
  "vendor-rejected": "服务商拒绝了这个请求，检查模型名和额度。",
  "no-file-id": "服务商返回成功但没有文件 ID。",
  "bad-task-id": "任务 ID 格式不对。",
  timeout: "视频接口响应超时，稍后再试。",
  unreachable: "连不上视频接口，检查地址和网络后再试。",
  "bad-url": "服务商返回的视频地址格式不对。",
  "unsafe-url": "服务商返回的视频地址不安全，已拒绝下载。",
  "download-failed": "下载生成视频失败，稍后再点一次轮询重试。",
  "redirect-unsafe": "视频下载被重定向到内网地址，已拒绝。",
  "too-large": "生成视频超过 96MB，已停止下载。",
  "not-video": "下载到的不是 MP4/WebM 视频，已丢弃。",
  "no-chat-test": "视频模型没有聊天测试接口，保存后在镜头卡「图生视频」里逐镜生成验证。",
  "corrupt-data": "这张卡的存量数据已损坏，为避免清掉字段已暂停视频写回。",
  "submit-unknown": "上次提交结果未知，厂商可能已创建任务。为避免重复付费已暂停；再次点击将作为一次新的明确提交。",
  "duplicate-shot": "画布上有同名镜头卡，无法确定回填哪张，先改名再重试。",
  "duplicate-import": "画布上有重复的成片卡标识，无法确定回填哪张，先处理重复卡再重试。",
  "board-gone": "这个项目不存在了，可能已在其他设备删除。",
};
export function videoErrorText(message: string): string {
  if (!message.startsWith("video:")) return message;
  const [code = "", detail] = message.slice(6).split(":");
  const text = VIDEO_ERRORS[code] ?? message;
  return detail ? `${text}（${detail}）` : text;
}

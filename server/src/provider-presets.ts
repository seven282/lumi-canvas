// Preset vendor official endpoints (v1.7.18, public-edition
// BYOK): the public edition keeps BYOK config — each user
// fills in their OWN key, stored only in their own Space,
// masked server-side and never echoed back — but drops the
// custom baseUrl: only these preset vendors at their fixed
// official addresses are allowed, enforced here on save, on
// test, and again at call time so a stored row can never
// redirect a key to a custom endpoint. The original edition
// keeps custom baseUrl (enforcement is a no-op there).
// Keep in sync with client/src/lib/ai-models.ts presets;
// scripts/check-public.mjs gates the two lists against drift.
import { PUBLIC_BUILD } from "./flavor";

export const OFFICIAL_PROVIDER_BASE_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  deepseek: "https://api.deepseek.com",
  qwen: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  kimi: "https://api.moonshot.cn/v1",
  zhipu: "https://open.bigmodel.cn/api/paas/v4",
  openrouter: "https://openrouter.ai/api/v1",
  kling: "https://api.klingai.com",
  seedance: "https://ark.cn-beijing.volces.com",
  vidu: "https://api.vidu.cn",
  wanxiang: "https://dashscope.aliyuncs.com",
  hailuo: "https://api.minimaxi.com",
  veo: "https://generativelanguage.googleapis.com/v1beta",
};

const normalize = (url: string): string =>
  url.trim().replace(/\/+$/, "");

/** Official fixed address for a preset provider, else null
 *  (custom / custom-video / unknown have none). */
export function officialBaseUrl(provider: string): string | null {
  return OFFICIAL_PROVIDER_BASE_URLS[provider] ?? null;
}

export const PUBLIC_CUSTOM_MESSAGE =
  "公开版只支持预设厂商的官方固定地址，不支持自定义接口地址。选一个预设厂商，填你自己的 Key。";

/** Save/test gate: in the public edition the provider must be
 *  a preset and the address must be its official one. Returns
 *  the canonical address to store/use. Original edition:
 *  returns the address unchanged (custom allowed). */
export function assertProviderBaseUrl(
  provider: string,
  baseUrl: string,
  publicBuild: boolean = PUBLIC_BUILD,
): string {
  if (!publicBuild) return baseUrl;
  const official = officialBaseUrl(provider);
  if (!official || normalize(baseUrl) !== official)
    throw new Error(PUBLIC_CUSTOM_MESSAGE);
  return official;
}

/** Test-without-provider gate (unsaved draft): the address
 *  must be one of the official whitelist values. */
export function assertWhitelistedBaseUrl(
  baseUrl: string,
  publicBuild: boolean = PUBLIC_BUILD,
): string {
  if (!publicBuild) return baseUrl;
  const hit = Object.values(OFFICIAL_PROVIDER_BASE_URLS)
    .find((url) => url === normalize(baseUrl));
  if (!hit) throw new Error(PUBLIC_CUSTOM_MESSAGE);
  return hit;
}

/** Call-time resolution for a stored row: public edition
 *  always calls the provider's official address (and refuses
 *  custom rows outright); original uses the stored address. */
export function resolveProviderBaseUrl(
  provider: string,
  storedBaseUrl: string,
  publicBuild: boolean = PUBLIC_BUILD,
): string {
  if (!publicBuild) return storedBaseUrl;
  const official = officialBaseUrl(provider);
  if (!official) throw new Error(PUBLIC_CUSTOM_MESSAGE);
  return official;
}

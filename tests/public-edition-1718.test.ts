// v1.7.18 public edition keeps BYOK: shipped config is empty,
// each user fills in their own key; public drops custom
// baseUrl (preset vendors at fixed official addresses only,
// enforced server-side), sendToChat goes to the user's own
// chat, and the sensitive-surface gate catches regressions.
import { describe, expect, test } from "bun:test";
import { scanPublicSurface } from "../scripts/check-public.mjs";
import { PUBLIC_BUILD as CLIENT_PUBLIC } from "../client/src/lib/flavor";
import { PUBLIC_BLOCKED_ACTIONS, PUBLIC_BUILD as SERVER_PUBLIC } from
  "../server/src/flavor";
import { publicFetchAllowed } from "../client/src/lib/export-fetch";
import {
  assertProviderBaseUrl, assertWhitelistedBaseUrl,
  officialBaseUrl, resolveProviderBaseUrl,
} from "../server/src/provider-presets";

const urls = "https://api.deepseek.com https://api.klingai.com";
const clean = [
  { path: "client/src/lib/flavor.ts", text: "PUBLIC_BUILD = false" },
  { path: "server/src/flavor.ts",
    text: "PUBLIC_BUILD = false\n" +
      "PUBLIC_BLOCKED_ACTIONS = new Set<string>([])" },
  { path: "server/src/viewer-guard.ts", text: "PUBLIC_BLOCKED_ACTIONS" },
  { path: "server/src/provider-presets.ts",
    text: `OFFICIAL_PROVIDER_BASE_URLS assertProviderBaseUrl ` +
      `resolveProviderBaseUrl ${urls}` },
  { path: "server/src/actions/ai-models.ts",
    text: "assertProviderBaseUrl assertWhitelistedBaseUrl" },
  { path: "server/src/byok-reply.ts", text: "resolveProviderBaseUrl" },
  { path: "server/src/actions/ai.ts", text: "resolveProviderBaseUrl" },
  { path: "server/src/actions/video-gen.ts",
    text: "resolveProviderBaseUrl" },
  { path: "client/src/lib/ai-models.ts", text: urls },
  { path: "client/src/components/panels/AiModelSettings.tsx",
    text: 'PUBLIC_BUILD p.key !== "custom" p.key !== "custom-video" ' +
      "厂商官方，固定 填你自己的密钥 自己的空间 作者看不到 " +
      "遮蔽显示 不回显" },
  { path: "client/src/components/panels/AiChatComposer.tsx",
    text: "api.sendToChat 你自己的聊天 不会发给作者" },
  { path: "client/src/components/panels/AiComposerBar.tsx", text: "picker" },
  { path: "client/src/components/panels/VideoGenDialog.tsx", text: "video" },
  { path: "client/src/lib/export-fetch.ts", text: "publicFetchAllowed" },
  { path: "README.md", text: "官方固定地址 badges only" },
  { path: "README.en.md", text: "fixed official badges only" },
  { path: "docs/PUBLIC.md", text: "官方固定地址 作者看不到" },
];

describe("公开版保留 BYOK 配置", () => {
  test("原版默认：开关关，自定义 baseUrl 不受影响", () => {
    expect(CLIENT_PUBLIC).toBe(false);
    expect(SERVER_PUBLIC).toBe(false);
    expect(publicFetchAllowed("https://example.com/x.png")).toBe(true);
    expect(assertProviderBaseUrl("custom", "https://x.example/v1", false))
      .toBe("https://x.example/v1");
    expect(resolveProviderBaseUrl("custom", "https://x.example/v1", false))
      .toBe("https://x.example/v1");
  });
  test("公开版不拦截 BYOK/sendToChat", () => {
    expect(PUBLIC_BLOCKED_ACTIONS.size).toBe(0);
  });
  test("公开版白名单：预设官方地址过，自定义/非官方拒", () => {
    expect(officialBaseUrl("deepseek")).toBe("https://api.deepseek.com");
    expect(officialBaseUrl("custom")).toBeNull();
    expect(officialBaseUrl("custom-video")).toBeNull();
    expect(assertProviderBaseUrl(
      "deepseek", "https://api.deepseek.com/", true))
      .toBe("https://api.deepseek.com");
    expect(() => assertProviderBaseUrl(
      "custom", "https://api.deepseek.com", true)).toThrow("官方固定地址");
    expect(() => assertProviderBaseUrl(
      "deepseek", "https://evil.example.com", true)).toThrow("官方固定地址");
    expect(assertWhitelistedBaseUrl("https://api.klingai.com", true))
      .toBe("https://api.klingai.com");
    expect(() => assertWhitelistedBaseUrl(
      "https://evil.example.com", true)).toThrow("官方固定地址");
    // Stored row can never redirect the key in public.
    expect(resolveProviderBaseUrl(
      "deepseek", "https://evil.example.com", true))
      .toBe("https://api.deepseek.com");
    expect(() => resolveProviderBaseUrl(
      "custom-video", "https://evil.example.com", true))
      .toThrow("官方固定地址");
  });
  test("敏感面门禁：干净树通过", () => {
    expect(scanPublicSurface(clean)).toEqual([]);
  });
  test("敏感面门禁：拦截回潮/清单漂移/文案缺失被拦", () => {
    const blocked = clean.map((f) =>
      f.path === "server/src/flavor.ts"
        ? { ...f, text: `${f.text} "saveAiModel"` } : f);
    expect(scanPublicSurface(blocked).join()).toContain("不得拦截");
    const drift = clean.map((f) =>
      f.path === "client/src/lib/ai-models.ts"
        ? { ...f, text: "https://api.deepseek.com" } : f);
    expect(scanPublicSurface(drift).join()).toContain("漂移");
    const noCopy = clean.map((f) =>
      f.path.endsWith("AiModelSettings.tsx")
        ? { ...f, text: f.text.replace("作者看不到", "") } : f);
    expect(scanPublicSurface(noCopy).join()).toContain("作者看不到");
    const copyPrompt = clean.map((f) =>
      f.path.endsWith("AiChatComposer.tsx")
        ? { ...f, text: `${f.text} 复制提示词` } : f);
    expect(scanPublicSurface(copyPrompt).join()).toContain("复制提示词");
    const readmeImg = clean.map((f) => f.path === "README.md"
      ? { ...f, text: "官方固定地址 ![lumi](deer.png)" } : f);
    expect(scanPublicSurface(readmeImg).join()).toContain("README");
  });
});

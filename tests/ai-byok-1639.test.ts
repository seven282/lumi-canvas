// v1.6.39 BYOK AI models: own OpenAI-compatible endpoints for
// the AI chat. Key is write-only (masked hint only), base URL
// is SSRF-guarded, and a failing model falls back to built-in
// (aiAssist wiring is covered by typecheck + the pure call
// helpers here with an injected fetch — no network in tests).
import { describe, expect, test } from "bun:test";
import {
  callByokChat,
  chatCompletionsUrl,
  extractJsonObject,
  maskApiKey,
  parseChatContent,
  validateBaseUrl,
} from "../server/src/ai-byok";
import { AI_PROVIDER_PRESETS, aiProviderPreset } from "../client/src/lib/ai-models";
import { translateText } from "../client/src/lib/i18n";
import { isOwnerViewer } from "../server/src/viewer-guard";
import type { Ctx } from "@hatch/space-sdk";

describe("BYOK AI 模型 v1.6.39", () => {
  test("预设厂商只预填地址，自定义留空", () => {
    const keys = AI_PROVIDER_PRESETS.map((p) => p.key);
    expect(keys).toEqual([
      "openai", "deepseek", "qwen", "kimi", "zhipu", "openrouter", "custom",
    ]);
    for (const preset of AI_PROVIDER_PRESETS) {
      if (preset.key === "custom") expect(preset.baseUrl).toBe("");
      else expect(validateBaseUrl(preset.baseUrl).ok).toBe(true);
    }
    expect(aiProviderPreset("nope").key).toBe("custom");
  });

  test("地址校验：https、去尾斜杠、拒内网/本机/带密码", () => {
    expect(validateBaseUrl(" https://api.deepseek.com/ ")).toEqual({
      ok: true, url: "https://api.deepseek.com",
    });
    for (const bad of [
      "",
      "api.deepseek.com",
      "http://api.deepseek.com",
      "https://user:pass@api.deepseek.com",
      "https://localhost:11434/v1",
      "https://127.0.0.1/v1",
      "https://192.168.1.10/v1",
      "https://10.0.0.5/v1",
      "https://172.16.0.9/v1",
      "https://169.254.169.254/latest",
      "https://[::1]/v1",
      "https://nas.local/v1",
    ]) {
      expect(validateBaseUrl(bad).ok).toBe(false);
    }
    expect(chatCompletionsUrl("https://api.openai.com/v1")).toBe(
      "https://api.openai.com/v1/chat/completions",
    );
    expect(
      chatCompletionsUrl("https://x.example/v1/chat/completions/"),
    ).toBe("https://x.example/v1/chat/completions");
  });

  test("Key 只露掩码提示", () => {
    expect(maskApiKey("sk-1234567890abcd")).toBe("sk-…abcd");
    expect(maskApiKey("short")).toBe("已保存");
    expect(maskApiKey("")).toBe("");
    expect(maskApiKey("sk-1234567890abcd")).not.toContain("1234567890");
  });

  test("响应解析：字符串/分段 content、JSON 提取容错", () => {
    expect(
      parseChatContent({ choices: [{ message: { content: "你好" } }] }),
    ).toBe("你好");
    expect(
      parseChatContent({
        choices: [{ message: { content: [{ text: "a" }, { text: "b" }] } }],
      }),
    ).toBe("ab");
    expect(parseChatContent({})).toBe("");
    expect(parseChatContent(null)).toBe("");
    expect(extractJsonObject('```json\n{"text":"x","shots":[]}\n```')).toEqual({
      text: "x", shots: [],
    });
    expect(extractJsonObject('好的：{"text":"y"} 以上')).toEqual({ text: "y" });
    expect(extractJsonObject("没有 JSON")).toBeNull();
  });

  test("调用带 Bearer Key、拒重定向，错误不泄 Key", async () => {
    const seen: { url: string; auth: string; redirect: string }[] = [];
    const okFetch = async (url: string, init: {
      headers: Record<string, string>; redirect: "error";
    }) => {
      seen.push({ url, auth: init.headers.Authorization ?? "", redirect: init.redirect });
      return {
        ok: true, status: 200,
        json: async () => ({ choices: [{ message: { content: "pong" } }] }),
      };
    };
    const text = await callByokChat(
      { baseUrl: "https://api.deepseek.com", model: "deepseek-chat", apiKey: "sk-secret-1234" },
      "ping",
      { fetchFn: okFetch },
    );
    expect(text).toBe("pong");
    expect(seen[0]?.url).toBe("https://api.deepseek.com/chat/completions");
    expect(seen[0]?.auth).toBe("Bearer sk-secret-1234");
    expect(seen[0]?.redirect).toBe("error");

    const unauthorized = async () => ({
      ok: false, status: 401, json: async () => ({}),
    });
    await expect(
      callByokChat(
        { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-secret-1234" },
        "ping",
        { fetchFn: unauthorized },
      ),
    ).rejects.toThrow("401/403");
    const down = async () => {
      throw new Error("boom sk-secret-1234");
    };
    const failure = await callByokChat(
      { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-secret-1234" },
      "ping",
      { fetchFn: down },
    ).catch((e: Error) => e.message);
    expect(failure).not.toContain("sk-secret");
  });

  test("BYOK 配置与用 Key 仅所有者，编辑者不行", () => {
    const as = (viewer: unknown) => isOwnerViewer({ viewer } as Ctx);
    expect(as(undefined)).toBe(true);
    expect(as({ source: "local", isOwner: true })).toBe(true);
    expect(as({ source: "cloudflare", isOwner: true })).toBe(true);
    expect(as({ source: "peer", role: "edit", isOwner: false })).toBe(false);
    expect(as({ source: "peer", role: "use", isOwner: false })).toBe(false);
    expect(as({ source: "peer", role: "view", isOwner: false })).toBe(false);
    // Share-link visitor: no role, isOwner=false (v1.6.40 item 107).
    expect(as({ source: "cloudflare", isOwner: false })).toBe(false);
    expect(as({ source: "local", isOwner: false })).toBe(false);
    expect(as({ source: "local", onBehalfOf: { role: "edit" } })).toBe(false);
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "AI 模型",
      "AI 模型设置",
      "添加模型",
      "测试连接",
      "选择 AI 模型",
      "内置模型",
      "自有模型没连上，已回落内置模型写好，检查后写回卡片",
      "对话里配自己的模型，失败回落内置。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
  });
});

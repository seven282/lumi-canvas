// v1.6.40 BYOK dialog optimization (code-review execution):
// panel height cap, vendor defaults prefilled without clobbering
// typed input, per-field validation, delete confirmation,
// use-in-place, plus server hardening — wider SSRF ranges,
// status-graded errors, duplicate-name guard.
import { describe, expect, test } from "bun:test";
import {
  byokHttpError,
  callByokChat,
  isDuplicateModelName,
  validateBaseUrl,
} from "../server/src/ai-byok";
import {
  AI_PROVIDER_PRESETS,
  aiProviderPreset,
  applyProviderPreset,
} from "../client/src/lib/ai-models";
import { translateText } from "../client/src/lib/i18n";

describe("BYOK 弹窗优化 v1.6.40", () => {
  test("厂商预填名称/地址/默认模型，不覆盖手填", () => {
    for (const preset of AI_PROVIDER_PRESETS) {
      if (preset.key !== "custom") expect(preset.defaultModel).not.toBe("");
    }
    const fresh = {
      provider: "deepseek", name: "DeepSeek",
      baseUrl: "https://api.deepseek.com", model: "deepseek-chat",
    };
    expect(applyProviderPreset(fresh, "qwen")).toEqual({
      provider: "qwen", name: "通义千问",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "qwen-plus",
    });
    const typed = {
      provider: "deepseek", name: "我的日常",
      baseUrl: "https://proxy.example.com/v1", model: "deepseek-reasoner",
    };
    expect(applyProviderPreset(typed, "kimi")).toEqual({
      ...typed, provider: "kimi",
    });
    // Custom keeps the address, clears only untouched defaults.
    expect(applyProviderPreset(fresh, "custom")).toEqual({
      provider: "custom", name: "DeepSeek",
      baseUrl: "https://api.deepseek.com", model: "",
    });
    expect(aiProviderPreset("nope").defaultModel).toBe("");
  });

  test("地址校验补齐保留段与映射地址", () => {
    for (const bad of [
      "https://foo.localhost/v1",
      "https://100.64.1.1/v1",
      "https://100.127.0.1/v1",
      "https://198.18.0.1/v1",
      "https://192.0.2.1/v1",
      "https://198.51.100.1/v1",
      "https://203.0.113.1/v1",
      "https://240.0.0.1/v1",
      "https://0.0.0.0/v1",
      "https://[::]/v1",
      "https://[::ffff:127.0.0.1]/v1",
      "https://2130706433/v1",
      "https://0x7f000001/v1",
    ]) {
      expect(validateBaseUrl(bad).ok).toBe(false);
    }
    expect(validateBaseUrl("https://100.128.0.1/v1").ok).toBe(true);
    expect(validateBaseUrl("https://api.deepseek.com").ok).toBe(true);
  });

  test("错误按状态分级，超时单独说", async () => {
    expect(byokHttpError(401)).toContain("401/403");
    expect(byokHttpError(404)).toContain("404");
    expect(byokHttpError(429)).toContain("429");
    expect(byokHttpError(503)).toContain("503");
    const timeout = async () => {
      const e = new Error("timed out");
      e.name = "TimeoutError";
      throw e;
    };
    await expect(
      callByokChat(
        { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-x" },
        "ping",
        { fetchFn: timeout },
      ),
    ).rejects.toThrow("超时");
    const huge = async () => ({
      ok: true, status: 200,
      json: async () => ({}),
      text: async () =>
        JSON.stringify({ choices: [{ message: { content: "ok" } }] }) +
        " ".repeat(2_000_000),
    });
    // Body is capped before parse; trailing padding beyond the
    // cap is dropped, valid JSON prefix still parses only when
    // complete — here the cap cuts padding, JSON stays valid.
    await expect(
      callByokChat(
        { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-x" },
        "ping",
        { fetchFn: huge },
      ),
    ).resolves.toBe("ok");
  });

  test("同名配置被拦，编辑自己不算重名", () => {
    const rows = [
      { id: 1, name: "DeepSeek" },
      { id: 2, name: "日常" },
    ];
    expect(isDuplicateModelName(rows, " deepseek ", null)).toBe(true);
    expect(isDuplicateModelName(rows, "DeepSeek", 1)).toBe(false);
    expect(isDuplicateModelName(rows, "新模型", null)).toBe(false);
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "自己的模型，失败回落内置",
      "使用中",
      "已切换到这个模型",
      "编辑模型",
      "显示 Key",
      "隐藏 Key",
      "确定删除这个模型？Key 一并删掉，不能恢复。",
      "模型已保存，已切换到这个模型",
      "接口地址必须用 https，Key 不能明文传输。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
  });
});

// v1.6.41 BYOK review completion (items 107-130): action-level
// behaviour against in-memory SQLite (item 112) — key never
// returned, address change needs the key re-entered, stored
// key never sent to a caller-supplied address, 12 cap, CAS
// conflict, clear-all-keys, non-owner shapes refused — plus
// SSRF/DNS/response-cap pure tests and doc guards.
import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { aiModelActions } from "../server/src/actions/ai-models";
import { byokChatReply } from "../server/src/byok-reply";
import {
  ByokError,
  callByokChat,
  isBlockedHost,
  parseChatContent,
  setByokFetchForTest,
  validateBaseUrl,
} from "../server/src/ai-byok";
import { translateText } from "../client/src/lib/i18n";

const root = join(import.meta.dir, "..");

async function makeCtx(viewer?: unknown) {
  const sqlite = new Database(":memory:");
  for (const file of readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = await Bun.file(join(root, "drizzle", file)).text();
    for (const stmt of sql.split("--> statement-breakpoint"))
      if (stmt.trim()) sqlite.exec(stmt.trim());
  }
  const rawDb = drizzle(sqlite);
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch")
        return async (statements: unknown[]) => {
          // Atomic batch double (review 136): one sqlite
          // transaction, per-statement returning() results —
          // matching production db.batch so CAS zero-row checks
          // and whole-batch rollback are actually exercised.
          const runAll = sqlite.transaction((stmts: { all: () => unknown }[]) =>
            stmts.map((stmt) => stmt.all()));
          return runAll(statements as { all: () => unknown }[]);
        };
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return {
    db: () => db,
    viewer,
    invalidateQueries: () => {},
    // Privileged DNS double (review 108): resolves to a public
    // address so the rebinding check passes without real DNS.
    executePrivileged: async () => ({ addresses: ["93.184.216.34"] }),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request: { parse: (args: unknown) => any };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (ctx: any, args: any) => Promise<any>;
};
const call = async (action: unknown, ctx: unknown, args: unknown) => {
  const a = action as AnyAction;
  return a.handler(ctx, a.request.parse(args));
};

const OWNER = { source: "local", isOwner: true };
const config = (over: Record<string, unknown> = {}) => ({
  name: "日常", provider: "deepseek",
  baseUrl: "https://api.deepseek.com", model: "deepseek-chat",
  apiKey: "sk-test-12345678", ...over,
});

afterEach(() => setByokFetchForTest(null));

describe("BYOK action 行为 v1.6.41", () => {
  test("保存/列出不回传 Key，改地址须重填，CAS 冲突报错", async () => {
    const ctx = await makeCtx(OWNER);
    const saved = await call(aiModelActions.saveAiModel, ctx, config());
    expect(saved.model.keyHint).toBe("sk-…5678");
    expect(JSON.stringify(saved)).not.toContain("sk-test");
    expect(saved.model.version).toBe(1);
    const listed = await call(aiModelActions.listAiModels, ctx, {});
    expect(listed.models).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain("sk-test");
    // Address change without re-entering the key is refused.
    await expect(
      call(aiModelActions.saveAiModel, ctx, config({
        id: saved.model.id, version: 1,
        baseUrl: "https://api.openai.com/v1", apiKey: "",
      })),
    ).rejects.toThrow("重新填 Key");
    // Same address, blank key: keeps key, bumps version.
    const edited = await call(aiModelActions.saveAiModel, ctx, config({
      id: saved.model.id, version: 1, model: "deepseek-reasoner", apiKey: "",
    }));
    expect(edited.model.version).toBe(2);
    expect(edited.model.keyHint).toBe("sk-…5678");
    // Stale version loses the CAS race with a clear message.
    await expect(
      call(aiModelActions.saveAiModel, ctx, config({
        id: saved.model.id, version: 1, apiKey: "",
      })),
    ).rejects.toThrow("已被别处修改");
    // Unknown provider is rejected by the enum, not relabelled.
    await expect(
      call(aiModelActions.saveAiModel, ctx, config({
        name: "另一台", provider: "evilcorp",
      })),
    ).rejects.toThrow();
  });

  test("非 owner 形态全部被拒（含 cloudflare 访客）", async () => {
    const owner = await makeCtx(OWNER);
    const saved = await call(aiModelActions.saveAiModel, owner, config());
    const shapes = [
      { source: "cloudflare", isOwner: false },
      { source: "peer", role: "edit", isOwner: false },
      { source: "peer", role: "view", isOwner: false },
      { source: "local", isOwner: false, onBehalfOf: { role: "edit" } },
      { source: "local", isOwner: false },
    ];
    for (const viewer of shapes) {
      const ctx = { ...owner, viewer };
      await expect(call(aiModelActions.listAiModels, ctx, {})).rejects.toThrow("所有者");
      await expect(
        call(aiModelActions.saveAiModel, ctx, config({ name: "x" })),
      ).rejects.toThrow("所有者");
      await expect(
        call(aiModelActions.deleteAiModel, ctx, { id: saved.model.id }),
      ).rejects.toThrow("所有者");
      await expect(
        call(aiModelActions.testAiModel, ctx, { id: saved.model.id }),
      ).rejects.toThrow("所有者");
      await expect(
        call(aiModelActions.clearAiModelKeys, ctx, {}),
      ).rejects.toThrow("所有者");
    }
    // No viewer = owner's own task/agent, allowed by contract.
    const listed = await call(aiModelActions.listAiModels, { ...owner, viewer: undefined }, {});
    expect(listed.models).toHaveLength(1);
  });

  test("12 上限、删不存在、清空全部 Key", async () => {
    const ctx = await makeCtx(OWNER);
    for (let i = 0; i < 12; i++)
      await call(aiModelActions.saveAiModel, ctx, config({ name: `模型${i}` }));
    await expect(
      call(aiModelActions.saveAiModel, ctx, config({ name: "第十三个" })),
    ).rejects.toThrow("12");
    await expect(
      call(aiModelActions.deleteAiModel, ctx, { id: 9999 }),
    ).rejects.toThrow("不存在");
    const cleared = await call(aiModelActions.clearAiModelKeys, ctx, {});
    expect(cleared.cleared).toBe(12);
    const listed = await call(aiModelActions.listAiModels, ctx, {});
    expect(listed.models.every((m: { keyHint: string }) => m.keyHint === "")).toBe(true);
    // Saving a keyless config without a key is refused.
    await expect(
      call(aiModelActions.saveAiModel, ctx, config({
        id: listed.models[0].id, version: listed.models[0].version,
        name: listed.models[0].name, apiKey: "",
      })),
    ).rejects.toThrow("已清空");
  });

  test("测试连接：已存 Key 只发往已存地址，改模型测新模型", async () => {
    const ctx = await makeCtx(OWNER);
    const saved = await call(aiModelActions.saveAiModel, ctx, config());
    const seen: { url: string; body: string }[] = [];
    setByokFetchForTest(async (url, init) => {
      seen.push({ url, body: typeof init.body === "string" ? init.body : "" });
      return {
        ok: true, status: 200,
        json: async () => ({ choices: [{ message: { content: "pong" } }] }),
      };
    });
    // Changed address + blank key: explicit error, no request.
    await expect(
      call(aiModelActions.testAiModel, ctx, {
        id: saved.model.id, baseUrl: "https://evil.example.com/v1",
        model: "deepseek-chat", apiKey: "",
      }),
    ).rejects.toThrow("先填 Key");
    expect(seen).toHaveLength(0);
    // Changed model, same address: tests the new model name.
    const ok = await call(aiModelActions.testAiModel, ctx, {
      id: saved.model.id, baseUrl: "https://api.deepseek.com",
      model: "deepseek-reasoner", apiKey: "",
    });
    expect(ok.ok).toBe(true);
    expect(seen[0]?.url).toBe("https://api.deepseek.com/chat/completions");
    expect(seen[0]?.body).toContain("deepseek-reasoner");
  });

  test("回落带原因码：配置不存在 / Key 被拒", async () => {
    const ctx = await makeCtx(OWNER);
    const gone = await byokChatReply(ctx as never, 4242, "hi");
    expect(gone.fellBackReason).toBe("config-gone");
    const saved = await call(aiModelActions.saveAiModel, ctx, config());
    setByokFetchForTest(async () => ({
      ok: false, status: 401, json: async () => ({}),
    }));
    const denied = await byokChatReply(ctx as never, saved.model.id, "hi");
    expect(denied.fellBackReason).toBe("auth");
    expect(denied.reply).toBe("");
  });

  test("编辑器语音：ASR/TTS 走官方路由，无 Key/空文案诚实拒绝", async () => {
    const base = await makeCtx(OWNER);
    const blobs = new Map<string, Uint8Array>();
    const ctx = { ...base, blobs: {
      put: async (k: string, b: Uint8Array) => { blobs.set(k, b); },
      getUrl: async (k: string) => `blob://${k}`,
    } };
    const saved = await call(aiModelActions.saveAiModel, ctx, config({
      baseUrl: "https://api.openai.com/v1/chat/completions",
      model: "whisper-1",
    }));
    const seen: string[] = [];
    setByokFetchForTest(async (url) => {
      seen.push(url);
      if (url.endsWith("/audio/transcriptions"))
        return { ok: true, status: 200,
          json: async () => ({ text: "大家好，我是小鹿" }) };
      return { ok: true, status: 200, json: async () => ({}),
        arrayBuffer: async () =>
          new Uint8Array([1, 2, 3]).buffer as ArrayBuffer };
    });
    const asr = await call(aiModelActions.editorSpeech, ctx, {
      kind: "asr", modelId: saved.model.id, text: "",
      audioBase64: Buffer.from("clip").toString("base64"),
      audioMime: "video/mp4",
    });
    expect(asr.text).toBe("大家好，我是小鹿");
    expect(seen[0]).toBe(
      "https://api.openai.com/v1/audio/transcriptions");
    const tts = await call(aiModelActions.editorSpeech, ctx, {
      kind: "tts", modelId: saved.model.id, text: "大家好",
    });
    expect(tts.audioUrl).toContain("blob://tts-");
    expect(seen[1]).toBe("https://api.openai.com/v1/audio/speech");
    expect([...blobs.values()][0]?.length).toBe(3);
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "tts", modelId: saved.model.id, text: "  ",
    })).rejects.toThrow("先写字幕");
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "asr", modelId: saved.model.id, text: "",
    })).rejects.toThrow("没有可识别");
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "tts", modelId: 9999, text: "你好",
    })).rejects.toThrow();
    setByokFetchForTest(async () => ({
      ok: false, status: 500, json: async () => ({}),
    }));
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "tts", modelId: saved.model.id, text: "大家好",
    })).rejects.toThrow("speech endpoint 500");
    setByokFetchForTest(async () => ({
      ok: true, status: 200, json: async () => ({ text: "" }),
      arrayBuffer: async () => new ArrayBuffer(0),
    }));
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "asr", modelId: saved.model.id, text: "",
      audioBase64: Buffer.from("clip").toString("base64"),
    })).rejects.toThrow("没有返回字幕");
    await expect(call(aiModelActions.editorSpeech, ctx, {
      kind: "tts", modelId: saved.model.id, text: "大家好",
    })).rejects.toThrow("音频不合规");
  });
});

describe("SSRF 与响应上限 v1.6.41", () => {
  test("9 类绕过全部拦截，公网地址放行", () => {
    for (const bad of [
      "https://localhost./v1",
      "https://foo.localhost/v1",
      "https://foo.localhost./v1",
      "https://[::ffff:7f00:1]/v1",
      "https://[::]/v1",
      "https://100.64.0.1/v1",
      "https://198.18.0.1/v1",
      "https://224.0.0.1/v1",
      "https://239.1.1.1/v1",
      "https://0.0.0.1/v1",
      "https://[64:ff9b::7f00:1]/v1",
      "https://[64:ff9b:1::1]/v1",
      "https://[fe80::1]/v1",
      "https://[fd00::1]/v1",
      "https://[2001:db8::1]/v1",
      "https://nas.local./v1",
    ]) {
      expect(validateBaseUrl(bad).ok).toBe(false);
    }
    expect(validateBaseUrl("https://api.deepseek.com./v1")).toEqual({
      ok: true, url: "https://api.deepseek.com/v1",
    });
    expect(isBlockedHost("8.8.8.8")).toBe(false);
    expect(isBlockedHost("2606:4700:4700::1111")).toBe(false);
  });

  test("DNS 解析到内网被拒（rebinding）", async () => {
    const fetchFn = async () => ({
      ok: true, status: 200,
      json: async () => ({ choices: [{ message: { content: "pong" } }] }),
    });
    await expect(
      callByokChat(
        { baseUrl: "https://rebind.example.com/v1", model: "m", apiKey: "sk-x" },
        "ping",
        { fetchFn, resolveFn: async () => ["93.184.216.34", "192.168.1.1"] },
      ),
    ).rejects.toThrow("内网");
    await expect(
      callByokChat(
        { baseUrl: "https://ok.example.com/v1", model: "m", apiKey: "sk-x" },
        "ping",
        { fetchFn, resolveFn: async () => ["93.184.216.34"] },
      ),
    ).resolves.toBe("pong");
  });

  test("响应体流式限长、content-type 校验、parts 限长", async () => {
    const big = new Uint8Array(600_000);
    let reads = 0;
    const streaming = async () => ({
      ok: true, status: 200,
      headers: { get: (n: string) => (n === "content-type" ? "application/json" : null) },
      body: {
        getReader: () => ({
          read: async () =>
            reads++ < 2 ? { done: false, value: big } : { done: true },
          cancel: async () => {},
        }),
      },
      json: async () => ({}),
    });
    const failure = await callByokChat(
      { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-x" },
      "ping", { fetchFn: streaming },
    ).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ByokError);
    expect((failure as ByokError).code).toBe("shape");

    const html = async () => ({
      ok: true, status: 200,
      headers: { get: () => "text/html" },
      text: async () => "<html></html>",
      json: async () => ({}),
    });
    await expect(
      callByokChat(
        { baseUrl: "https://api.deepseek.com", model: "m", apiKey: "sk-x" },
        "ping", { fetchFn: html },
      ),
    ).rejects.toThrow("不是 JSON");

    const parts = Array.from({ length: 200 }, () => ({ text: "x".repeat(500) }));
    const text = parseChatContent({ choices: [{ message: { content: parts } }] });
    expect(text.length).toBeLessThanOrEqual(20_000);
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "添加自己的模型",
      "模型读取失败 · 重试",
      "清空全部 Key",
      "放弃未保存的修改？",
      "使用厂商默认地址",
      "自有模型拒绝了 Key，已回落内置",
      "自有模型响应超时，已回落内置",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[一-鿿]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
  });
});

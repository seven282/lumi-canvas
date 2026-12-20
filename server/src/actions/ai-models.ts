// BYOK AI model configs (v1.6.39): the owner configures their
// own OpenAI-compatible models for the AI chat. The API key is
// write-only — list/save responses carry only a masked hint —
// and none of these actions are viewer-readable, so a view-role
// connection cannot see or use the owner's configs.
import { defineAction, z } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "../schema";
import { enforceRateLimit } from "../shared";
import { idSchema } from "../validation";
import {
  callByokChat,
  isDuplicateModelName,
  maskApiKey,
  validateBaseUrl,
} from "../ai-byok";
import { isOwnerViewer } from "../viewer-guard";
import type { Ctx } from "@hatch/space-sdk";

function assertOwner(ctx: Ctx) {
  if (!isOwnerViewer(ctx))
    throw new Error("只有画布所有者能配置自己的 AI 模型。");
}

/** Preset keys the client offers; anything else is custom. */
const KNOWN_PROVIDERS = new Set([
  "openai", "deepseek", "qwen", "kimi", "zhipu", "openrouter", "custom",
]);
const normalizeProvider = (provider: string) =>
  KNOWN_PROVIDERS.has(provider) ? provider : "custom";

const modelOut = z.object({
  id: z.number(),
  name: z.string(),
  provider: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  keyHint: z.string(),
});

type ModelRow = typeof schema.aiModels.$inferSelect;
const toOut = (row: ModelRow) => ({
  id: row.id,
  name: row.name,
  provider: row.provider,
  baseUrl: row.baseUrl,
  model: row.model,
  keyHint: maskApiKey(row.apiKey),
});

const configFields = {
  name: z.string().trim().min(1).max(40),
  provider: z.string().trim().min(1).max(40).default("custom"),
  baseUrl: z.string().trim().min(1).max(300),
  model: z.string().trim().min(1).max(120),
  /** Empty on update = keep the saved key. */
  apiKey: z.string().trim().max(300).default(""),
};

export const aiModelActions = {
  listAiModels: defineAction({
    description:
      "列出已配置的自有 AI 模型（BYOK）：名称、厂商、接口地址、模型名与掩码 Key 提示，不返回 Key 本身。",
    request: z.object({}),
    response: z.object({ models: z.array(modelOut) }),
    async handler(ctx) {
      assertOwner(ctx);
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.aiModels)
        .orderBy(asc(schema.aiModels.id));
      return { models: rows.map(toOut) };
    },
  }),
  saveAiModel: defineAction({
    description:
      "保存一个自有 AI 模型配置（预设厂商或自定义 OpenAI 兼容地址/模型名/Key）；编辑时 Key 留空表示不改，Key 只存服务端不回传。",
    request: z.object({
      id: idSchema.nullable().default(null),
      ...configFields,
    }),
    response: z.object({ model: modelOut }),
    async handler(ctx, args) {
      assertOwner(ctx);
      const checked = validateBaseUrl(args.baseUrl);
      if (!checked.ok) throw new Error(checked.error);
      const db = ctx.db<typeof schema>();
      const all = await db
        .select({ id: schema.aiModels.id, name: schema.aiModels.name })
        .from(schema.aiModels);
      if (isDuplicateModelName(all, args.name, args.id))
        throw new Error("已经有一个同名的模型了，换个名字好区分。");
      if (args.id != null) {
        const [existing] = await db
          .select()
          .from(schema.aiModels)
          .where(eq(schema.aiModels.id, args.id));
        if (!existing) throw new Error("这个模型配置不存在了，刷新后再试。");
        // Never redirect a stored key to a new endpoint: changing
        // the base URL requires re-entering the key.
        if (checked.url !== existing.baseUrl && !args.apiKey)
          throw new Error("改接口地址要重新填 Key，避免已存的 Key 被发到新地址。");
        const [row] = await db
          .update(schema.aiModels)
          .set({
            name: args.name,
            provider: normalizeProvider(args.provider),
            baseUrl: checked.url,
            model: args.model,
            apiKey: args.apiKey || existing.apiKey,
            updatedAt: new Date(),
          })
          .where(eq(schema.aiModels.id, args.id))
          .returning();
        if (!row) throw new Error("保存失败，请再试一次。");
        return { model: toOut(row) };
      }
      if (!args.apiKey) throw new Error("先填 API Key 再保存。");
      if (all.length >= 12)
        throw new Error("最多配置 12 个模型，先删掉不用的。");
      const [row] = await db
        .insert(schema.aiModels)
        .values({
          name: args.name,
          provider: normalizeProvider(args.provider),
          baseUrl: checked.url,
          model: args.model,
          apiKey: args.apiKey,
        })
        .returning();
      if (!row) throw new Error("保存失败，请再试一次。");
      return { model: toOut(row) };
    },
  }),
  deleteAiModel: defineAction({
    description: "删除一个自有 AI 模型配置，连同服务端保存的 Key 一起删掉。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      assertOwner(ctx);
      const deleted = await ctx
        .db<typeof schema>()
        .delete(schema.aiModels)
        .where(eq(schema.aiModels.id, args.id))
        .returning({ id: schema.aiModels.id });
      if (deleted.length === 0)
        throw new Error("这个模型配置不存在了，刷新后再试。");
      return { ok: true };
    },
  }),
  testAiModel: defineAction({
    description:
      "测试自有 AI 模型连接：用填好的地址/模型名/Key（或已保存配置）发一条最小请求，返回是否连通与耗时。",
    request: z.object({
      id: idSchema.nullable().default(null),
      baseUrl: z.string().trim().max(300).default(""),
      model: z.string().trim().max(120).default(""),
      apiKey: z.string().trim().max(300).default(""),
    }),
    response: z.object({
      ok: z.boolean(),
      message: z.string(),
      latencyMs: z.number(),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      await enforceRateLimit(ctx, "ai", "testAiModel", null);
      let config = {
        baseUrl: args.baseUrl,
        model: args.model,
        apiKey: args.apiKey,
      };
      if (args.id != null && !config.apiKey) {
        // Stored key is only ever sent to the exact saved
        // endpoint. A changed model name is safe to test against
        // that endpoint; a changed address is not — say so
        // instead of silently testing the old config.
        const [row] = await ctx
          .db<typeof schema>()
          .select()
          .from(schema.aiModels)
          .where(eq(schema.aiModels.id, args.id));
        if (!row) throw new Error("这个模型配置不存在了，刷新后再试。");
        const wanted = validateBaseUrl(config.baseUrl || row.baseUrl);
        if (!wanted.ok) throw new Error(wanted.error);
        if (wanted.url !== row.baseUrl)
          throw new Error("改了接口地址，先填 Key 再测试，避免已存的 Key 被发到新地址。");
        config = {
          baseUrl: row.baseUrl,
          model: config.model || row.model,
          apiKey: row.apiKey,
        };
      }
      const started = Date.now();
      try {
        await callByokChat(config, "ping", {
          timeoutMs: 20_000,
          maxTokens: 8,
        });
        return {
          ok: true,
          message: "连接成功，这个模型可以用于对话。",
          latencyMs: Date.now() - started,
        };
      } catch (e) {
        return {
          ok: false,
          message: e instanceof Error ? e.message : "连接失败，请检查配置。",
          latencyMs: Date.now() - started,
        };
      }
    },
  }),
};

// BYOK AI model configs (v1.6.39; hardened v1.6.41, review
// items 112/113/118/126): the owner configures their own
// OpenAI-compatible models for the AI chat. The API key is
// write-only — list/save responses carry only a masked hint —
// and every action here is owner-only (viewer.isOwner), so
// editors and share-link visitors cannot see or spend it.
// Keys are plaintext in app.db (no platform secret store);
// clearAiModelKeys is the one-click wipe, exports exclude
// this table. Updates are CAS on version, inserts are a
// single conditional statement so the 12 cap cannot race.
import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, eq, sql } from "drizzle-orm";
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
import { byokPrivileged, byokResolveFn } from "../byok-resolve";
import { isVideoProvider } from "../video-byok";
import type { Ctx } from "@hatch/space-sdk";

const MODEL_GONE = "这个模型配置不存在了，刷新后再试。";
const NAME_TAKEN = "已经有一个同名的模型了，换个名字好区分。";
const MAX_MODELS = "最多配置 12 个模型，先删掉不用的。";

function assertOwner(ctx: Ctx) {
  if (!isOwnerViewer(ctx))
    throw new Error("只有画布所有者能配置自己的 AI 模型。");
}

const modelOut = z.object({
  id: z.number(),
  name: z.string(),
  provider: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  keyHint: z.string(),
  version: z.number(),
});

type ModelRow = typeof schema.aiModels.$inferSelect;
const toOut = (row: ModelRow) => ({
  id: row.id,
  name: row.name,
  provider: row.provider,
  baseUrl: row.baseUrl,
  model: row.model,
  keyHint: maskApiKey(row.apiKey),
  version: row.version,
});

const configFields = {
  name: z.string().trim().min(1).max(40),
  // Same closed set as the client presets (item 118): an
  // unknown provider is rejected, not silently relabelled.
  provider: z
    .enum(["openai", "deepseek", "qwen", "kimi", "zhipu", "openrouter", "custom",
      "kling", "seedance", "vidu", "wanxiang", "hailuo", "veo", "custom-video"])
    .default("custom"),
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
      "保存一个自有 AI 模型配置（预设厂商或自定义 OpenAI 兼容地址/模型名/Key）；编辑时 Key 留空表示不改，Key 只存服务端不回传，带 version 做并发冲突校验。",
    request: z.object({
      id: idSchema.nullable().default(null),
      /** CAS counter from listAiModels; null = legacy caller. */
      version: z.number().int().positive().nullable().default(null),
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
        throw new Error(NAME_TAKEN);
      if (args.id != null) {
        const [existing] = await db
          .select()
          .from(schema.aiModels)
          .where(eq(schema.aiModels.id, args.id));
        if (!existing) throw new Error(MODEL_GONE);
        // Never redirect a stored key to a new endpoint: changing
        // the base URL requires re-entering the key.
        if (checked.url !== existing.baseUrl && !args.apiKey)
          throw new Error("改接口地址要重新填 Key，避免已存的 Key 被发到新地址。");
        if (!existing.apiKey && !args.apiKey)
          throw new Error("这个模型的 Key 已清空，先重新填 Key 再保存。");
        const [row] = await db
          .update(schema.aiModels)
          .set({
            name: args.name,
            provider: args.provider,
            baseUrl: checked.url,
            model: args.model,
            apiKey: args.apiKey || existing.apiKey,
            version: sql`${schema.aiModels.version} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.aiModels.id, args.id),
              eq(schema.aiModels.version, args.version ?? existing.version),
              // Review11: rename cannot race another rename into
              // a duplicate name (unique index 0016 is the backstop).
              sql`NOT EXISTS (SELECT 1 FROM ai_models WHERE lower(name) = lower(${args.name}) AND id <> ${args.id})`,
            ),
          )
          .returning();
        if (!row) {
          const rows = await db
            .select({ id: schema.aiModels.id, name: schema.aiModels.name })
            .from(schema.aiModels);
          if (isDuplicateModelName(rows, args.name, args.id))
            throw new Error(NAME_TAKEN);
          throw new Error("配置已被别处修改，刷新后再试，你这次的修改没有保存。");
        }
        return { model: toOut(row) };
      }
      if (!args.apiKey) throw new Error("先填 API Key 再保存。");
      if (all.length >= 12)
        throw new Error(MAX_MODELS);
      // Conditional insert: cap + duplicate name enforced in the
      // same statement, so concurrent saves cannot slip past.
      const now = Date.now();
      const inserted = (await db.all(sql`
        INSERT INTO ai_models
          (name, provider, base_url, model, api_key, version,
           created_at, updated_at)
        SELECT ${args.name}, ${args.provider}, ${checked.url},
               ${args.model}, ${args.apiKey}, 1, ${now}, ${now}
        WHERE (SELECT COUNT(*) FROM ai_models) < 12
          AND NOT EXISTS (
            SELECT 1 FROM ai_models
            WHERE lower(name) = lower(${args.name}))
        RETURNING id, name, provider, base_url, model, api_key,
                  version, created_at, updated_at
      `)) as Record<string, unknown>[];
      const raw = inserted[0];
      if (!raw) {
        const rows = await db
          .select({ id: schema.aiModels.id, name: schema.aiModels.name })
          .from(schema.aiModels);
        if (rows.length >= 12)
          throw new Error(MAX_MODELS);
        throw new Error(NAME_TAKEN);
      }
      return {
        model: toOut({
          id: Number(raw.id),
          name: String(raw.name),
          provider: String(raw.provider),
          baseUrl: String(raw.base_url),
          model: String(raw.model),
          apiKey: String(raw.api_key),
          version: Number(raw.version),
          createdAt: new Date(Number(raw.created_at)),
          updatedAt: new Date(Number(raw.updated_at)),
        }),
      };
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
        throw new Error(MODEL_GONE);
      return { ok: true };
    },
  }),
  clearAiModelKeys: defineAction({
    description:
      "一键清空全部自有 AI 模型的 Key（配置保留，Key 抹掉）；Key 明文存服务端数据库，怀疑泄露时用它全部作废。",
    request: z.object({}),
    response: z.object({ cleared: z.number() }),
    async handler(ctx) {
      assertOwner(ctx);
      const rows = await ctx
        .db<typeof schema>()
        .update(schema.aiModels)
        .set({
          apiKey: "",
          version: sql`${schema.aiModels.version} + 1`,
          updatedAt: new Date(),
        })
        .returning({ id: schema.aiModels.id });
      return { cleared: rows.length };
    },
  }),
  testAiModel: defineAction({
    privileged: byokPrivileged,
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
        if (!row) throw new Error(MODEL_GONE);
        if (isVideoProvider(row.provider))
          return {
            ok: false,
            message: "video:no-chat-test",
            latencyMs: 0,
          };
        if (!row.apiKey)
          throw new Error("这个模型的 Key 已清空，先重新填 Key 再测试。");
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
          resolveFn: byokResolveFn(ctx),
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

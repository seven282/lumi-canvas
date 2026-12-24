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
import { enforceRateLimit, logActivity, logActivityStatement } from "../shared";
import type { BatchItem } from "drizzle-orm/batch";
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
import { callByokSpeech, callByokTranscribe, SPEECH_MSG }
  from "../ai-speech";
import type { Ctx } from "@hatch/space-sdk";

const MODEL_GONE = "这个模型配置不存在了，刷新后再试。";
const NAME_TAKEN = "已经有一个同名的模型了，换个名字好区分。";
const MAX_MODELS = "最多配置 12 个模型，先删掉不用的。";

/** Audit detail for BYOK changes (review14 #465): model
 *  name/provider/host only — never the key, never the full
 *  base URL path/query. */
function auditDetail(name: string, provider: string, baseUrl: string, model: string): string {
  let host = "";
  try { host = new URL(baseUrl).host; } catch { host = ""; }
  return `「${name}」${provider} ${host} ${model}`.slice(0, 200);
}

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
      /** CAS counter from listAiModels; required on update
       *  (review14 #463), null only when creating. */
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
        // Review14 #463: an update without version used to CAS
        // against the just-read current version, which always
        // hits — silently overwriting another device's save.
        if (args.version == null)
          throw new Error("配置版本信息缺失，刷新后再试，你这次的修改没有保存。");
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
        // Audit rides the same batch (review14 #465), guarded
        // by the same CAS condition so a lost race logs nothing.
        const audit = logActivityStatement(ctx, null, "修改AI模型",
          auditDetail(args.name, args.provider, checked.url, args.model),
          sql`EXISTS (SELECT 1 FROM ai_models WHERE id = ${args.id} AND version = ${args.version} AND NOT EXISTS (SELECT 1 FROM ai_models WHERE lower(name) = lower(${args.name}) AND id <> ${args.id}))`);
        const batchResults = await db.batch([
          audit,
          db.update(schema.aiModels)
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
              eq(schema.aiModels.version, args.version),
              // Review11: rename cannot race another rename into
              // a duplicate name (unique index 0016 is the backstop).
              sql`NOT EXISTS (SELECT 1 FROM ai_models WHERE lower(name) = lower(${args.name}) AND id <> ${args.id})`,
            ),
          )
          .returning() as BatchItem<"sqlite">,
        ]);
        const [row] = batchResults[1] as ModelRow[];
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
      const audit = logActivityStatement(ctx, null, "新增AI模型",
        auditDetail(args.name, args.provider, checked.url, args.model),
        sql`(SELECT COUNT(*) FROM ai_models) < 12 AND NOT EXISTS (SELECT 1 FROM ai_models WHERE lower(name) = lower(${args.name}))`);
      const insertResults = await db.batch([
        audit,
        db.insert(schema.aiModels).select(
          db.select({
            id: sql<number>`NULL`.as("id"),
            name: sql<string>`${args.name}`.as("name"),
            provider: sql<string>`${args.provider}`.as("provider"),
            baseUrl: sql<string>`${checked.url}`.as("baseUrl"),
            model: sql<string>`${args.model}`.as("model"),
            apiKey: sql<string>`${args.apiKey}`.as("apiKey"),
            version: sql<number>`1`.as("version"),
            createdAt: sql<number>`${now}`.as("createdAt"),
            updatedAt: sql<number>`${now}`.as("updatedAt"),
          }).from(sql`(SELECT 1 AS one)`)
            .where(sql`(SELECT COUNT(*) FROM ai_models) < 12 AND NOT EXISTS (SELECT 1 FROM ai_models WHERE lower(name) = lower(${args.name}))`),
        ).returning() as BatchItem<"sqlite">,
      ]);
      const inserted = insertResults[1] as ModelRow[];
      const raw = inserted[0];
      if (!raw) {
        const rows = await db
          .select({ id: schema.aiModels.id, name: schema.aiModels.name })
          .from(schema.aiModels);
        if (rows.length >= 12)
          throw new Error(MAX_MODELS);
        throw new Error(NAME_TAKEN);
      }
      return { model: toOut(raw) };
    },
  }),
  deleteAiModel: defineAction({
    description: "删除一个自有 AI 模型配置，连同服务端保存的 Key 一起删掉。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      assertOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.aiModels)
        .where(eq(schema.aiModels.id, args.id));
      if (!existing) throw new Error(MODEL_GONE);
      const audit = logActivityStatement(ctx, null, "删除AI模型",
        auditDetail(existing.name, existing.provider, existing.baseUrl, existing.model),
        sql`EXISTS (SELECT 1 FROM ai_models WHERE id = ${args.id})`);
      const results = await db.batch([
        audit,
        db.delete(schema.aiModels)
          .where(eq(schema.aiModels.id, args.id))
          .returning({ id: schema.aiModels.id }) as BatchItem<"sqlite">,
      ]);
      const deleted = results[1] as { id: number }[];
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
      const db = ctx.db<typeof schema>();
      const keyed = await db.select({ id: schema.aiModels.id })
        .from(schema.aiModels)
        .where(sql`${schema.aiModels.apiKey} <> ''`);
      const audit = logActivityStatement(ctx, null, "清空AI模型Key",
        `清空 ${keyed.length} 个模型的 Key`);
      const results = await db.batch([
        audit,
        db.update(schema.aiModels)
          .set({
            apiKey: "",
            version: sql`${schema.aiModels.version} + 1`,
            updatedAt: new Date(),
          })
          .returning({ id: schema.aiModels.id }) as BatchItem<"sqlite">,
      ]);
      const rows = results[1] as { id: number }[];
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
      let auditName = "";
      let auditProvider = "";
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
        auditName = row.name;
        auditProvider = row.provider;
        if (isVideoProvider(row.provider)) {
          await logActivity(ctx, null, "测试AI模型",
            `${auditDetail(row.name, row.provider, row.baseUrl, row.model)} 视频模型不做对话测试`);
          return {
            ok: false,
            message: "video:no-chat-test",
            latencyMs: 0,
          };
        }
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
        await logActivity(ctx, null, "测试AI模型", `${auditDetail(auditName, auditProvider, config.baseUrl, config.model)} 连接成功`);
        return {
          ok: true,
          message: "连接成功，这个模型可以用于对话。",
          latencyMs: Date.now() - started,
        };
      } catch (e) {
        await logActivity(ctx, null, "测试AI模型",
          `${auditDetail(auditName, auditProvider, config.baseUrl, config.model)} 连接失败`);
        return {
          ok: false,
          message: e instanceof Error ? e.message : "连接失败，请检查配置。",
          latencyMs: Date.now() - started,
        };
      }
    },
  }),

  editorSpeech: defineAction({
    privileged: byokPrivileged,
    description:
      "Editor speech: ASR/TTS via the owner's own model endpoint; errors without a key, never faked.",
    request: z.object({
      kind: z.enum(["asr", "tts"]),
      modelId: idSchema,
      text: z.string().max(2000).default(""),
      audioBase64: z.string().max(28_000_000).default(""),
      audioMime: z.string().max(80).default(""),
    }),
    response: z.object({
      text: z.string(), audioUrl: z.string(),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      await enforceRateLimit(ctx, "ai", "editorSpeech", null);
      const rows = await ctx.db<typeof schema>().select()
        .from(schema.aiModels)
        .where(eq(schema.aiModels.id, args.modelId));
      const row = rows[0];
      if (!row) throw new Error(MODEL_GONE);
      const config = { baseUrl: row.baseUrl, model: row.model,
        apiKey: row.apiKey };
      if (args.kind === "tts") {
        if (!args.text.trim())
          throw new Error(SPEECH_MSG.noText);
        const bytes = await callByokSpeech(config, args.text,
          byokResolveFn(ctx));
        const key = `tts-${Date.now()}-${args.modelId}.mp3`;
        await ctx.blobs.put(key, bytes,
          { contentType: "audio/mpeg" });
        return { text: "",
          audioUrl: await ctx.blobs.getUrl(key) };
      }
      if (!args.audioBase64)
        throw new Error(SPEECH_MSG.noAudio);
      const bytes = Uint8Array.from(
        atob(args.audioBase64), (c) => c.charCodeAt(0));
      const text = await callByokTranscribe(config, bytes,
        args.audioMime, byokResolveFn(ctx));
      return { text, audioUrl: "" };
    },
  }),
};

// BYOK direct chat reply (v1.6.39; failure reasons v1.6.41,
// review item 121): when the owner picks an own model in the
// canvas chat, that model answers in-canvas. A failure returns
// its reason code (auth/timeout/http/shape/config-gone) so the
// caller can fall back AND tell the user which kind it was;
// the reason is logged to ops (status/duration only, never the
// key or the prompt).
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { ByokError, byokErrorCode, callByokChat, type ByokErrorCode } from "./ai-byok";
import { recordOps } from "./shared-ops";
import { isOwnerViewer } from "./viewer-guard";
import { byokResolveFn } from "./byok-resolve";
import { resolveProviderBaseUrl } from "./provider-presets";
export { byokPrivileged } from "./byok-resolve";

type ByokReply =
  | { reply: string; engine: string; fellBackReason: null }
  | { reply: ""; engine: string; fellBackReason: ByokErrorCode };

export async function byokChatReply(
  ctx: Ctx,
  modelId: number,
  prompt: string,
): Promise<ByokReply> {
  if (!isOwnerViewer(ctx))
    return { reply: "", engine: "内置模型", fellBackReason: "auth" };
  const [config] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.aiModels)
    .where(eq(schema.aiModels.id, modelId));
  if (!config)
    return { reply: "", engine: "内置模型", fellBackReason: "config-gone" };
  const started = Date.now();
  try {
    const reply = await callByokChat(
      { ...config,
        baseUrl: resolveProviderBaseUrl(config.provider, config.baseUrl) },
      prompt, {
      timeoutMs: 120_000,
      resolveFn: byokResolveFn(ctx),
    });
    return {
      reply: reply.trim().slice(0, 8000),
      engine: config.name || config.model,
      fellBackReason: null,
    };
  } catch (e) {
    const reason = byokErrorCode(e);
    const status = e instanceof ByokError ? e.status : 0;
    await recordOps(
      ctx, "error", "ai", "sendToChat", null,
      `byok-fallback reason=${reason} status=${status}`,
      Date.now() - started,
    );
    return { reply: "", engine: "内置模型", fellBackReason: reason };
  }
}

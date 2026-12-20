// BYOK direct chat reply (v1.6.39): when the owner picks an
// own model in the canvas chat, that model answers in-canvas;
// null means "fall back to the built-in path" for any reason
// (not owner, config gone, endpoint failure).
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { callByokChat } from "./ai-byok";
import { isOwnerViewer } from "./viewer-guard";

export async function byokChatReply(
  ctx: Ctx,
  modelId: number,
  prompt: string,
): Promise<{ reply: string; engine: string } | null> {
  if (!isOwnerViewer(ctx)) return null;
  const [config] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.aiModels)
    .where(eq(schema.aiModels.id, modelId));
  if (!config) return null;
  try {
    const reply = await callByokChat(config, prompt, {
      timeoutMs: 120_000,
    });
    return {
      reply: reply.trim().slice(0, 8000),
      engine: config.name || config.model,
    };
  } catch {
    return null;
  }
}

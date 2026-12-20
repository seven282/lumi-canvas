// Component engineering (v1.3.4): kind labels, activity log,
// observability + rate limiting split verbatim from shared.ts —
// see docs/COMPONENTS.md. Behaviour unchanged; shared.ts
// re-exports these so action imports hold.
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, count, eq, gt, inArray, sql } from "drizzle-orm";
import * as schema from "./schema";
import { RATE_LIMITS, rateLimitDecision, redactLogText } from "./core";

export const KIND_LABELS: Record<string, string> = {
  text: "文字",
  character: "人物",
  image: "参考图",
  prompt: "提示词",
  shot: "镜头",
  note: "便签",
  ipadapter: "IP-Adapter",
  instantid: "InstantID",
  frame: "分组框",
  comment: "批注",
  shape: "图形",
  audio: "音频",
  subject: "主体",
  ui: "UI 设计",
  lottie: "Lottie 动画",
};

export async function boardNameOf(ctx: Ctx, boardId: number | null): Promise<string> {
  if (boardId == null) return "";
  const [row] = await ctx
    .db<typeof schema>()
    .select({ name: schema.boards.name })
    .from(schema.boards)
    .where(eq(schema.boards.id, boardId))
    .limit(1);
  return row?.name ?? "";
}

/** Best-effort activity log; never blocks the real operation. */
export async function logActivity(
  ctx: Ctx,
  boardId: number | null,
  action: string,
  detail: string,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    await db.insert(schema.activityLog).values({
      boardId,
      boardName: await boardNameOf(ctx, boardId),
      action: action.slice(0, 40),
      detail: redactLogText(detail).slice(0, 200),
    });
    // Count + targeted oldest-only fetch (review 142): the old
    // prune loaded every activity id on every single write.
    const [totalRow] = await db.select({ n: count() }).from(schema.activityLog);
    const total = totalRow?.n ?? 0;
    if (total > 600) {
      const stale = await db
        .select({ id: schema.activityLog.id })
        .from(schema.activityLog)
        .orderBy(asc(schema.activityLog.id))
        .limit(total - 500);
      if (stale.length > 0) {
        await db
          .delete(schema.activityLog)
          .where(inArray(schema.activityLog.id, stale.map((r) => r.id)));
      }
    }
  } catch {
    /* logging must never break editing */
  }
}


/** Observability + rate limiting (shipwright): expensive actions
 *  record a hit in ops_log and are refused past the bucket ceiling;
 *  rejections/conflicts/client errors land in the same bounded log
 *  the 数据与安全 panel reads. Best-effort pruning keeps it small. */
export async function recordOps(
  ctx: Ctx,
  kind: "rate" | "rate-rejected" | "error" | "slow" | "conflict",
  bucket: string,
  action: string,
  boardId: number | null,
  detail: string,
  durationMs = 0,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    await db.insert(schema.opsLog).values({
      kind,
      bucket: bucket.slice(0, 24),
      action: action.slice(0, 40),
      boardId,
      detail: redactLogText(detail).slice(0, 200),
      durationMs: Math.max(0, Math.round(durationMs)),
    });
    // Same targeted prune (review 142), preserving the
    // opsPruneStaleIds semantics: only past 1200 rows, rate rows
    // inside the 1h window are never pruned, non-rate keeps the
    // newest 800. Done as two bounded DELETEs, no full id scan.
    const [totalRow] = await db.select({ n: count() }).from(schema.opsLog);
    if ((totalRow?.n ?? 0) > 1200) {
      const hourAgoMs = Date.now() - 3_600_000;
      await db.delete(schema.opsLog).where(sql`
        ${schema.opsLog.id} IN (
          SELECT id FROM ops_log WHERE kind <> 'rate'
          ORDER BY id DESC LIMIT -1 OFFSET 800)`);
      await db.delete(schema.opsLog).where(and(
        eq(schema.opsLog.kind, "rate"),
        sql`${schema.opsLog.createdAt} <= ${hourAgoMs}`,
      ));
    }
  } catch {
    /* observability must never break editing */
  }
}

export async function enforceRateLimit(
  ctx: Ctx,
  bucket: string,
  action: string,
  boardId: number | null,
): Promise<void> {
  const limit = RATE_LIMITS[bucket];
  if (!limit) return;
  const now = Date.now();
  let hits: number[] = [];
  try {
    const rows = await ctx
      .db<typeof schema>()
      .select({ createdAt: schema.opsLog.createdAt })
      .from(schema.opsLog)
      .where(
        and(
          eq(schema.opsLog.kind, "rate"),
          eq(schema.opsLog.bucket, bucket),
          gt(schema.opsLog.createdAt, new Date(now - 3_600_000)),
        ),
      );
    hits = rows.map((r) => r.createdAt.getTime());
  } catch {
    return; // log unavailable: fail open for the owner, never lock them out
  }
  const decision = rateLimitDecision(bucket, hits, now);
  if (!decision.allowed) {
    await recordOps(
      ctx,
      "rate-rejected",
      bucket,
      action,
      boardId,
      `${limit.label}触发限流（${decision.window === "minute" ? "每分钟" : "每小时"}上限），${decision.retryAfterSec} 秒后可重试`,
    );
    await logActivity(
      ctx,
      boardId,
      "触发限流",
      `${limit.label}太频繁，请等 ${decision.retryAfterSec} 秒再试`,
    );
    throw new Error(
      `${limit.label}太频繁了，请等 ${decision.retryAfterSec} 秒再试（防刷保护，内容没丢）。`,
    );
  }
  await recordOps(ctx, "rate", bucket, action, boardId, "");
}

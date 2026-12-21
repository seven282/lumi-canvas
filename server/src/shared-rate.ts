// Rate limiting (review11 split from shared-ops.ts): atomic
// conditional-insert check+record, viewer bucket at quarter
// quota. Re-exported via shared.ts so action imports hold.
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import * as schema from "./schema";
import { RATE_LIMITS, rateLimitDecision } from "./core";
import { isOwnerViewer } from "./viewer-guard";
import { logActivity, recordOps } from "./shared-ops";

export async function enforceRateLimit(
  ctx: Ctx,
  bucket: string,
  action: string,
  boardId: number | null,
): Promise<void> {
  const base = RATE_LIMITS[bucket];
  if (!base) return;
  // Review11: non-owner viewers get their own bucket at a
  // quarter quota, so a share visitor cannot exhaust the
  // owner's allowance; check+record is ONE conditional
  // INSERT..SELECT, so concurrent calls cannot all pass a
  // read-then-write check. Owner keeps fail-open (never lock
  // the owner out on a log fault); viewers fail closed.
  const owner = isOwnerViewer(ctx);
  const key = owner ? bucket : `${bucket}:v`;
  const perMinute = owner ? base.perMinute : Math.max(5, Math.ceil(base.perMinute / 4));
  const perHour = owner ? base.perHour : Math.max(20, Math.ceil(base.perHour / 4));
  const now = Date.now();
  let inserted: unknown[] = [];
  try {
    inserted = await ctx.db<typeof schema>().all(sql`
      INSERT INTO ops_log (kind, bucket, action, board_id, detail, duration_ms, created_at)
      SELECT 'rate', ${key}, ${action.slice(0, 40)}, ${boardId}, '', 0, ${now}
      WHERE (SELECT COUNT(*) FROM ops_log
             WHERE kind = 'rate' AND bucket = ${key}
               AND created_at > ${now - 60_000}) < ${perMinute}
        AND (SELECT COUNT(*) FROM ops_log
             WHERE kind = 'rate' AND bucket = ${key}
               AND created_at > ${now - 3_600_000}) < ${perHour}
      RETURNING id`);
  } catch {
    if (owner) return;
    throw new Error(`${base.label}暂时不可用，请稍后再试。`);
  }
  if (inserted.length > 0) return;
  // Rejected: retry-after from the oldest in-window hit
  // (bounded read), then the usual ops/activity record.
  let retryAfterSec = 60;
  let windowLabel = "每分钟";
  try {
    const rows = await ctx.db<typeof schema>()
      .select({ createdAt: schema.opsLog.createdAt })
      .from(schema.opsLog)
      .where(and(
        eq(schema.opsLog.kind, "rate"),
        eq(schema.opsLog.bucket, key),
        gt(schema.opsLog.createdAt, new Date(now - 3_600_000)),
      ))
      .orderBy(asc(schema.opsLog.createdAt))
      .limit(perHour);
    const decision = rateLimitDecision(
      bucket, rows.map((r) => r.createdAt.getTime()), now,
      { perMinute, perHour });
    retryAfterSec = decision.retryAfterSec || retryAfterSec;
    if (decision.window === "hour") windowLabel = "每小时";
  } catch { /* retry hint is best-effort */ }
  await recordOps(ctx, "rate-rejected", key, action, boardId,
    `${base.label}触发限流（${windowLabel}上限），${retryAfterSec} 秒后可重试`);
  await logActivity(ctx, boardId, "触发限流",
    `${base.label}太频繁，请等 ${retryAfterSec} 秒再试`);
  throw new Error(
    `${base.label}太频繁了，请等 ${retryAfterSec} 秒再试（防刷保护，内容没丢）。`,
  );
}

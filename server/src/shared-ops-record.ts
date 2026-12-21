import type { Ctx } from "@hatch/space-sdk";
import { and, count, eq, sql } from "drizzle-orm";
import * as schema from "./schema";
import { redactLogText } from "./core";
async function pruneOps(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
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
}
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
    await pruneOps(ctx);
  } catch {
  }
}
export async function recordOpsCapped(
  ctx: Ctx,
  row: {
    kind: "rate" | "error" | "slow";
    bucket: string;
    action: string;
    boardId: number | null;
    detail: string;
    durationMs?: number;
  },
  cap: { kinds: string[]; bucket?: string; perMinute: number },
): Promise<boolean> {
  try {
    const db = ctx.db<typeof schema>();
    const now = Date.now();
    const kindList = sql.join(
      cap.kinds.map((k) => sql`${k}`), sql`, `);
    const bucketGuard = cap.bucket == null
      ? sql``
      : sql` AND bucket = ${cap.bucket}`;
    const inserted = await db.all(sql`
      INSERT INTO ops_log (kind, bucket, action, board_id, detail, duration_ms, created_at)
      SELECT ${row.kind}, ${row.bucket.slice(0, 24)}, ${row.action.slice(0, 40)},
             ${row.boardId}, ${redactLogText(row.detail).slice(0, 200)},
             ${Math.max(0, Math.round(row.durationMs ?? 0))}, ${now}
      WHERE (SELECT COUNT(*) FROM ops_log
             WHERE kind IN (${kindList})${bucketGuard}
               AND created_at > ${now - 60_000}) < ${cap.perMinute}
      RETURNING id`);
    if (inserted.length === 0) return false;
    await pruneOps(ctx);
    return true;
  } catch {
    return false;
  }
}

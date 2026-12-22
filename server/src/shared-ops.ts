import type { Ctx } from "@hatch/space-sdk";
import { asc, count, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { redactLogText } from "./core";
import { actorOf } from "./viewer-guard";
export const KIND_LABELS: Record<string, string> = {
  text: "文字", character: "人物", image: "参考图", prompt: "提示词",
  shot: "镜头", note: "便签", ipadapter: "IP-Adapter", instantid: "InstantID",
  frame: "分组框", comment: "批注", shape: "图形", audio: "音频",
  subject: "主体", ui: "UI 设计", lottie: "Lottie 动画",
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
export const ACTIVITY_RETENTION_DAYS = 90;
export const ACTIVITY_RETENTION_MAX = 5000;
export function logActivityStatement(
  ctx: Ctx,
  boardId: number | null,
  action: string,
  detail: string,
  guardSql?: ReturnType<typeof sql>,
  boardName = "",
): BatchItem<"sqlite"> {
  const actor = actorOf(ctx);
  const values = {
    boardId,
    boardName,
    action: action.slice(0, 40),
    detail: redactLogText(detail).slice(0, 200),
    actorRole: actor.role,
    actorKind: actor.kind,
  };
  const db = ctx.db<typeof schema>();
  if (!guardSql) {
    return db.insert(schema.activityLog).values(values) as BatchItem<"sqlite">;
  }
  const now = Date.now();
  return db.insert(schema.activityLog).select(
    db.select({
      id: sql<number>`NULL`.as("id"),
      boardId: sql<number | null>`${values.boardId}`.as("boardId"),
      boardName: sql<string>`${values.boardName}`.as("boardName"),
      action: sql<string>`${values.action}`.as("action"),
      detail: sql<string>`${values.detail}`.as("detail"),
      actorRole: sql<string>`${values.actorRole}`.as("actorRole"),
      actorKind: sql<string>`${values.actorKind}`.as("actorKind"),
      createdAt: sql<number>`${now}`.as("createdAt"),
    }).from(sql`(SELECT 1 AS one)`).where(guardSql),
  ) as unknown as BatchItem<"sqlite">;
}
export async function logActivity(
  ctx: Ctx,
  boardId: number | null,
  action: string,
  detail: string,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    const actor = actorOf(ctx);
    await db.insert(schema.activityLog).values({
      boardId,
      boardName: await boardNameOf(ctx, boardId),
      action: action.slice(0, 40),
      detail: redactLogText(detail).slice(0, 200),
      actorRole: actor.role,
      actorKind: actor.kind,
    });
    const cutoff = new Date(
      Date.now() - ACTIVITY_RETENTION_DAYS * 86_400_000);
    await db.delete(schema.activityLog)
      .where(lt(schema.activityLog.createdAt, cutoff));
    // Review18 #592: retention cap is PER BOARD bucket (null =
    // global bucket) — one project's burst must not evict another
    // project's audit trail. Age cutoff above stays global.
    const inBucket = boardId == null
      ? isNull(schema.activityLog.boardId)
      : eq(schema.activityLog.boardId, boardId);
    const [totalRow] = await db.select({ n: count() })
      .from(schema.activityLog).where(inBucket);
    const total = totalRow?.n ?? 0;
    if (total > ACTIVITY_RETENTION_MAX + 500) {
      const stale = await db
        .select({ id: schema.activityLog.id })
        .from(schema.activityLog)
        .where(inBucket)
        .orderBy(asc(schema.activityLog.id))
        .limit(total - ACTIVITY_RETENTION_MAX);
      if (stale.length > 0) {
        await db
          .delete(schema.activityLog)
          .where(inArray(schema.activityLog.id, stale.map((r) => r.id)));
      }
    }
  } catch {
    try {
      await ctx.db<typeof schema>().insert(schema.opsLog).values({
        kind: "error",
        bucket: "audit",
        action: "logActivity",
        boardId,
        detail: `审计日志写入失败：${action.slice(0, 40)}`,
        durationMs: 0,
      });
    } catch { /* observability must never break editing */ }
  }
}
export { recordOps, recordOpsCapped } from "./shared-ops-record";

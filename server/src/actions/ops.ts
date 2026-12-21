// Component engineering (v1.0.0): ops actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, count, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import * as schema from "../schema";
import { okResponse, logActivity, recordOps, activityOut } from "../shared";
import { idSchema, optionalIdSchema, labelSchema } from "../validation";
import { isOwnerViewer } from "../viewer-guard";

export const opsActions = {
  listActivity: defineAction({
    description: "列出操作记录（谁改了什么），可只看当前项目或全部，新到旧。",
    request: z.object({
      boardId: optionalIdSchema,
      limit: z.number().int().min(1).max(500).default(120),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({ entries: z.array(activityOut), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows =
        args.boardId != null
          ? await db
              .select()
              .from(schema.activityLog)
              .where(eq(schema.activityLog.boardId, args.boardId))
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(args.limit ?? 120)
              .offset(args.offset ?? 0)
          : await db
              .select()
              .from(schema.activityLog)
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(args.limit ?? 120)
              .offset(args.offset ?? 0);
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.activityLog)
        .where(
          args.boardId != null
            ? eq(schema.activityLog.boardId, args.boardId)
            : undefined,
        );
      return {
        total: totalRow?.n ?? rows.length,
        entries: rows.map((r) => ({
          id: r.id,
          boardId: r.boardId,
          boardName: r.boardName,
          action: r.action,
          detail: r.detail,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  logClientActivity: defineAction({
    description:
      "把客户端发生的操作（导出、自动备份、批量生成等）记入操作记录。",
    request: z.object({
      boardId: optionalIdSchema,
      action: labelSchema,
      detail: z.string().trim().max(200).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      // Bounded + attributed (review 134): this sink is open to
      // read-only viewers, so cap it like reportOps (30/min),
      // verify the board exists, and mark viewer-sourced rows —
      // otherwise anyone could forge audit entries and flush the
      // real history out of the 500-row retention window.
      const db = ctx.db<typeof schema>();
      if (args.boardId != null) {
        const [board] = await db.select({ id: schema.boards.id })
          .from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
        if (!board) return { ok: true };
      }
      const recent = await db.select({ id: schema.opsLog.id })
        .from(schema.opsLog)
        .where(and(
          eq(schema.opsLog.kind, "rate"),
          eq(schema.opsLog.bucket, "client-act"),
          gt(schema.opsLog.createdAt, new Date(Date.now() - 60_000)),
        ))
        .limit(31);
      if (recent.length >= 30) return { ok: true };
      await recordOps(ctx, "rate", "client-act", "logClientActivity", args.boardId, "");
      // Review #432: visitors may not write the formal activity
      // log at all (arbitrary action/detail forged entries and
      // flushed real history). Their hits stay in ops rate rows.
      if (!!ctx.viewer && !isOwnerViewer(ctx)) return { ok: true };
      await logActivity(ctx, args.boardId, args.action, args.detail);
      return { ok: true };
    },
  }),
  getSyncStatus: defineAction({
    description: "查询项目同步状态：服务端更新时间、卡片数，供客户端显示已同步/冲突提示。",
    request: z.object({ boardId: idSchema }),
    response: z.object({
      boardId: z.number(),
      updatedAt: z.string(),
      nodeCount: z.number(),
      serverTime: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Two parallel reads (review 168): every canvas write now
      // bumps boards.updatedAt/rev (review 132), so the old
      // third query — newest node by updatedAt, an unindexed
      // full-board scan+sort every poll — is gone.
      const [[board], [countRow]] = await Promise.all([
        db.select().from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1),
        db.select({ n: count() }).from(schema.nodes).where(eq(schema.nodes.boardId, args.boardId)),
      ]);
      if (!board) throw new Error("这个项目不存在了。");
      const newest = board.updatedAt.getTime();
      return {
        boardId: board.id,
        updatedAt: new Date(newest).toISOString(),
        nodeCount: countRow?.n ?? 0,
        serverTime: new Date().toISOString(),
      };
    },
  }),
  reportOps: defineAction({
    description: "客户端上报一条错误/慢操作记录到运行状态日志（不含卡片内容）。",
    request: z.object({
      kind: z.enum(["error", "slow"]),
      action: labelSchema,
      message: z.string().max(200).default(""),
      durationMs: z.number().min(0).max(600_000).default(0),
      boardId: optionalIdSchema,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      // v1.6.10: client-reported rows are capped per minute so a
      // looping error reporter cannot flood ops_log (and, before
      // the prune fix, flush rate-limit hits). Excess reports are
      // dropped silently — the client already has the error.
      const db = ctx.db<typeof schema>();
      const recent = await db
        .select({ id: schema.opsLog.id })
        .from(schema.opsLog)
        .where(
          and(
            inArray(schema.opsLog.kind, ["error", "slow"]),
            gt(schema.opsLog.createdAt, new Date(Date.now() - 60_000)),
          ),
        )
        .limit(31);
      if (recent.length < 30) {
        await recordOps(ctx, args.kind, "", args.action, args.boardId, args.message, args.durationMs);
      }
      return { ok: true };
    },
  }),
  listOps: defineAction({
    description: "列出运行状态：限流、保存冲突、错误与慢操作记录（新到旧，可按 kind 过滤分页，计数为全表 SQL 统计）。",
    request: z.object({
      limit: z.number().int().min(1).max(200).default(80),
      offset: z.number().int().min(0).max(100000).default(0),
      kind: z.enum(["rate-rejected", "error", "slow", "conflict"]).optional(),
    }),
    response: z.object({
      entries: z.array(z.object({
        id: z.number(), kind: z.string(), bucket: z.string(),
        action: z.string(), detail: z.string(),
        durationMs: z.number(), createdAt: z.string(),
      })),
      total: z.number(),
      counts: z.object({
        rateRejected: z.number(), conflicts: z.number(),
        errors: z.number(), slow: z.number(),
        generateLastHour: z.number(), aiLastHour: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Entries filtered+paginated in SQL; counts are full-table
      // SQL aggregates (the old newest-1000 window under-reported
      // both once rate hits flooded the log).
      const visible = args.kind
        ? eq(schema.opsLog.kind, args.kind)
        : ne(schema.opsLog.kind, "rate");
      const rows = await db.select().from(schema.opsLog).where(visible)
        .orderBy(desc(schema.opsLog.id))
        .limit(args.limit ?? 80).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() })
        .from(schema.opsLog).where(visible);
      const byKind = await db.select({ kind: schema.opsLog.kind, n: count() })
        .from(schema.opsLog).groupBy(schema.opsLog.kind);
      const countOf = (kind: string) => byKind.find((r) => r.kind === kind)?.n ?? 0;
      const hourAgo = new Date(Date.now() - 3_600_000);
      const lastHour = async (bucket: string) => {
        const [row] = await db.select({ n: count() }).from(schema.opsLog)
          .where(and(eq(schema.opsLog.kind, "rate"),
            eq(schema.opsLog.bucket, bucket), gt(schema.opsLog.createdAt, hourAgo)));
        return row?.n ?? 0;
      };
      return {
        total: totalRow?.n ?? rows.length,
        entries: rows.map((r) => ({
          id: r.id, kind: r.kind, bucket: r.bucket, action: r.action,
          detail: r.detail, durationMs: r.durationMs,
          createdAt: r.createdAt.toISOString(),
        })),
        counts: {
          rateRejected: countOf("rate-rejected"),
          conflicts: countOf("conflict"),
          errors: countOf("error"),
          slow: countOf("slow"),
          generateLastHour: await lastHour("generate"),
          aiLastHour: await lastHour("ai"),
        },
      };
    },
  }),
  getHealth: defineAction({
    description: "健康检查：数据库可达、项目/卡片计数、外键强制状态、服务端时间。",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      boards: z.number(),
      nodes: z.number(),
      // Whether this connection enforces the FKs from
      // migration 0011 (PRAGMA foreign_keys); CHECKs are
      // always enforced. False is not an error — action code
      // maintains the same invariants explicitly.
      foreignKeys: z.boolean(),
      serverTime: z.string(),
    }),
    async handler(ctx): Promise<{ ok: true; boards: number; nodes: number; foreignKeys: boolean; serverTime: string }> {
      const db = ctx.db<typeof schema>();
      const [boardCount] = await db.select({ n: count() }).from(schema.boards);
      const [nodeCount] = await db.select({ n: count() }).from(schema.nodes);
      let foreignKeys = false;
      try {
        // Review #433: health is read-only. It reports the
        // connection's real FK state without issuing a PRAGMA
        // write on every poll.
        const row: unknown = await db.get(sql`PRAGMA foreign_keys`);
        const value =
          typeof row === "object" && row !== null
            ? Array.isArray(row)
              ? row[0]
              : (row as { foreign_keys?: unknown }).foreign_keys
            : undefined;
        foreignKeys = Number(value) === 1;
      } catch {
        foreignKeys = false;
      }
      if (!foreignKeys) {
        const recent = await db.select({ id: schema.opsLog.id })
          .from(schema.opsLog)
          .where(and(
            eq(schema.opsLog.kind, "error"),
            eq(schema.opsLog.action, "getHealth"),
            gt(schema.opsLog.createdAt, new Date(Date.now() - 3_600_000)),
          ))
          .limit(1);
        if (recent.length === 0) {
          await recordOps(ctx, "error", "", "getHealth", null,
            "foreign_keys 未开启：FK 级联不强制，靠 action 守卫维持不变量");
        }
      }
      return {
        ok: true,
        boards: boardCount?.n ?? 0,
        nodes: nodeCount?.n ?? 0,
        foreignKeys,
        serverTime: new Date().toISOString(),
      };
    },
  }),
};

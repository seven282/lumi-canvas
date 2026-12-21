// Retention pruning (split from board-guard.ts, #546).
import type { Ctx } from "@hatch/space-sdk";
import { asc, count, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";
import { extractBlobKeysTolerant } from "./payload-repair";
import { logActivity } from "./shared-ops";
import { detachedCleanup, maybeSweepOrphanBlobs, reclaimBlobs, templateBlobKeys } from "./board-blob-reclaim";
import type { BatchItem } from "drizzle-orm/batch";

/** Retention caps: trash/generations/templates prune oldest. */
export const RETENTION_CAPS = {
  trashItems: 200,
  generations: 500,
  cardTemplates: 1000,
} as const;

export interface PruneResult { count: number; titles: string[] }

/** Prune oldest beyond the cap and SAY SO (review 139): the
 *  deleted entries are returned and written to the activity log
 *  — retention used to silently eat the oldest trash/history. */

export async function pruneRetention(
  ctx: Ctx,
  table: keyof typeof RETENTION_CAPS,
): Promise<PruneResult> {
  const db = ctx.db<typeof schema>();
  const cap = RETENTION_CAPS[table];
  const target = schema[table];
  // Review17 #567: trash/generations caps are PER BOARD bucket
  // (boardId, else detachedBoardId, else one global bucket), so
  // one project's bulk delete/generate can never permanently
  // evict another project's trash/history. Whole-board trash
  // entries are exempt from auto-prune. Templates stay global
  // (save paths refuse at cap instead of pruning).
  let stale: (typeof target.$inferSelect)[] = [];
  if (table === "cardTemplates") {
    const [row] = await db.select({ n: count() }).from(target);
    const excess = (row?.n ?? 0) - cap;
    if (excess > 0) {
      stale = await db.select().from(target)
        .orderBy(asc(target.createdAt), asc(target.id))
        .limit(excess);
    }
  } else {
    const rows = await db.select().from(target)
      .orderBy(asc(target.createdAt), asc(target.id));
    const buckets = new Map<string, typeof rows>();
    for (const r of rows as { boardId?: number | null; detachedBoardId?: number | null; kind?: string }[]) {
      if (table === "trashItems" && r.kind === "board") continue;
      const key = String(r.boardId ?? r.detachedBoardId ?? "global");
      const list = buckets.get(key) ?? [];
      list.push(r as typeof rows[number]);
      buckets.set(key, list);
    }
    for (const list of buckets.values()) {
      if (list.length > cap) stale.push(...list.slice(0, list.length - cap));
    }
  }
  {
    if (stale.length > 0) {
      const blobKeys: string[] = [];
      const statements: BatchItem<"sqlite">[] = [];
      if (table === "trashItems") {
        for (const item of stale as (typeof schema.trashItems.$inferSelect)[]) {
          blobKeys.push(...extractBlobKeysTolerant(item.payload));
          // Whole-board entry whose board is really gone: its
          // detached snapshots/generations/bookmarks die with it,
          // exactly as in purgeTrashInternal (fix 266).
          if (item.kind === "board" && item.boardId != null) {
            const [board] = await db.select({ id: schema.boards.id })
              .from(schema.boards)
              .where(eq(schema.boards.id, item.boardId)).limit(1);
            if (!board) {
              const detached = await detachedCleanup(ctx, item.boardId);
              statements.push(...detached.statements);
              blobKeys.push(...detached.blobKeys);
            }
          }
        }
      } else if (table === "generations") {
        for (const gen of stale as (typeof schema.generations.$inferSelect)[]) {
          blobKeys.push(gen.imageBlobKey);
          if (gen.thumbBlobKey) blobKeys.push(gen.thumbBlobKey); // #536
        }
      } else {
        for (const tpl of stale as (typeof schema.cardTemplates.$inferSelect)[]) {
          blobKeys.push(...templateBlobKeys(tpl));
        }
      }
      statements.push(
        db.delete(target)
          .where(inArray(target.id, stale.map((r) => r.id)))
          .returning({ id: target.id }) as BatchItem<"sqlite">,
      );
      const [first, ...rest] = statements;
      const results = first ? await db.batch([first, ...rest]) : [];
      const gone = (Array.isArray(results)
        ? results[results.length - 1] : []) as { id: number }[];
      const goneIds = new Set(
        (Array.isArray(gone) ? gone : []).map((r) => r.id));
      const titles = stale.filter((r) => goneIds.has(r.id))
        .map((r) => String(
          (r as { title?: string; name?: string; instruction?: string })
            .title
          ?? (r as { name?: string }).name
          ?? (r as { instruction?: string }).instruction
          ?? "").slice(0, 40)).filter(Boolean);
      if (goneIds.size > 0) {
        await reclaimBlobs(ctx, blobKeys, "pruneRetention");
        const what = table === "trashItems" ? "回收站" : table === "generations" ? "生成历史" : "模板/主体资产包";
        await logActivity(ctx, null, "保留上限清理",
          `${what}单项目超过 ${cap} 条上限，清理了该项目最旧的 ${goneIds.size} 条${titles.length ? `（${titles.slice(0, 3).join("、")}等）` : ""}`);
      }
      await maybeSweepOrphanBlobs(ctx);
      return { count: goneIds.size, titles };
    }
  }
  await maybeSweepOrphanBlobs(ctx);
  return { count: 0, titles: [] };
}


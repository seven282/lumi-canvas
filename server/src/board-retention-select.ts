// Retention stale-row selection (review18 #591): bucket in SQL
// (group count first), then fetch ONLY the excess oldest rows of
// over-cap buckets with narrow columns — trash payload loads
// solely for rows actually being deleted, never the whole table.
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, count, isNull, ne, sql } from "drizzle-orm";
import * as schema from "./schema";

export type StaleRow = Record<string, unknown> & { id: number };

export async function selectStaleRetention(
  ctx: Ctx,
  table: "trashItems" | "generations" | "cardTemplates",
  cap: number,
): Promise<StaleRow[]> {
  const db = ctx.db<typeof schema>();
  if (table === "cardTemplates") {
    const [row] = await db.select({ n: count() }).from(schema.cardTemplates);
    const excess = (row?.n ?? 0) - cap;
    if (excess <= 0) return [];
    return db.select({
      id: schema.cardTemplates.id, name: schema.cardTemplates.name,
      data: schema.cardTemplates.data,
      imageBlobKey: schema.cardTemplates.imageBlobKey,
      thumbBlobKey: schema.cardTemplates.thumbBlobKey,
    }).from(schema.cardTemplates)
      .orderBy(asc(schema.cardTemplates.createdAt), asc(schema.cardTemplates.id))
      .limit(excess);
  }
  const t = table === "trashItems" ? schema.trashItems : schema.generations;
  // Trash rows carry boardId only; generations may be detached.
  const bucketExpr = table === "trashItems"
    ? sql<number | null>`${schema.trashItems.boardId}`
    : sql<number | null>`coalesce(${schema.generations.boardId}, ${schema.generations.detachedBoardId})`;
  const eligible = table === "trashItems"
    ? ne(schema.trashItems.kind, "board") : undefined;
  const groups = await db
    .select({ bucket: bucketExpr, n: count() })
    .from(t)
    .where(eligible)
    .groupBy(bucketExpr);
  const stale: StaleRow[] = [];
  for (const g of groups) {
    const excess = g.n - cap;
    if (excess <= 0) continue;
    const inBucket = g.bucket == null
      ? (table === "trashItems"
        ? isNull(schema.trashItems.boardId)
        : and(isNull(schema.generations.boardId),
          isNull(schema.generations.detachedBoardId)))
      : sql`${bucketExpr} = ${g.bucket}`;
    const where = eligible ? and(eligible, inBucket) : inBucket;
    if (table === "trashItems") {
      stale.push(...await db.select({
        id: schema.trashItems.id, boardId: schema.trashItems.boardId,
        kind: schema.trashItems.kind, title: schema.trashItems.title,
        payload: schema.trashItems.payload,
      }).from(schema.trashItems).where(where)
        .orderBy(asc(schema.trashItems.createdAt), asc(schema.trashItems.id))
        .limit(excess));
    } else {
      stale.push(...await db.select({
        id: schema.generations.id,
        imageBlobKey: schema.generations.imageBlobKey,
        thumbBlobKey: schema.generations.thumbBlobKey,
        instruction: schema.generations.instruction,
      }).from(schema.generations).where(where)
        .orderBy(asc(schema.generations.createdAt), asc(schema.generations.id))
        .limit(excess));
    }
  }
  return stale;
}

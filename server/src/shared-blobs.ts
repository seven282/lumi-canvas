// Blob reference safety + explicit-id reservation (v1.5.3/1.5.5),
// split from shared.ts for the file-size gate.
import type { Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, like, lte, or, sql } from "drizzle-orm";
import * as schema from "./schema";

/** Whole-board payload caps (undo / snapshot / trash / import /
 *  clone). Raised from 500/1000 in v1.5.3: a board that grew past
 *  500 cards could no longer undo, restore a snapshot or leave the
 *  recycle bin  the payload parse failed and read as "". */
export const MAX_BOARD_NODES = 5000;
export const MAX_BOARD_EDGES = 10000;

/**
 * Is this blob still referenced anywhere — a live card, a saved
 * template, a generation, a version snapshot payload or a recycle
 * bin payload? Blob deletion must go through this check (v1.5.3):
 * before, replacing a card image only checked live cards, so it
 * deleted pictures that templates/snapshots/trash still pointed
 * at, and purging the trash deleted snapshot pictures.
 */
export async function isBlobReferenced(
  ctx: Ctx,
  key: string,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [inNodes] = await db
    .select({ id: schema.nodes.id })
    .from(schema.nodes)
    .where(
      or(eq(schema.nodes.imageBlobKey, key), eq(schema.nodes.thumbBlobKey, key)),
    )
    .limit(1);
  if (inNodes) return true;
  const [inTemplates] = await db
    .select({ id: schema.cardTemplates.id })
    .from(schema.cardTemplates)
    .where(
      or(
        eq(schema.cardTemplates.imageBlobKey, key),
        eq(schema.cardTemplates.thumbBlobKey, key),
      ),
    )
    .limit(1);
  if (inTemplates) return true;
  const [inGenerations] = await db
    .select({ id: schema.generations.id })
    .from(schema.generations)
    .where(or(eq(schema.generations.imageBlobKey, key), eq(schema.generations.thumbBlobKey, key)))
    .limit(1);
  if (inGenerations) return true;
  // Payload / data JSON references: snapshot & trash payloads carry
  // blob keys, and subject cards keep aux-image keys inside data.
  // LIKE with the literal key (keys are [a-z0-9/._-]; a stray "_"
  // wildcard can only over-keep a blob, never delete a live one).
  const needle = `%${key}%`;
  const [inSnapshot] = await db
    .select({ id: schema.snapshots.id })
    .from(schema.snapshots)
    .where(like(schema.snapshots.payload, needle))
    .limit(1);
  if (inSnapshot) return true;
  const [inTrash] = await db
    .select({ id: schema.trashItems.id })
    .from(schema.trashItems)
    .where(like(schema.trashItems.payload, needle))
    .limit(1);
  if (inTrash) return true;
  const [inData] = await db
    .select({ id: schema.nodes.id })
    .from(schema.nodes)
    .where(like(schema.nodes.data, needle))
    .limit(1);
  if (inData) return true;
  // Subject asset bundles  keep aux-image blob keys in
  // card_templates.data.auxImages — without this check, replacing
  // the source card's image deleted the bundle's aux pictures
  // (v1.6.3).
  const [inTemplateData] = await db
    .select({ id: schema.cardTemplates.id })
    .from(schema.cardTemplates)
    .where(like(schema.cardTemplates.data, needle))
    .limit(1);
  if (inTemplateData) return true;
  return false;
}

/** Delete a blob only when nothing references it any more. Callers
 *  update/remove their own row first, then call this. */
/** Discard a blob that was just stored but never referenced
 *  (CAS race loser cleanup, item 42): unconditional delete is
 *  safe only because no row ever pointed at this fresh key.
 *  All other deletions go through deleteBlobIfUnreferenced. */
export async function discardBlob(
  ctx: Ctx,
  key: string | null | undefined,
): Promise<void> {
  if (!key) return;
  await ctx.blobs.delete(key).catch(() => undefined);
}

/** Grace before a tombstoned blob is really deleted (#434). */
export const BLOB_TOMBSTONE_GRACE_MS = 24 * 3600_000;

const blobDeleteChains = new Map<string, Promise<void>>();

/** Delete expired tombstones' blobs after a final reference
 *  re-check; a blob referenced again during grace keeps living
 *  and its tombstone is dropped. Bounded per sweep. */
export async function sweepBlobTombstones(
  ctx: Ctx,
  nowMs: number = Date.now(),
  limit = 200,
): Promise<{ checked: number; deleted: number; kept: number }> {
  const db = ctx.db<typeof schema>();
  let rows: { blobKey: string }[] = [];
  try {
    rows = await db.select({ blobKey: schema.blobTombstones.blobKey })
      .from(schema.blobTombstones)
      .where(lte(schema.blobTombstones.deleteAfter, new Date(nowMs)))
      .orderBy(asc(schema.blobTombstones.deleteAfter))
      .limit(limit);
  } catch {
    return { checked: 0, deleted: 0, kept: 0 };
  }
  let deleted = 0;
  let kept = 0;
  for (const row of rows) {
    if (await isBlobReferenced(ctx, row.blobKey)) {
      kept++;
    } else {
      await ctx.blobs.delete(row.blobKey).catch(() => undefined);
      deleted++;
    }
    await db.delete(schema.blobTombstones)
      .where(eq(schema.blobTombstones.blobKey, row.blobKey))
      .catch(() => undefined);
  }
  return { checked: rows.length, deleted, kept };
}

export async function deleteBlobIfUnreferenced(
  ctx: Ctx,
  key: string | null | undefined,
): Promise<void> {
  if (!key) return;
  // Review #434: no platform CAS spans DB references and blob
  // deletion, so serialize same-key work in this isolate,
  // double-check references, then tombstone with a 24h grace
  // and re-check at sweep time. Remaining gap: a reference
  // created after the sweep's final check still races; the
  // 30-day orphan sweep remains the backstop.
  const run = async () => {
    if (await isBlobReferenced(ctx, key)) return;
    if (await isBlobReferenced(ctx, key)) return;
    // Review #434 tombstone+grace: record instead of deleting
    // now; sweepBlobTombstones re-checks after the grace, so a
    // reference landing in/after the check window keeps its
    // blob. Earliest deadline wins (insert-or-ignore). If the
    // tombstone table is unavailable (pre-0020 DB), fall back
    // to the old immediate delete rather than leaking forever.
    try {
      const now = new Date();
      await ctx.db<typeof schema>().insert(schema.blobTombstones)
        .values({
          blobKey: key,
          deleteAfter: new Date(now.getTime() + BLOB_TOMBSTONE_GRACE_MS),
          createdAt: now,
        })
        .onConflictDoNothing();
    } catch {
      await ctx.blobs.delete(key).catch(() => undefined);
    }
  };
  const chained = (blobDeleteChains.get(key) ?? Promise.resolve())
    .then(run, run);
  blobDeleteChains.set(key, chained);
  try {
    await chained;
  } finally {
    if (blobDeleteChains.get(key) === chained) {
      blobDeleteChains.delete(key);
    }
  }
}

/** Next free explicit id for a table, so multi-row writes (import /
 *  clone / trash restore) can pre-assign ids and land as ONE atomic
 *  batch instead of sequential inserts that leave a half-written
 *  board behind on failure (v1.5.5). Single-user app: a concurrent
 *  insert racing the reservation fails the whole batch cleanly. */
// v1.6.11: explicit ids must never reuse a deleted row's id.
// max(id)+1 reused the id of a just-deleted top card, so stale
// references (generation history, snapshot payloads, another
// project's undo stack) silently pointed at the new card.
// AUTOINCREMENT's sqlite_sequence remembers every id ever
// issued, explicit inserts included — reserve past it.
async function nextId(
  ctx: Ctx,
  table: "boards" | "nodes" | "edges" | "generations",
  maxId: number,
): Promise<number> {
  try {
    const row: unknown = await ctx
      .db<typeof schema>()
      .get(sql`SELECT seq FROM sqlite_sequence WHERE name = ${table}`);
    // drizzle bun-sqlite returns values-mode rows ([seq]); the
    // Space runtime may return objects. Accept both shapes.
    const seq =
      typeof row === "object" && row !== null
        ? Array.isArray(row)
          ? Number(row[0])
          : Number((row as { seq?: unknown }).seq)
        : NaN;
    return Math.max(maxId, Number.isFinite(seq) ? seq : 0) + 1;
  } catch {
    return maxId + 1;
  }
}
export async function nextBoardId(ctx: Ctx): Promise<number> {
  const [row] = await ctx
    .db<typeof schema>()
    .select({ id: schema.boards.id })
    .from(schema.boards)
    .orderBy(desc(schema.boards.id))
    .limit(1);
  return nextId(ctx, "boards", row?.id ?? 0);
}
export async function nextNodeId(ctx: Ctx): Promise<number> {
  const [row] = await ctx
    .db<typeof schema>()
    .select({ id: schema.nodes.id })
    .from(schema.nodes)
    .orderBy(desc(schema.nodes.id))
    .limit(1);
  return nextId(ctx, "nodes", row?.id ?? 0);
}
export async function nextGenerationId(ctx: Ctx): Promise<number> {
  const [row] = await ctx.db<typeof schema>()
    .select({ id: schema.generations.id }).from(schema.generations)
    .orderBy(desc(schema.generations.id)).limit(1);
  return nextId(ctx, "generations", row?.id ?? 0);
}
export async function nextEdgeId(ctx: Ctx): Promise<number> {
  const [row] = await ctx
    .db<typeof schema>()
    .select({ id: schema.edges.id })
    .from(schema.edges)
    .orderBy(desc(schema.edges.id))
    .limit(1);
  return nextId(ctx, "edges", row?.id ?? 0);
}


/** Short-TTL signed-URL cache (review 152): whole-board reloads
 *  re-signed every picture URL. 30s is far inside any sane
 *  signed-URL lifetime and keys are unique per upload, so a
 *  replaced picture (new key) never serves a stale URL. */
const urlCache = new Map<string, { url: string; expiresAt: number }>();
const URL_CACHE_TTL_MS = 30_000;
const URL_CACHE_MAX = 4000;

/** Resolve blob keys to URLs: deduped (shared pictures resolve
 *  once) with a concurrency cap, instead of 2 serial getUrl calls
 *  per card fanned out unbounded over a whole board. */
export async function resolveBlobUrls(
  ctx: Ctx,
  keys: Array<string | null | undefined>,
  concurrency = 16,
): Promise<Map<string, string | null>> {
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  const urls = new Map<string, string | null>();
  const now = Date.now();
  const missing: string[] = [];
  for (const key of unique) {
    const hit = urlCache.get(key);
    if (hit && hit.expiresAt > now) urls.set(key, hit.url);
    else missing.push(key);
  }
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const key = missing[next++];
      if (!key) continue;
      const url = await ctx.blobs.getUrl(key).catch(() => null);
      urls.set(key, url);
      if (url) {
        if (urlCache.size >= URL_CACHE_MAX) urlCache.clear();
        urlCache.set(key, { url, expiresAt: Date.now() + URL_CACHE_TTL_MS });
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, missing.length) }, worker),
  );
  return urls;
}

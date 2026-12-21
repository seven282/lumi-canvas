// Blob reclaim (split from board-guard.ts, #546): reference-
// checked cleanup, detached-row collection, orphan sweep.
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { deleteBlobIfUnreferenced, isBlobReferenced, sweepBlobTombstones } from "./shared-blobs";
import { parseData } from "./core";
import { extractBlobKeysTolerant } from "./payload-repair";
import { recordOps } from "./shared-ops";
import type { BatchItem } from "drizzle-orm/batch";

/** Blob keys a template row references (own + auxImages). */
export function templateBlobKeys(row: {
  imageBlobKey: string | null;
  thumbBlobKey: string | null;
  data: string;
}): string[] {
  const keys = [row.imageBlobKey, row.thumbBlobKey].filter(
    (k): k is string => !!k,
  );
  try {
    const aux: unknown = JSON.parse(parseData(row.data).auxImages ?? "[]");
    if (Array.isArray(aux)) {
      for (const a of aux as Record<string, unknown>[]) {
        for (const k of [a?.imageBlobKey, a?.thumbBlobKey]) {
          if (typeof k === "string" && k) keys.push(k);
        }
      }
    }
  } catch { /* auxImages is best-effort JSON */ }
  return keys;
}

/** Reference-checked blob cleanup shared by prune/purge/delete
 *  paths: every key goes through deleteBlobIfUnreferenced AFTER
 *  its row is gone, so a blob still used by a live card,
 *  template, snapshot or trash payload is never deleted. One
 *  failed key must not strand the rest; failures land in ops. */
export async function reclaimBlobs(
  ctx: Ctx,
  keys: Iterable<string | null | undefined>,
  action: string,
): Promise<void> {
  const failed: string[] = [];
  for (const key of new Set([...keys].filter((k): k is string => !!k))) {
    try {
      await deleteBlobIfUnreferenced(ctx, key);
    } catch {
      failed.push(key);
    }
  }
  if (failed.length > 0) {
    await recordOps(ctx, "error", "", action, null,
      `${action} 后 ${failed.length} 个图片待清理：${failed.slice(0, 8).join("、")}`);
  }
}

/** Detached rows of a deleted board + every blob key they and
 *  the trash payload reference, collected BEFORE deletion
 *  (snapshot payloads / generation rows are themselves blob
 *  references, so their keys must be gathered first or they
 *  orphan — purge used to miss exactly those). */
export async function detachedCleanup(
  ctx: Ctx,
  detachedBoardId: number,
): Promise<{ statements: BatchItem<"sqlite">[]; blobKeys: string[] }> {
  const db = ctx.db<typeof schema>();
  const [snaps, gens] = await Promise.all([
    db.select({ payload: schema.snapshots.payload })
      .from(schema.snapshots)
      .where(eq(schema.snapshots.detachedBoardId, detachedBoardId)),
    db.select({ imageBlobKey: schema.generations.imageBlobKey, thumbBlobKey: schema.generations.thumbBlobKey })
      .from(schema.generations)
      .where(eq(schema.generations.detachedBoardId, detachedBoardId)),
  ]);
  const blobKeys = [
    ...snaps.flatMap((s) => extractBlobKeysTolerant(s.payload)),
    ...gens.flatMap((g) => [g.imageBlobKey, g.thumbBlobKey].filter((k): k is string => !!k)), // #536
  ];
  return {
    blobKeys,
    statements: [
      db.delete(schema.snapshots)
        .where(eq(schema.snapshots.detachedBoardId, detachedBoardId)),
      db.delete(schema.generations)
        .where(eq(schema.generations.detachedBoardId, detachedBoardId)),
      db.delete(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.detachedBoardId, detachedBoardId)),
    ] as BatchItem<"sqlite">[],
  };
}


let lastOrphanSweepMs = 0;
export async function sweepOrphanBlobs(
  ctx: Ctx,
  opts: { minAgeMs?: number; maxChecks?: number; maxDeletes?: number } = {},
): Promise<{ checked: number; deleted: number }> {
  const list = (ctx.blobs as { list?: unknown }).list;
  if (typeof list !== "function") return { checked: 0, deleted: 0 };
  const minAgeMs = opts.minAgeMs ?? 30 * 24 * 3600_000;
  const maxChecks = opts.maxChecks ?? 200;
  const maxDeletes = opts.maxDeletes ?? 50;
  const now = Date.now();
  const all: { key: string; createdAtMs?: number }[] =
    await ctx.blobs.list().catch(() => []);
  // Fail-closed (review #384): unknown age is never old age —
  // a missing timestamp must not delete in-flight uploads.
  const candidates = all
    .filter((b) => Number.isFinite(b.createdAtMs) &&
      now - (b.createdAtMs as number) >= minAgeMs)
    .sort((a, b) => (a.createdAtMs as number) - (b.createdAtMs as number));
  let checked = 0;
  let deleted = 0;
  for (const blob of candidates) {
    if (checked >= maxChecks || deleted >= maxDeletes) break;
    checked++;
    if (await isBlobReferenced(ctx, blob.key)) continue;
    await ctx.blobs.delete(blob.key).catch(() => undefined);
    deleted++;
  }
  if (deleted > 0) {
    await recordOps(ctx, "error", "", "orphanBlobSweep", null,
      `孤儿图片清扫：检查 ${checked} 个，回收 ${deleted} 个无引用图片`);
  }
  return { checked, deleted };
}

export async function maybeSweepOrphanBlobs(ctx: Ctx): Promise<void> {
  const now = Date.now();
  if (now - lastOrphanSweepMs < 6 * 3600_000) return;
  lastOrphanSweepMs = now;
  await sweepBlobTombstones(ctx).catch(() => undefined);
  await sweepOrphanBlobs(ctx).catch(() => undefined);
}


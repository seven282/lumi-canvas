// Component engineering round 3 (v0.11.0): shared schemas and
// helpers for the server actions, extracted verbatim from
// actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { z, type Ctx } from "@hatch/space-sdk";
import { and, eq, sql } from "drizzle-orm";
import * as schema from "./schema";
import { nextUpdatedAt, parseData } from "./core";
export { assertBoardExists, parseBoardPayloadTolerant } from "./payload-repair";
export { assertBoardCapacity, boardRevGuardStatement, assertTemplateCapacity, casUpdateNode, pruneRetention, RETENTION_CAPS, touchBoardStatement, touchBoardsStatement, boardCapacityGuardStatement, batchWithBoardCapacity, boardCountGuardStatement, batchWithBoardCountCap, assertBoardCountCapacity, templateCountGuardStatement, batchWithTemplateCap, MAX_BOARDS, MAX_BOOKMARKS_PER_BOARD, templateBlobKeys, reclaimBlobs, detachedCleanup, sweepOrphanBlobs, type PruneResult } from "./board-guard";
export { kindSchema, fullNodeSchema, fullEdgeSchema, captureBoardPayload, captureBoardState, withBoardRevSandwich, replaceBoardStateInternal, rowToFull, boardReferencedBlobKeys, type FullNode, type FullEdge, type BoardPayload } from "./shared-board-state";
import { kindSchema } from "./shared-board-state";
export { NodeNotFoundError, getNodeRow, getNodeRowOrNull, type NodeRow } from "./node-row";
import type { NodeRow } from "./node-row";

import { resolveBlobUrls } from "./shared-blobs";

export {
  composeGeneration, inheritedEdgeInserts,
  referenceDescCache,
  referencePromptSuffix,
} from "./shared-generation";
export { stylePromptSuffix } from "./shared-style";

const dataSchema = z.record(z.string(), z.string().max(120_000));

export const nodeOut = z.object({
  id: z.number(),
  boardId: z.number(),
  kind: kindSchema,
  title: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  z: z.number(),
  color: z.string(),
  data: dataSchema,
  imageUrl: z.string().nullable(),
  thumbUrl: z.string().nullable(),
  /** Generated clip URL (data.genVideoKey) so shot/final cards
   *  play on the card face without a per-card fetch (v1.6.59). */
  genVideoUrl: z.string().nullable(),
  // Returned so the client can restore exact board states (undo /
  // redo) including which stored image each card points at.
  imageBlobKey: z.string().nullable(),
  thumbBlobKey: z.string().nullable(),
  updatedAt: z.string(),
});

export const boardOut = z.object({
  id: z.number(),
  name: z.string(),
  nodeCount: z.number(),
  rev: z.number(),
  updatedAt: z.string(),
});



export async function nodeToOut(
  ctx: Ctx,
  row: NodeRow,
  urls?: Map<string, string | null>,
  preParsed?: Record<string, string>,
): Promise<z.infer<typeof nodeOut>> {
  const data = preParsed ?? parseData(row.data);
  const resolved = urls ?? (await resolveBlobUrls(ctx, [row.imageBlobKey, row.thumbBlobKey, data.genVideoKey]));
  return {
    id: row.id, boardId: row.boardId, kind: row.kind, title: row.title,
    x: row.x, y: row.y, w: row.w, h: row.h, z: row.z, color: row.color,
    data,
    imageUrl: row.imageBlobKey ? (resolved.get(row.imageBlobKey) ?? null) : null,
    thumbUrl: row.thumbBlobKey ? (resolved.get(row.thumbBlobKey) ?? null) : null,
    genVideoUrl: data.genVideoKey ? (resolved.get(data.genVideoKey) ?? null) : null,
    imageBlobKey: row.imageBlobKey, thumbBlobKey: row.thumbBlobKey,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Whole-board variant: one deduped, concurrency-capped blob-URL
 *  resolution for every card instead of 2 serial getUrl per card. */
export async function nodesToOut(ctx: Ctx, rows: NodeRow[]) {
  // Review18 #617: parse each row's data ONCE and hand it to
  // nodeToOut (was twice per row on every board read).
  const parsed = rows.map((r) => parseData(r.data));
  const urls = await resolveBlobUrls(
    ctx, rows.flatMap((r, i) => [r.imageBlobKey, r.thumbBlobKey, parsed[i]?.genVideoKey]),
  );
  return Promise.all(rows.map((r, i) => nodeToOut(ctx, r, urls, parsed[i])));
}

/** CAS node write + board rev bump in ONE batch (fix 267):
 *  casUpdateNode (board-guard) followed by a standalone touch
 *  left a window where the card write had committed but rev had
 *  not moved, so a stale device's undo/restore could still match
 *  its expectedRev and erase the edit. The touch is conditional
 *  on the node carrying the new updatedAt, so a lost CAS race
 *  (zero rows, throws like casUpdateNode) does not bump rev. */
export async function casUpdateNodeAndTouchBoard(
  ctx: Ctx,
  node: { id: number; boardId: number; updatedAt: Date },
  set: Partial<typeof schema.nodes.$inferInsert>,
): Promise<Date> {
  const db = ctx.db<typeof schema>();
  const now = nextUpdatedAt(node.updatedAt);
  const [updated] = await db.batch([
    db.update(schema.nodes)
      .set({ ...set, updatedAt: now })
      .where(and(
        eq(schema.nodes.id, node.id),
        eq(schema.nodes.updatedAt, node.updatedAt),
      ))
      .returning({ id: schema.nodes.id }),
    db.update(schema.boards)
      .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
      .where(and(
        eq(schema.boards.id, node.boardId),
        sql`EXISTS (SELECT 1 FROM nodes WHERE id = ${node.id} AND updated_at = ${now.getTime()})`,
      )),
  ]);
  if (!updated || updated.length === 0) {
    throw new Error(
      "这张卡刚在其他设备修改或已被删除，为避免覆盖已暂停保存。刷新画布看最新版再操作。",
    );
  }
  return now;
}

export const okResponse = z.object({ ok: z.literal(true) });

export { MAX_BOARD_NODES, MAX_BOARD_EDGES, isBlobReferenced, deleteBlobIfUnreferenced, discardBlob, sweepBlobTombstones, BLOB_TOMBSTONE_GRACE_MS, resolveBlobUrls, nextBoardId, nextNodeId, nextEdgeId, nextGenerationId } from "./shared-blobs";

export const edgeOut = z.object({
  id: z.number(),
  fromId: z.number(),
  toId: z.number(),
  label: z.string(),
});

export { snapshotOut, stableDataHash, snapshotMetaCols, snapshotToOut, snapshotPayloadHash, SNAPSHOT_RETENTION, SNAPSHOT_MAX_TOTAL_BYTES, SNAPSHOT_GLOBAL_MAX_BYTES, utf8Bytes, createSnapshotInternal, type SnapshotRow, type SnapshotMeta } from "./shared-snapshot";
export { prepareTrashNodes, trashOut, activityOut, purgeTrashInternal } from "./shared-trash";
export { KIND_LABELS, boardNameOf, logActivity, logActivityStatement, recordOps, recordOpsCapped } from "./shared-ops";
export { enforceRateLimit } from "./shared-rate";

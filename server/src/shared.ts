// Component engineering round 3 (v0.11.0): shared schemas and
// helpers for the server actions, extracted verbatim from
// actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { z, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { blobKeySchema, clampCardH, clampCardW, clampCoord, clampData, clampTitle, clampZOrder, coordSchema, dataInSchema, parseData, zOrderSchema } from "./core";
import { assertBoardExists, extractBlobKeysTolerant } from "./payload-repair";
export { assertBoardExists, parseBoardPayloadTolerant } from "./payload-repair";
import { idSchema, cardWidthSchema, cardHeightSchema, titleSchema } from "./validation";

import { KIND_LABELS, boardNameOf, logActivity } from "./shared-ops";
import { deleteBlobIfUnreferenced, resolveBlobUrls } from "./shared-blobs";

export {
  composeGeneration,
  referenceDescCache,
  referencePromptSuffix,
} from "./shared-generation";
export { stylePromptSuffix } from "./shared-style";

export const kindSchema = z.enum([
  "text",
  "character",
  "image",
  "prompt",
  "shot",
  "note",
  "ipadapter",
  "instantid",
  "frame",
  "comment",
  "shape",
  "audio",
  "subject",
  "ui",
  "lottie",
]);
export const dataSchema = z.record(z.string(), z.string().max(120_000));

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
  updatedAt: z.string(),
});

export type NodeRow = typeof schema.nodes.$inferSelect;


export async function nodeToOut(
  ctx: Ctx,
  row: NodeRow,
  urls?: Map<string, string | null>,
): Promise<z.infer<typeof nodeOut>> {
  const resolved = urls ?? (await resolveBlobUrls(ctx, [row.imageBlobKey, row.thumbBlobKey]));
  return {
    id: row.id, boardId: row.boardId, kind: row.kind, title: row.title,
    x: row.x, y: row.y, w: row.w, h: row.h, z: row.z, color: row.color,
    data: parseData(row.data),
    imageUrl: row.imageBlobKey ? (resolved.get(row.imageBlobKey) ?? null) : null,
    thumbUrl: row.thumbBlobKey ? (resolved.get(row.thumbBlobKey) ?? null) : null,
    imageBlobKey: row.imageBlobKey, thumbBlobKey: row.thumbBlobKey,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Whole-board variant: one deduped, concurrency-capped blob-URL
 *  resolution for every card instead of 2 serial getUrl per card. */
export async function nodesToOut(ctx: Ctx, rows: NodeRow[]) {
  const urls = await resolveBlobUrls(
    ctx, rows.flatMap((r) => [r.imageBlobKey, r.thumbBlobKey]),
  );
  return Promise.all(rows.map((r) => nodeToOut(ctx, r, urls)));
}

export async function touchBoard(ctx: Ctx, boardId: number) {
  await ctx
    .db<typeof schema>()
    .update(schema.boards)
    .set({ updatedAt: new Date() })
    .where(eq(schema.boards.id, boardId));
}

export async function getNodeRow(ctx: Ctx, id: number): Promise<NodeRow> {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.id, id))
    .limit(1);
  if (!row) throw new Error("这张卡片不存在了，可能已被删除。");
  return row;
}

export const okResponse = z.object({ ok: z.literal(true) });

export { MAX_BOARD_NODES, MAX_BOARD_EDGES, isBlobReferenced, deleteBlobIfUnreferenced, resolveBlobUrls, nextBoardId, nextNodeId, nextEdgeId, nextGenerationId } from "./shared-blobs";

export const edgeOut = z.object({
  id: z.number(),
  fromId: z.number(),
  toId: z.number(),
  label: z.string(),
});

export const snapshotOut = z.object({
  id: z.number(),
  boardId: z.number(),
  name: z.string(),
  kind: z.enum(["auto", "manual", "before-restore"]),
  nodeCount: z.number(),
  edgeCount: z.number(),
  createdAt: z.string(),
});

/** A full node as carried by undo/redo, clone and snapshot payloads. */
export const fullNodeSchema = z.object({
  id: idSchema,
  kind: kindSchema,
  title: titleSchema,
  x: coordSchema,
  y: coordSchema,
  w: cardWidthSchema,
  h: cardHeightSchema,
  z: zOrderSchema,
  color: z.string().max(20),
  data: dataInSchema,
  imageBlobKey: blobKeySchema.nullable(),
  thumbBlobKey: blobKeySchema.nullable().optional().default(null),
});
export const fullEdgeSchema = z.object({
  id: idSchema,
  fromId: idSchema,
  toId: idSchema,
  label: z.string().max(60).default(""),
});
export type FullNode = z.infer<typeof fullNodeSchema>;
export type FullEdge = z.infer<typeof fullEdgeSchema>;
export interface BoardPayload {
  nodes: FullNode[];
  edges: FullEdge[];
}



export async function captureBoardPayload(
  ctx: Ctx,
  boardId: number,
): Promise<BoardPayload> {
  const db = ctx.db<typeof schema>();
  const nodeRows = await db
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.boardId, boardId))
    .orderBy(asc(schema.nodes.z), asc(schema.nodes.id));
  const edgeRows = await db
    .select()
    .from(schema.edges)
    .where(eq(schema.edges.boardId, boardId))
    .orderBy(asc(schema.edges.id));
  return {
    nodes: nodeRows.map(rowToFull),
    edges: edgeRows.map((e) => ({
      id: e.id, fromId: e.fromId, toId: e.toId,
      label: (e.label ?? "").slice(0, 60),
    })),
  };
}

/**
 * Replace a board's whole contents with an exact payload (undo/redo,
 * snapshot restore). Node/edge ids and image blob keys are preserved
 * so a deleted card comes back with its picture. Blobs are never
 * deleted here — other cards or snapshots may still reference them.
 */
export async function replaceBoardStateInternal(
  ctx: Ctx,
  boardId: number,
  payload: BoardPayload,
): Promise<void> {
  await assertBoardExists(ctx, boardId);
  const db = ctx.db<typeof schema>();
  const nodeIds = payload.nodes.map((n) => n.id);
  const edgeIds = payload.edges.map((e) => e.id);
  if (new Set(nodeIds).size !== nodeIds.length) {
    throw new Error("恢复数据里有重复的卡片，无法恢复。");
  }
  const nodeIdSet = new Set(nodeIds);
  for (const e of payload.edges) {
    if (!nodeIdSet.has(e.fromId) || !nodeIdSet.has(e.toId)) {
      throw new Error("恢复数据里的连线指向不存在的卡片，无法恢复。");
    }
  }
  if (nodeIds.length > 0) {
    const clash = await db
      .select({ id: schema.nodes.id, boardId: schema.nodes.boardId })
      .from(schema.nodes)
      .where(inArray(schema.nodes.id, nodeIds));
    if (clash.some((r) => r.boardId !== boardId)) {
      throw new Error("恢复数据和别的项目冲突，无法恢复。");
    }
  }
  if (edgeIds.length > 0) {
    const clash = await db
      .select({ id: schema.edges.id, boardId: schema.edges.boardId })
      .from(schema.edges)
      .where(inArray(schema.edges.id, edgeIds));
    if (clash.some((r) => r.boardId !== boardId)) {
      throw new Error("恢复数据和别的项目冲突，无法恢复。");
    }
  }
  const statements: BatchItem<"sqlite">[] = [
    db.delete(schema.edges).where(eq(schema.edges.boardId, boardId)),
    db.delete(schema.nodes).where(eq(schema.nodes.boardId, boardId)),
  ];
  for (const n of payload.nodes) {
    statements.push(
      db.insert(schema.nodes).values({
        id: n.id,
        boardId,
        kind: n.kind,
        title: n.title,
        x: n.x,
        y: n.y,
        w: n.w,
        h: n.h,
        z: n.z,
        color: n.color,
        data: JSON.stringify(n.data),
        imageBlobKey: n.imageBlobKey,
        thumbBlobKey: n.thumbBlobKey ?? null,
        updatedAt: new Date(),
      }),
    );
  }
  for (const e of payload.edges) {
    statements.push(
      db.insert(schema.edges).values({
        id: e.id,
        boardId,
        fromId: e.fromId,
        toId: e.toId,
        label: e.label ?? "",
      }),
    );
  }
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
  await touchBoard(ctx, boardId);
}


/** Same FNV-1a stable hash as client stableDataHash (lib/core.ts), so
 *  snapshot previews diff against the live board by content. */
export function stableDataHash(data: Record<string, string>): string {
  const keys = Object.keys(data).sort();
  let hash = 0x811c9dc5;
  const mix = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const k of keys) { mix(k); mix("\u0000"); mix(data[k] ?? ""); mix("\u0001"); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export type SnapshotRow = typeof schema.snapshots.$inferSelect;

export type SnapshotMeta = Pick<
  SnapshotRow, "id" | "boardId" | "detachedBoardId" | "name" | "kind" | "nodeCount" | "edgeCount" | "createdAt"
>;
export const snapshotMetaCols = {
  id: schema.snapshots.id, boardId: schema.snapshots.boardId,
  detachedBoardId: schema.snapshots.detachedBoardId,
  name: schema.snapshots.name, kind: schema.snapshots.kind,
  nodeCount: schema.snapshots.nodeCount, edgeCount: schema.snapshots.edgeCount,
  createdAt: schema.snapshots.createdAt,
  payloadHash: schema.snapshots.payloadHash, payloadBytes: schema.snapshots.payloadBytes,
};
export function snapshotToOut(row: SnapshotMeta): z.infer<typeof snapshotOut> {
  return {
    id: row.id,
    // Detached rows (board in trash, v1.6.32) still report the
    // board they belong to so the client contract stays numeric.
    boardId: row.boardId ?? row.detachedBoardId ?? 0,
    name: row.name,
    kind: row.kind,
    nodeCount: row.nodeCount,
    edgeCount: row.edgeCount,
    createdAt: row.createdAt.toISOString(),
  };
}

/** FNV-1a over the payload JSON: dedupe key stored in
 *  snapshots.payload_hash so creation never loads old payloads. */
export function snapshotPayloadHash(payloadJson: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payloadJson.length; i++) {
    hash ^= payloadJson.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
/** Per-board snapshot retention: count caps per kind plus a total
 *  payload byte budget. Manual/before-restore used to grow forever. */
export const SNAPSHOT_RETENTION = { auto: 30, manual: 50, "before-restore": 20 } as const;
export const SNAPSHOT_MAX_TOTAL_BYTES = 64 * 1024 * 1024;

export async function createSnapshotInternal(
  ctx: Ctx,
  boardId: number,
  name: string,
  kind: "auto" | "manual" | "before-restore",
  minIntervalMinutes: number,
): Promise<{ snapshot: z.infer<typeof snapshotOut>; created: boolean; pruned: number }> {
  await assertBoardExists(ctx, boardId);
  const db = ctx.db<typeof schema>();
  const payload = await captureBoardPayload(ctx, boardId);
  const payloadJson = JSON.stringify(payload);
  const payloadHash = snapshotPayloadHash(payloadJson);
  const meta = () => db.select(snapshotMetaCols).from(schema.snapshots)
    .where(eq(schema.snapshots.boardId, boardId))
    .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id));
  const [latest] = await meta().limit(1);
  if (latest && kind !== "manual") {
    // Pre-0010 rows have no hash: compare that one payload, backfill.
    let same = latest.payloadHash === payloadHash;
    if (!latest.payloadHash) {
      const [full] = await db.select({ payload: schema.snapshots.payload })
        .from(schema.snapshots).where(eq(schema.snapshots.id, latest.id)).limit(1);
      same = full?.payload === payloadJson;
      if (full) await db.update(schema.snapshots)
        .set({ payloadHash: snapshotPayloadHash(full.payload), payloadBytes: full.payload.length })
        .where(eq(schema.snapshots.id, latest.id));
    }
    if (same) return { snapshot: snapshotToOut(latest), created: false, pruned: 0 };
  }
  if (kind === "auto" && minIntervalMinutes > 0) {
    const [latestAuto] = await db.select(snapshotMetaCols).from(schema.snapshots)
      .where(and(eq(schema.snapshots.boardId, boardId), eq(schema.snapshots.kind, "auto")))
      .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id)).limit(1);
    if (latestAuto && Date.now() - latestAuto.createdAt.getTime() < minIntervalMinutes * 60_000) {
      return { snapshot: snapshotToOut(latestAuto), created: false, pruned: 0 };
    }
  }
  const [row] = await db.insert(schema.snapshots).values({
    boardId, name, kind, payload: payloadJson, payloadHash,
    payloadBytes: payloadJson.length,
    nodeCount: payload.nodes.length, edgeCount: payload.edges.length,
  }).returning(snapshotMetaCols);
  if (!row) throw new Error("保存版本失败，请再试一次。");
  // Retention prune on metadata only: per-kind count caps, then the
  // board byte budget (oldest first; newest of each kind and the
  // just-created row are never pruned).
  const all = await meta();
  const keep = new Set<number>([row.id]);
  const seen = { auto: 0, manual: 0, "before-restore": 0 };
  for (const r of all) if (++seen[r.kind] <= SNAPSHOT_RETENTION[r.kind]) keep.add(r.id);
  let totalBytes = all.filter((r) => keep.has(r.id))
    .reduce((sum, r) => sum + r.payloadBytes, 0);
  const newestOfKind = new Set<number>();
  const kindsSeen = new Set<string>();
  for (const r of all) if (!kindsSeen.has(r.kind)) { kindsSeen.add(r.kind); newestOfKind.add(r.id); }
  for (const r of [...all].reverse()) {
    if (totalBytes <= SNAPSHOT_MAX_TOTAL_BYTES) break;
    if (!keep.has(r.id) || r.id === row.id || newestOfKind.has(r.id)) continue;
    keep.delete(r.id); totalBytes -= r.payloadBytes;
  }
  const stale = all.filter((r) => !keep.has(r.id)).map((r) => r.id);
  if (stale.length > 0) {
    await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, stale));
    await logActivity(ctx, boardId, "清理旧版本",
      `按保留上限（自动 ${SNAPSHOT_RETENTION.auto} / 手动 ${SNAPSHOT_RETENTION.manual} / 恢复前 ${SNAPSHOT_RETENTION["before-restore"]}，总计 ≤64MB）清理了 ${stale.length} 个旧版本快照`);
  }
  return { snapshot: snapshotToOut(row), created: true, pruned: stale.length };
}


export function rowToFull(r: NodeRow): FullNode {
  // Clamped so a stored payload always re-parses (fix 3).
  return {
    id: r.id,
    kind: r.kind,
    title: clampTitle(r.title),
    x: clampCoord(r.x),
    y: clampCoord(r.y),
    w: clampCardW(r.w),
    h: clampCardH(r.h),
    z: clampZOrder(r.z),
    color: (r.color || "orange").slice(0, 20),
    data: clampData(parseData(r.data)),
    imageBlobKey: r.imageBlobKey,
    thumbBlobKey: r.thumbBlobKey,
  };
}

/**
 * Move cards into the recycle bin before they are deleted, with the
 * edges touching them, so a restore brings back pictures and links.
 * Blobs are kept; only a purge deletes unreferenced ones.
 */
export async function prepareTrashNodes(
  ctx: Ctx,
  ids: number[],
  boardIdScope?: number,
): Promise<{
  title: string;
  boardId: number | null;
  statement: BatchItem<"sqlite"> | null;
  count: number;
  ids: number[];
}> {
  const db = ctx.db<typeof schema>();
  const found = await db
    .select()
    .from(schema.nodes)
    .where(inArray(schema.nodes.id, ids));
  // Scoped callers (deleteNodes) trash only their own board's
  // cards; unscoped rows are never swept into another project.
  const rows =
    boardIdScope == null
      ? found
      : found.filter((r) => r.boardId === boardIdScope);
  if (rows.length === 0) {
    return { title: "", boardId: null, statement: null, count: 0, ids: [] };
  }
  const idSet = new Set(rows.map((r) => r.id));
  const boardId = rows[0]?.boardId ?? null;
  const edgeRows =
    boardId == null
      ? []
      : await db
          .select()
          .from(schema.edges)
          .where(eq(schema.edges.boardId, boardId));
  const edges = edgeRows
    .filter((e) => idSet.has(e.fromId) || idSet.has(e.toId))
    .map((e) => ({
      id: e.id,
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ?? "",
    }));
  const first = rows[0];
  const firstTitle = first
    ? first.title || KIND_LABELS[first.kind] || "卡片"
    : "卡片";
  const title =
    rows.length === 1 ? firstTitle : `${rows.length} 张卡片（「${firstTitle}」等）`;
  // v1.6.13: hand the trash insert back as a statement so the
  // caller lands trash + card/edge deletion in ONE batch — a
  // failure between the two used to leave a trash copy of cards
  // that were still on the board (restore then duplicated them).
  const statement = db.insert(schema.trashItems).values({
    boardId,
    boardName: await boardNameOf(ctx, boardId),
    kind: "nodes",
    title,
    payload: JSON.stringify({ nodes: rows.map(rowToFull), edges }),
    nodeCount: rows.length,
  });
  return { title, boardId, statement, count: rows.length, ids: rows.map((r) => r.id) };
}

export const trashOut = z.object({
  id: z.number(),
  kind: z.enum(["nodes", "board"]),
  title: z.string(),
  boardName: z.string(),
  nodeCount: z.number(),
  createdAt: z.string(),
});

export const activityOut = z.object({
  id: z.number(),
  boardId: z.number().nullable(),
  boardName: z.string(),
  action: z.string(),
  detail: z.string(),
  createdAt: z.string(),
});

/** Permanently delete one trash entry and its unreferenced blobs. */
export async function purgeTrashInternal(
  ctx: Ctx,
  trashId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [item] = await db
    .select()
    .from(schema.trashItems)
    .where(eq(schema.trashItems.id, trashId))
    .limit(1);
  if (!item) return false;
  // Loose extraction: a payload strict parsing rejects must
  // still purge its pictures instead of leaking them (fix 3).
  const blobKeys = extractBlobKeysTolerant(item.payload);
  await db.delete(schema.trashItems).where(eq(schema.trashItems.id, trashId));
  if (item.kind === "board" && item.boardId != null) {
    // Snapshots / generations / bookmarks of a deleted board were kept
    // so a restore could reattach them; a purge removes them for good.
    const [board] = await db
      .select({ id: schema.boards.id })
      .from(schema.boards)
      .where(eq(schema.boards.id, item.boardId))
      .limit(1);
    if (!board) {
      // Detached rows (v1.6.32) carry the old board id in
      // detached_board_id with board_id NULL.
      await db.batch([
        db
          .delete(schema.snapshots)
          .where(eq(schema.snapshots.detachedBoardId, item.boardId)),
        db
          .delete(schema.generations)
          .where(eq(schema.generations.detachedBoardId, item.boardId)),
        db
          .delete(schema.viewBookmarks)
          .where(eq(schema.viewBookmarks.detachedBoardId, item.boardId)),
      ]);
    }
  }
  // Snapshot payloads count as references too (v1.5.3): purging the
  // trash used to delete pictures a version snapshot still needed.
  for (const key of new Set(blobKeys)) {
    await deleteBlobIfUnreferenced(ctx, key);
  }
  return true;
}


// v1.3.4 split: activity/ops/rate-limit live in shared-ops.ts.
export { KIND_LABELS, boardNameOf, logActivity, recordOps, enforceRateLimit } from "./shared-ops";

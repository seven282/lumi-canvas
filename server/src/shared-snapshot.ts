// Snapshot domain (split from shared.ts, #546).
import { z, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import * as schema from "./schema";
import { assertBoardExists, extractBlobKeysTolerant } from "./payload-repair";
import { reclaimBlobs } from "./board-blob-reclaim";
import { captureBoardState } from "./shared-board-state";
import { logActivity, recordOps } from "./shared-ops";
export const snapshotOut = z.object({
  id: z.number(),
  boardId: z.number(),
  name: z.string(),
  kind: z.enum(["auto", "manual", "before-restore"]),
  nodeCount: z.number(),
  edgeCount: z.number(),
  createdAt: z.string(),
});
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
/** Dedupe key stored in snapshots.payload_hash (review 141):
 *  two independent FNV-1a lanes (forward + reverse, different
 *  seeds) + length — a single 32-bit hash collision used to
 *  silently skip saving a version. Dedupe ALSO compares
 *  payloadBytes, and pre-0010 rows still compare full payload. */
export function snapshotPayloadHash(payloadJson: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < payloadJson.length; i++) {
    a ^= payloadJson.charCodeAt(i);
    a = Math.imul(a, 0x01000193);
    b ^= payloadJson.charCodeAt(payloadJson.length - 1 - i) + i;
    b = Math.imul(b, 0x85ebca6b);
    b ^= b >>> 13;
  }
  return `${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}-${payloadJson.length}`;
}
/** Per-board snapshot retention: count caps per kind plus a total
 *  payload byte budget. Manual/before-restore used to grow forever. */
export const SNAPSHOT_RETENTION = { auto: 30, manual: 50, "before-restore": 20 } as const;
export const SNAPSHOT_MAX_TOTAL_BYTES = 64 * 1024 * 1024;
/** Whole-database snapshot budget (item 63): per-board caps alone
 *  let many boards each hold 64MB. Oldest auto snapshots across
 *  boards prune first; manual/before-restore are never touched. */
export const SNAPSHOT_GLOBAL_MAX_BYTES = 192 * 1024 * 1024;
const utf8Encoder = new TextEncoder();
export function utf8Bytes(text: string): number {
  return utf8Encoder.encode(text).length;
}
export async function createSnapshotInternal(
  ctx: Ctx,
  boardId: number,
  name: string,
  kind: "auto" | "manual" | "before-restore",
  minIntervalMinutes: number,
): Promise<{ snapshot: z.infer<typeof snapshotOut>; created: boolean; pruned: number }> {
  await assertBoardExists(ctx, boardId);
  const db = ctx.db<typeof schema>();
  const { payload, rev: capturedRev } = await captureBoardState(ctx, boardId);
  const payloadJson = JSON.stringify(payload);
  const payloadHash = snapshotPayloadHash(payloadJson);
  // Real UTF-8 bytes (item 63): payloadJson.length counts UTF-16
  // code units, so Chinese-heavy boards blew the 64MB budget
  // while the meter read far under it.
  const payloadBytes = utf8Bytes(payloadJson);
  // Single-snapshot cap for EVERY kind (review 141): auto and
  // before-restore used to write payloads far past the budget.
  // Review18 #593: manual snapshots never join global pruning,
  // so their combined size gets a global soft cap — refuse a new
  // manual version past it instead of growing without bound.
  // (before-restore is a safety net and stays exempt.)
  if (kind === "manual") {
    const [manualRow] = await db
      .select({ total: sql<number>`coalesce(sum(${schema.snapshots.payloadBytes}), 0)`.as("total") })
      .from(schema.snapshots)
      .where(ne(schema.snapshots.kind, "auto"));
    if ((manualRow?.total ?? 0) + payloadBytes > SNAPSHOT_GLOBAL_MAX_BYTES) {
      throw new Error("手动/恢复前版本总计已达 192MB 上限，先删掉一些旧的手动版本再保存新版本。");
    }
  }
  if (payloadBytes > SNAPSHOT_MAX_TOTAL_BYTES) {
    throw new Error(
      "这个项目的数据太大了，单个版本快照超过 64MB 上限。先拆分项目或删掉一些大字段卡再保存版本。",
    );
  }
  const meta = () => db.select(snapshotMetaCols).from(schema.snapshots)
    .where(eq(schema.snapshots.boardId, boardId))
    .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id));
  const [latest] = await meta().limit(1);
  if (latest) {
    // Pre-0010 rows have no hash: compare that one payload, backfill.
    let same = latest.payloadHash === payloadHash && latest.payloadBytes === payloadBytes;
    if (!latest.payloadHash) {
      const [full] = await db.select({ payload: schema.snapshots.payload })
        .from(schema.snapshots).where(eq(schema.snapshots.id, latest.id)).limit(1);
      same = full?.payload === payloadJson;
      if (full) await db.update(schema.snapshots)
        .set({ payloadHash: snapshotPayloadHash(full.payload), payloadBytes: utf8Bytes(full.payload) })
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
  // #512: insert conditional on the captured rev — an edit that
  // landed after capture must not be labelled with this older
  // payload as if it were current; caller retries on fresh rev.
  const [row] = await db.insert(schema.snapshots).select(
    db.select({
      id: sql<number>`(SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'snapshots'), (SELECT COALESCE(MAX(id), 0) FROM snapshots)) + 1)`.as("id"),
      boardId: sql<number | null>`${boardId}`.as("boardId"),
      detachedBoardId: sql<number | null>`${null}`.as("detachedBoardId"),
      name: sql<string>`${name ?? ""}`.as("name"),
      kind: sql<typeof kind>`${kind ?? "manual"}`.as("kind"),
      payload: sql<string>`${payloadJson}`.as("payload"),
      payloadHash: sql<string>`${payloadHash}`.as("payloadHash"),
      payloadBytes: sql<number>`${payloadBytes}`.as("payloadBytes"),
      nodeCount: sql<number>`${payload.nodes.length}`.as("nodeCount"),
      edgeCount: sql<number>`${payload.edges.length}`.as("edgeCount"),
      createdAt: sql<number>`${Date.now()}`.as("createdAt"),
    }).from(schema.boards)
      .where(and(eq(schema.boards.id, boardId), eq(schema.boards.rev, capturedRev)))
      .limit(1),
  ).returning(snapshotMetaCols);
  if (!row) {
    throw new Error("画布刚被其他设备更新，版本未保存。刷新看最新版再保存。");
  }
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
    // Review #431: collect payload blob keys BEFORE deleting the
    // snapshot rows; reclaim only keys no live row references.
    const stalePayloads = await db
      .select({ payload: schema.snapshots.payload })
      .from(schema.snapshots)
      .where(inArray(schema.snapshots.id, stale));
    await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, stale));
    await reclaimBlobs(
      ctx,
      stalePayloads.flatMap((r) => extractBlobKeysTolerant(r.payload)),
      "createSnapshotInternal",
    );
    await recordOps(ctx, "slow", "snapshot", "snapshot-budget", boardId, `pruned=${stale.length}`);
    await logActivity(ctx, boardId, "清理旧版本", `按保留上限（自动 ${SNAPSHOT_RETENTION.auto} / 手动 ${SNAPSHOT_RETENTION.manual} / 恢复前 ${SNAPSHOT_RETENTION["before-restore"]}，总计 ≤64MB）清理了 ${stale.length} 个旧版本快照`);
  }
  // Global budget: sum payload_bytes across boards (metadata
  // only); prune oldest auto snapshots until under it.
  let prunedTotal = stale.length;
  const [sumRow] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.snapshots.payloadBytes}), 0)`.as("total") })
    .from(schema.snapshots);
  let globalBytes = sumRow?.total ?? 0;
  if (globalBytes > SNAPSHOT_GLOBAL_MAX_BYTES) {
    const autos = await db
      .select({ id: schema.snapshots.id, payloadBytes: schema.snapshots.payloadBytes,
        boardId: schema.snapshots.boardId,
        detachedBoardId: schema.snapshots.detachedBoardId })
      .from(schema.snapshots)
      .where(eq(schema.snapshots.kind, "auto"))
      .orderBy(asc(schema.snapshots.createdAt), asc(schema.snapshots.id));
    const drop: number[] = [];
    const dropByBoard = new Map<number, number>();
    for (const a of autos) {
      if (globalBytes <= SNAPSHOT_GLOBAL_MAX_BYTES) break;
      if (a.id === row.id) continue;
      drop.push(a.id);
      globalBytes -= a.payloadBytes;
      const owner = a.boardId ?? a.detachedBoardId;
      if (owner != null) dropByBoard.set(owner, (dropByBoard.get(owner) ?? 0) + 1);
    }
    if (drop.length > 0) {
      const dropPayloads = await db
        .select({ payload: schema.snapshots.payload })
        .from(schema.snapshots)
        .where(inArray(schema.snapshots.id, drop));
      await db.delete(schema.snapshots).where(inArray(schema.snapshots.id, drop));
      await reclaimBlobs(
        ctx,
        dropPayloads.flatMap((r) => extractBlobKeysTolerant(r.payload)),
        "createSnapshotInternal",
      );
      prunedTotal += drop.length;
      // Review18 #593: every affected project sees WHY its auto
      // versions vanished, in its own activity log.
      for (const [owner, n] of dropByBoard) {
        await logActivity(ctx, owner, "清理旧版本", `全库版本总计超过 192MB 上限，清理了本项目最旧的 ${n} 个自动版本快照（手动版本不受影响）`);
      }
    }
  }
  return { snapshot: snapshotToOut(row), created: true, pruned: prunedTotal };
}
/**
 * Move cards into the recycle bin before they are deleted, with the
 * edges touching them, so a restore brings back pictures and links.
 * Blobs are kept; only a purge deletes unreferenced ones.
 */

// Whole-board state payloads (v1.6.34 split from shared.ts by
// responsibility, review item 76): full node/edge schemas,
// capture + rev-guarded replace, row->payload clamping.
// shared.ts re-exports everything here so callers are unchanged.
import type { Ctx } from "@hatch/space-sdk";
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { clampCardH, clampCardW, clampCoord, clampData, clampTitle, clampZOrder, parseData, SERVER_OWNED_DATA_KEYS, BOARD_GONE_MSG, BOARD_BUSY_MSG } from "./core";
import { assertBoardExists } from "./payload-repair";
import { boardRevGuardStatement } from "./board-guard";
import { MAX_BOARD_EDGES, MAX_BOARD_NODES } from "./shared-blobs";
import { recordOps } from "./shared-ops-record";
import type { FullNode, BoardPayload } from "./payload-schema";
export { fullNodeSchema, fullEdgeSchema, type FullNode, type FullEdge, type BoardPayload } from "./payload-schema";

// searchText is a DB-maintained projection (0017), never
// part of the wire/payload row shape.
export type NodeRow = Omit<typeof schema.nodes.$inferSelect, "searchText">;

export { kindSchema } from "./kind-schema";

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

/** #512/#530 shared rev sandwich: read rev, run `read`, read rev
 *  again; every content write bumps rev, so equal revs prove the
 *  rows belong to that rev. A concurrent edit retries (bounded)
 *  instead of returning a torn cross-version mix. */
export async function withBoardRevSandwich<T>(
  ctx: Ctx,
  boardId: number,
  read: (rev: number) => Promise<T>,
): Promise<{ rev: number; value: T }> {
  const db = ctx.db<typeof schema>();
  for (let attempt = 0; ; attempt++) {
    const [before] = await db.select({ rev: schema.boards.rev })
      .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
    if (!before) throw new Error(BOARD_GONE_MSG);
    const value = await read(before.rev);
    const [after] = await db.select({ rev: schema.boards.rev })
      .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
    if (after && after.rev === before.rev) return { rev: before.rev, value };
    if (attempt >= 2) throw new Error(BOARD_BUSY_MSG);
  }
}

/** Capture a board's full payload: every card plus the
 * edges touching them, so a restore brings back pictures and links. */
export async function captureBoardPayload(
  ctx: Ctx,
  boardId: number,
): Promise<BoardPayload> {
  return (await captureBoardState(ctx, boardId)).payload;
}

/** #512 rev sandwich via withBoardRevSandwich: a concurrent
 * edit in between retries instead of snapshotting/trashing a
 * torn half-old half-new board. Returns the captured rev so
 * callers (deleteBoard, createSnapshotInternal) can guard
 * their write on exactly the version they captured. */
export async function captureBoardState(
  ctx: Ctx,
  boardId: number,
): Promise<{ payload: BoardPayload; rev: number }> {
  const db = ctx.db<typeof schema>();
  const { rev, value: payload } = await withBoardRevSandwich(ctx, boardId, async () => {
    // Bounded capture (review 141): fetch cap+1 and refuse a board
    // past the whole-board limits instead of serialising an
    // unbounded payload into a snapshot/trash row (truncated
    // payloads would silently lose cards on restore).
    const [nodeRows, edgeRows] = await Promise.all([
      db.select().from(schema.nodes)
        .where(eq(schema.nodes.boardId, boardId))
        .orderBy(asc(schema.nodes.z), asc(schema.nodes.id))
        .limit(MAX_BOARD_NODES + 1),
      db.select().from(schema.edges)
        .where(eq(schema.edges.boardId, boardId))
        .orderBy(asc(schema.edges.id))
        .limit(MAX_BOARD_EDGES + 1),
    ]);
    if (nodeRows.length > MAX_BOARD_NODES || edgeRows.length > MAX_BOARD_EDGES) {
      throw new Error(
        `这个项目超过整板上限（${MAX_BOARD_NODES} 张卡 / ${MAX_BOARD_EDGES} 条连线），无法完整保存版本。先拆分项目再操作。`,
      );
    }
    return {
      nodes: nodeRows.map(rowToFull),
      edges: edgeRows.map((e) => ({
        id: e.id, fromId: e.fromId, toId: e.toId,
        label: (e.label ?? "").slice(0, 60),
      })),
    };
  });
  return { payload, rev };
}

/** #526 board-scoped blob authorization for whole-board replace:
 *  a payload key is honoured only when this board already
 *  references it — a live card, a template, a generation of this
 *  board, or this board's snapshot/trash payload (undo of a
 *  deleted card). A key belonging only to another project (or
 *  guessed) is dropped to null and counted, never attached. */
export async function boardReferencedBlobKeys(
  ctx: Ctx,
  boardId: number,
  keys: string[],
): Promise<Set<string>> {
  const db = ctx.db<typeof schema>();
  const allowed = new Set<string>();
  const wanted = [...new Set(keys)];
  // Column references first (indexed), chunked for SQLite vars.
  for (let i = 0; i < wanted.length; i += 400) {
    const chunk = wanted.slice(i, i + 400);
    const [nodeRows, tplRows, genRows] = await Promise.all([
      db.select({ image: schema.nodes.imageBlobKey, thumb: schema.nodes.thumbBlobKey })
        .from(schema.nodes)
        .where(and(eq(schema.nodes.boardId, boardId),
          or(inArray(schema.nodes.imageBlobKey, chunk),
            inArray(schema.nodes.thumbBlobKey, chunk)))),
      db.select({ image: schema.cardTemplates.imageBlobKey, thumb: schema.cardTemplates.thumbBlobKey })
        .from(schema.cardTemplates)
        .where(or(inArray(schema.cardTemplates.imageBlobKey, chunk),
          inArray(schema.cardTemplates.thumbBlobKey, chunk))),
      db.select({ image: schema.generations.imageBlobKey, thumb: schema.generations.thumbBlobKey })
        .from(schema.generations)
        .where(and(
          or(eq(schema.generations.boardId, boardId),
            eq(schema.generations.detachedBoardId, boardId)),
          or(inArray(schema.generations.imageBlobKey, chunk),
            inArray(schema.generations.thumbBlobKey, chunk)))),
    ]);
    for (const r of [...nodeRows, ...tplRows, ...genRows]) {
      if (r.image) allowed.add(r.image);
      if (r.thumb) allowed.add(r.thumb);
    }
  }
  // Payload references only for keys no column vouched for
  // (normally none on undo; a deleted card's picture lives in
  // this board's trash/snapshot payload). LIKE is escaped so
  // "_" in a key cannot widen the match.
  for (const key of wanted) {
    if (allowed.has(key)) continue;
    const needle = `%${key.replace(/[\\%_]/g, "\\$&")}%`;
    // Live card data on this board (genVideoKey/audio keys live
    // in data JSON, not columns) — review17 #568.
    const [live] = await db.select({ id: schema.nodes.id })
      .from(schema.nodes)
      .where(and(eq(schema.nodes.boardId, boardId),
        sql`${schema.nodes.data} LIKE ${needle} ESCAPE '\\'`))
      .limit(1);
    if (live) { allowed.add(key); continue; }
    const [snap] = await db.select({ id: schema.snapshots.id })
      .from(schema.snapshots)
      .where(and(
        or(eq(schema.snapshots.boardId, boardId),
          eq(schema.snapshots.detachedBoardId, boardId)),
        sql`${schema.snapshots.payload} LIKE ${needle} ESCAPE '\\'`,
      )).limit(1);
    if (snap) { allowed.add(key); continue; }
    const [trash] = await db.select({ id: schema.trashItems.id })
      .from(schema.trashItems)
      .where(and(eq(schema.trashItems.boardId, boardId),
        sql`${schema.trashItems.payload} LIKE ${needle} ESCAPE '\\'`))
      .limit(1);
    if (trash) allowed.add(key);
  }
  return allowed;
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
  expectedRev: number,
): Promise<number> {
  await assertBoardExists(ctx, boardId);
  // Whole-board optimistic lock (item 40): a stale device's
  // undo/restore must not silently erase newer edits. Pre-check
  // for a readable error; the batch guard statement re-checks
  // atomically at write time.
  {
    const [board] = await ctx.db<typeof schema>()
      .select({ rev: schema.boards.rev }).from(schema.boards)
      .where(eq(schema.boards.id, boardId)).limit(1);
    if (!board || board.rev !== expectedRev) {
      throw new Error(
        "画布已在其他设备更新，为避免覆盖新编辑已暂停恢复。刷新画布看最新版再操作。",
      );
    }
  }
  const db = ctx.db<typeof schema>();
  const nodeIds = payload.nodes.map((n) => n.id);
  const edgeIds = payload.edges.map((e) => e.id);
  if (new Set(nodeIds).size !== nodeIds.length) {
    throw new Error("恢复数据里有重复的卡片，无法恢复。");
  }
  const nodeIdSet = new Set(nodeIds);
  // Review11: pre-validate edge shape with actionable errors
  // instead of letting DB constraints surface raw.
  if (new Set(edgeIds).size !== edgeIds.length) {
    throw new Error("恢复数据里有重复的连线，无法恢复。");
  }
  const edgePairs = new Set<string>();
  for (const e of payload.edges) {
    if (e.fromId === e.toId) {
      throw new Error("恢复数据里有连线连接卡片自己，无法恢复。");
    }
    const pair = e.fromId < e.toId ? `${e.fromId}:${e.toId}` : `${e.toId}:${e.fromId}`;
    if (edgePairs.has(pair)) {
      throw new Error("恢复数据里有重复的连线，无法恢复。");
    }
    edgePairs.add(pair);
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
  // #526: honour only blob keys this board already references;
  // foreign/guessed keys become null and are counted in ops.
  // Review17 #568: genVideoKey gets the same board-reference
  // authorization as image keys, not just a shape check.
  const payloadKeys = payload.nodes.flatMap((n) =>
    [n.imageBlobKey, n.thumbBlobKey, n.data?.genVideoKey]
      .filter((k): k is string => !!k));
  const allowedKeys = payloadKeys.length === 0
    ? new Set<string>()
    : await boardReferencedBlobKeys(ctx, boardId, payloadKeys);
  let droppedBlobKeys = 0;
  const keepKey = (k: string | null | undefined): string | null => {
    if (!k) return null;
    if (allowedKeys.has(k)) return k;
    droppedBlobKeys += 1;
    return null;
  };
  const statements: BatchItem<"sqlite">[] = [
    boardRevGuardStatement(ctx, boardId, expectedRev) as BatchItem<"sqlite">,
    db.update(schema.boards)
      .set({ rev: sql`${schema.boards.rev} + 1`, updatedAt: new Date() })
      .where(eq(schema.boards.id, boardId)),
    db.delete(schema.edges).where(eq(schema.edges.boardId, boardId)),
    db.delete(schema.nodes).where(eq(schema.nodes.boardId, boardId)),
  ];
  for (const n of payload.nodes) {
    // #502 server-owned fields in a client payload must look like
    // server stamps (blob-key shaped / known status), else strip:
    // undo of a real state passes, forged pointers do not.
    const data = { ...n.data };
    for (const k of SERVER_OWNED_DATA_KEYS) {
      const v = data[k];
      if (v == null || v === "") continue;
      const ok = k === "genStatus"
        ? ["queued", "running", "succeeded", "failed", "ready", "已生成"].includes(v)
        : /^[A-Za-z0-9][A-Za-z0-9._/-]{0,200}$/.test(v) && !v.includes("..");
      if (!ok) delete data[k];
      else if (k === "genVideoKey" && !allowedKeys.has(v)) {
        delete data[k];
        droppedBlobKeys += 1;
      }
    }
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
        data: JSON.stringify(data),
        imageBlobKey: keepKey(n.imageBlobKey),
        thumbBlobKey: keepKey(n.thumbBlobKey),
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
  try {
    if (first) await db.batch([first, ...rest]);
  } catch (err) {
    // The rev guard aborting the batch surfaces as a PK conflict;
    // translate it into the conflict the user can act on.
    {
      const [board] = await db.select({ rev: schema.boards.rev })
        .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
      if (board && board.rev !== expectedRev) {
        throw new Error(
          "画布已在其他设备更新，为避免覆盖新编辑已暂停恢复。刷新画布看最新版再操作。",
        );
      }
    }
    throw err;
  }
  if (droppedBlobKeys > 0) {
    await recordOps(ctx, "conflict", "blob", "replaceBoardState", boardId,
      `整板恢复丢弃 ${droppedBlobKeys} 个非本项目引用的图片 key（已置空）`);
  }
  const [after] = await db.select({ rev: schema.boards.rev })
    .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
  return after?.rev ?? expectedRev + 1;
}



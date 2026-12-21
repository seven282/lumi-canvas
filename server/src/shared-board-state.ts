// Whole-board state payloads (v1.6.34 split from shared.ts by
// responsibility, review item 76): full node/edge schemas,
// capture + rev-guarded replace, row->payload clamping.
// shared.ts re-exports everything here so callers are unchanged.
import type { Ctx } from "@hatch/space-sdk";
import { asc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { clampCardH, clampCardW, clampCoord, clampData, clampTitle, clampZOrder, parseData, SERVER_OWNED_DATA_KEYS, BOARD_GONE_MSG, BOARD_BUSY_MSG } from "./core";
import { assertBoardExists } from "./payload-repair";
import { boardRevGuardStatement } from "./board-guard";
import { MAX_BOARD_EDGES, MAX_BOARD_NODES } from "./shared-blobs";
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

/** Capture a board's full payload: every card plus the
 * edges touching them, so a restore brings back pictures and links. */
export async function captureBoardPayload(
  ctx: Ctx,
  boardId: number,
): Promise<BoardPayload> {
  return (await captureBoardState(ctx, boardId)).payload;
}

/** #512 rev sandwich: rev read before AND after the node/edge
 * reads; a concurrent edit in between retries (bounded) instead
 * of snapshotting/trashing a torn half-old half-new board. */
export async function captureBoardState(
  ctx: Ctx,
  boardId: number,
): Promise<{ payload: BoardPayload; rev: number }> {
  const db = ctx.db<typeof schema>();
  for (let attempt = 0; ; attempt++) {
  const [before] = await db.select({ rev: schema.boards.rev })
    .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
  if (!before) throw new Error(BOARD_GONE_MSG);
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
  const [after] = await db.select({ rev: schema.boards.rev })
    .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
  if (!after || after.rev !== before.rev) {
    if (attempt >= 2) {
      throw new Error(BOARD_BUSY_MSG);
    }
    continue;
  }
  return {
    rev: before.rev,
    payload: {
      nodes: nodeRows.map(rowToFull),
      edges: edgeRows.map((e) => ({
        id: e.id, fromId: e.fromId, toId: e.toId,
        label: (e.label ?? "").slice(0, 60),
      })),
    },
  };
  }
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
  const [after] = await db.select({ rev: schema.boards.rev })
    .from(schema.boards).where(eq(schema.boards.id, boardId)).limit(1);
  return after?.rev ?? expectedRev + 1;
}



// Subject aux-card placement (v1.6.34 split from
// subject-assets.ts for the file-size gate): parse helpers +
// atomic aux landing shared by bundle apply and library insert.
import type { Ctx } from "@hatch/space-sdk";
import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { blobKeySchema, clampCoord, clampData, clampTitle, parseData } from "../core";
import { assertBoardCapacity, batchWithBoardCapacity, getNodeRow, nextEdgeId, nextNodeId, nodesToOut, touchBoardStatement, type NodeRow } from "../shared";

/**  (v1.4.4): aux blob keys JSON in data.auxImages. */
export const SUBJECT_AUX_MAX = 3;
export type AuxImage = { title: string; imageBlobKey: string; thumbBlobKey: string | null };
export function parseAuxImages(raw: string | undefined): AuxImage[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    return v
      // Review18 #594: aux keys pass the same blobKeySchema shape
      // gate as every other blob reference; forged/oversized keys
      // are dropped, never landed as image cards.
      .filter((a): a is AuxImage =>
        typeof a === "object" && a != null &&
        blobKeySchema.safeParse((a as AuxImage).imageBlobKey).success)
      .slice(0, SUBJECT_AUX_MAX)
      .map((a) => ({
        title: String(a.title ?? "").slice(0, 80),
        imageBlobKey: a.imageBlobKey,
        thumbBlobKey: blobKeySchema.safeParse(a.thumbBlobKey).success
          ? a.thumbBlobKey : null,
      }));
  } catch { return []; }
}
export function parseRefIdList(raw: string | undefined): number[] {
  const ids = (raw ?? "").split(",").map(Number).filter((v) => Number.isFinite(v) && v > 0);
  return [...new Set(ids)].slice(0, SUBJECT_AUX_MAX);
}

/** Land a subject's auxiliary pictures beside it, wired + refIds
 *  hung back on the subject card. Shared by bundle apply and
 *  cross-project library insert. Returns the landed aux cards +
 *  edges so callers can hand them to the client's local cache
 *  patch instead of forcing a whole-board refetch (151). */
export async function placeAuxCards(
  ctx: Ctx,
  input: {
    boardId: number; subjectId: number; subjectTitle: string;
    subjectData: Record<string, string>;
    x: number; y: number; subjectW: number; zBase: number;
    auxImages: AuxImage[];
    /** Subject-card insert to land in the same batch (review
     *  140, bundle apply); refIds are precomputed into it via
     *  the update below only when the subject already exists. */
    subjectInsert?: BatchItem<"sqlite">;
    /** Board whose rev bumps in the SAME batch as the aux
     *  landing (fix 267); conditional on the refIds CAS landing
     *  when the subject already exists. */
    touchBoardId?: number;
  },
): Promise<{
  count: number;
  auxNodes: Awaited<ReturnType<typeof nodesToOut>>;
  edges: { id: number; fromId: number; toId: number; label: string }[];
}> {
  const db = ctx.db<typeof schema>();
  if (input.auxImages.length === 0) {
    const only: BatchItem<"sqlite">[] = [
      ...(input.subjectInsert ? [input.subjectInsert] : []),
      ...(input.touchBoardId != null
        ? [touchBoardStatement(ctx, input.touchBoardId)] : []),
    ];
    if (only.length > 0) {
      await batchWithBoardCapacity(
        ctx, input.boardId, input.subjectInsert ? 1 : 0, 0, only);
    }
    return { count: 0, auxNodes: [], edges: [] };
  }
  if (!input.subjectInsert) {
    await assertBoardCapacity(ctx, input.boardId, input.auxImages.length, input.auxImages.length);
  }
  // Atomic (item 60): pre-assign ids and land aux cards + edges
  // + refIds in ONE batch — sequential inserts left orphan aux
  // cards when a later step failed, and the refIds write neither
  // bumped updatedAt nor merged against the live row.
  const subject = input.subjectInsert
    ? null
    : await getNodeRow(ctx, input.subjectId);
  // Same-batch subject insert is not in the table yet, so
  // nextNodeId would hand its id to the first aux card.
  let nodeId = Math.max(await nextNodeId(ctx),
    input.subjectInsert ? input.subjectId + 1 : 0);
  let edgeId = await nextEdgeId(ctx);
  const placed: number[] = [];
  const placedRows: NodeRow[] = [];
  const placedEdges: { id: number; fromId: number; toId: number; label: string }[] = [];
  const now = new Date();
  const statements: BatchItem<"sqlite">[] = [
    ...(input.subjectInsert ? [input.subjectInsert] : []),
  ];
  for (const [i, aux] of input.auxImages.entries()) {
    const auxId = nodeId++;
    placed.push(auxId);
    const row: NodeRow = {
      id: auxId,
      boardId: input.boardId, kind: "image",
      title: clampTitle(aux.title || `${input.subjectTitle || "主体"} · 辅助参考`),
      x: clampCoord(Math.round(input.x + input.subjectW + 48)), y: clampCoord(Math.round(input.y + i * 348)),
      w: 264, h: 330, z: input.zBase + i, color: "violet",
      data: JSON.stringify(clampData({ caption: `「${input.subjectTitle || "主体"}」辅助参考图` })),
      imageBlobKey: aux.imageBlobKey, thumbBlobKey: aux.thumbBlobKey,
      createdAt: now, updatedAt: now,
    };
    placedRows.push(row);
    const edge = { id: edgeId++, fromId: input.subjectId, toId: auxId, label: "辅助参考" };
    placedEdges.push(edge);
    if (subject) {
      // Fix 269: aux card + edge inserts are conditional on the
      // subject still carrying the updatedAt we read
      // (INSERT..SELECT from the subject row). If it was edited
      // or deleted concurrently, these insert nothing and the
      // refIds CAS below hits zero rows and throws — no orphan
      // aux cards committed before the failure is noticed, and
      // a retry cannot duplicate them.
      const subjectStill = and(
        eq(schema.nodes.id, input.subjectId),
        eq(schema.nodes.updatedAt, subject.updatedAt),
      );
      statements.push(
        db.insert(schema.nodes).select(
          db.select({
            id: sql<number>`${row.id}`.as("id"),
            boardId: sql<number>`${row.boardId}`.as("boardId"),
            kind: sql<typeof row.kind>`${row.kind}`.as("kind"),
            title: sql<string>`${row.title}`.as("title"),
            x: sql<number>`${row.x}`.as("x"), y: sql<number>`${row.y}`.as("y"),
            w: sql<number>`${row.w}`.as("w"), h: sql<number>`${row.h}`.as("h"),
            z: sql<number>`${row.z}`.as("z"), color: sql<string>`${row.color}`.as("color"),
            data: sql<string>`${row.data}`.as("data"),
            imageBlobKey: sql<string | null>`${row.imageBlobKey}`.as("imageBlobKey"),
            thumbBlobKey: sql<string | null>`${row.thumbBlobKey}`.as("thumbBlobKey"),
            createdAt: sql<number>`${now.getTime()}`.as("createdAt"),
            updatedAt: sql<number>`${now.getTime()}`.as("updatedAt"),
            searchText: sql<string>`''`.as("searchText"), // trigger fills (0017)
          }).from(schema.nodes).where(subjectStill).limit(1),
        ),
        db.insert(schema.edges).select(
          db.select({
            id: sql<number>`${edge.id}`.as("id"),
            boardId: sql<number>`${input.boardId}`.as("boardId"),
            fromId: sql<number>`${edge.fromId}`.as("fromId"),
            toId: sql<number>`${edge.toId}`.as("toId"),
            label: sql<string>`${edge.label}`.as("label"),
            createdAt: sql<number>`${now.getTime()}`.as("createdAt"),
          }).from(schema.nodes).where(subjectStill).limit(1),
        ),
      );
    } else {
      statements.push(
        db.insert(schema.nodes).values(row),
        db.insert(schema.edges).values({ ...edge, boardId: input.boardId }),
      );
    }
  }
  // Merge only refIds into the live data with a REAL CAS
  // (review 140): WHERE carries the updatedAt we read, and the
  // returning row count is verified — the old WHERE-id-only
  // update overwrote concurrent field edits with stale data.
  // For a same-batch subject insert, subjectData is the live
  // data and the row was just created by us.
  const liveData = subject ? parseData(subject.data) : input.subjectData;
  const refUpdatedAt = new Date(
    Math.max(Date.now(), (subject?.updatedAt.getTime() ?? 0) + 1));
  const refUpdate = db.update(schema.nodes)
    .set({
      data: JSON.stringify(clampData({ ...liveData, refIds: placed.join(",") })),
      updatedAt: refUpdatedAt,
    })
    .where(subject
      ? and(eq(schema.nodes.id, input.subjectId),
          eq(schema.nodes.updatedAt, subject.updatedAt))
      : eq(schema.nodes.id, input.subjectId))
    .returning({ id: schema.nodes.id });
  statements.push(refUpdate);
  if (input.touchBoardId != null) {
    // Rev bump in the same batch (fix 267), conditional on the
    // refIds CAS having landed for an existing subject.
    statements.push(subject
      ? db.update(schema.boards)
          .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
          .where(and(
            eq(schema.boards.id, input.touchBoardId),
            sql`EXISTS (SELECT 1 FROM nodes WHERE id = ${input.subjectId} AND updated_at = ${refUpdatedAt.getTime()})`,
          ))
      : touchBoardStatement(ctx, input.touchBoardId));
  }
  // Atomic capacity guard (fix 275) ahead of the whole batch;
  // wrapper strips the guard result so indexing below holds.
  const results = await batchWithBoardCapacity(
    ctx, input.boardId,
    input.auxImages.length + (input.subjectInsert ? 1 : 0),
    input.auxImages.length, statements);
  // refUpdate sits before the optional touch statement.
  const hit = Array.isArray(results)
    ? results[results.length - (input.touchBoardId != null ? 2 : 1)]
    : null;
  if (Array.isArray(hit) && hit.length === 0) {
    throw new Error("主体卡刚在其他设备修改，辅助图未挂上。刷新画布看最新版再操作。");
  }
  return {
    count: placed.length,
    auxNodes: await nodesToOut(ctx, placedRows),
    edges: placedEdges,
  };
}

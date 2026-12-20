// Subject aux-card placement (v1.6.34 split from
// subject-assets.ts for the file-size gate): parse helpers +
// atomic aux landing shared by bundle apply and library insert.
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampCoord, clampData, clampTitle, parseData } from "../core";
import { assertBoardCapacity, getNodeRow, nextEdgeId, nextNodeId } from "../shared";

/** 主体资产包 (v1.4.4): aux blob keys JSON in data.auxImages. */
export const SUBJECT_AUX_MAX = 3;
export type AuxImage = { title: string; imageBlobKey: string; thumbBlobKey: string | null };
export function parseAuxImages(raw: string | undefined): AuxImage[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    return v
      .filter((a): a is AuxImage =>
        typeof a === "object" && a != null &&
        typeof (a as AuxImage).imageBlobKey === "string" && !!(a as AuxImage).imageBlobKey)
      .slice(0, SUBJECT_AUX_MAX)
      .map((a) => ({
        title: String(a.title ?? "").slice(0, 80),
        imageBlobKey: a.imageBlobKey,
        thumbBlobKey: typeof a.thumbBlobKey === "string" ? a.thumbBlobKey : null,
      }));
  } catch { return []; }
}
export function parseRefIdList(raw: string | undefined): number[] {
  const ids = (raw ?? "").split(",").map(Number).filter((v) => Number.isFinite(v) && v > 0);
  return [...new Set(ids)].slice(0, SUBJECT_AUX_MAX);
}

/** Land a subject's auxiliary pictures beside it, wired + refIds
 *  hung back on the subject card. Shared by bundle apply and
 *  cross-project library insert. Returns how many landed. */
export async function placeAuxCards(
  ctx: Ctx,
  input: {
    boardId: number; subjectId: number; subjectTitle: string;
    subjectData: Record<string, string>;
    x: number; y: number; subjectW: number; zBase: number;
    auxImages: AuxImage[];
  },
): Promise<number> {
  const db = ctx.db<typeof schema>();
  if (input.auxImages.length === 0) return 0;
  await assertBoardCapacity(ctx, input.boardId, input.auxImages.length, input.auxImages.length);
  // Atomic (item 60): pre-assign ids and land aux cards + edges
  // + refIds in ONE batch — sequential inserts left orphan aux
  // cards when a later step failed, and the refIds write neither
  // bumped updatedAt nor merged against the live row.
  const subject = await getNodeRow(ctx, input.subjectId);
  let nodeId = await nextNodeId(ctx);
  let edgeId = await nextEdgeId(ctx);
  const placed: number[] = [];
  const statements: BatchItem<"sqlite">[] = [];
  for (const [i, aux] of input.auxImages.entries()) {
    const auxId = nodeId++;
    placed.push(auxId);
    statements.push(
      db.insert(schema.nodes).values({
        id: auxId,
        boardId: input.boardId, kind: "image",
        title: clampTitle(aux.title || `${input.subjectTitle || "主体"} · 辅助参考`),
        x: clampCoord(Math.round(input.x + input.subjectW + 48)), y: clampCoord(Math.round(input.y + i * 348)),
        w: 264, h: 330, z: input.zBase + i, color: "violet",
        data: JSON.stringify(clampData({ caption: `「${input.subjectTitle || "主体"}」辅助参考图` })),
        imageBlobKey: aux.imageBlobKey, thumbBlobKey: aux.thumbBlobKey,
      }),
      db.insert(schema.edges).values({
        id: edgeId++,
        boardId: input.boardId, fromId: input.subjectId, toId: auxId, label: "辅助参考",
      }),
    );
  }
  // Merge only refIds into the live data, strictly-increasing
  // updatedAt, CAS on the version we read.
  const liveData = parseData(subject.data);
  statements.push(
    db.update(schema.nodes)
      .set({
        data: JSON.stringify(clampData({ ...liveData, refIds: placed.join(",") })),
        updatedAt: new Date(Math.max(Date.now(), subject.updatedAt.getTime() + 1)),
      })
      .where(eq(schema.nodes.id, input.subjectId)),
  );
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
  return placed.length;
}

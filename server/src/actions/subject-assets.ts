// Subject asset bundles （主体资产包， v1.4.4 split from library.ts):
// 主图 + up to 3 辅助图 + 音色/@名 stored as one bundle in
// card_templates, applied back as subject + aux cards together.
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { count, desc, eq, inArray, sql } from "drizzle-orm";
import * as schema from "../schema";
import { clampCardH, clampCardW, clampCoord, clampData, clampTitle, coordSchema, parseData, stripCardLockJson } from "../core";
import { assertBoardExists, nodeOut, nodeToOut, touchBoard, getNodeRow, logActivity, resolveBlobUrls } from "../shared";
import { idSchema } from "../validation";

/** 主体资产包 (v1.4.4): 主图 + up to 3 辅助图 + 音色/@名 travel as
 *  one bundle in card_templates (marker data.subjectAsset="1", aux
 *  blob keys JSON in data.auxImages). One entry: 主体库页签. */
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
  const placed: number[] = [];
  for (const [i, aux] of input.auxImages.entries()) {
    const [auxRow] = await db.insert(schema.nodes).values({
      boardId: input.boardId, kind: "image",
      title: clampTitle(aux.title || `${input.subjectTitle || "主体"} · 辅助参考`),
      x: clampCoord(Math.round(input.x + input.subjectW + 48)), y: clampCoord(Math.round(input.y + i * 348)),
      w: 264, h: 330, z: input.zBase + i, color: "violet",
      data: JSON.stringify(clampData({ caption: `「${input.subjectTitle || "主体"}」辅助参考图` })),
      imageBlobKey: aux.imageBlobKey, thumbBlobKey: aux.thumbBlobKey,
    }).returning();
    if (auxRow) {
      placed.push(auxRow.id);
      await db.insert(schema.edges).values({
        boardId: input.boardId, fromId: input.subjectId, toId: auxRow.id, label: "辅助参考",
      });
    }
  }
  if (placed.length > 0) {
    await db.update(schema.nodes)
      .set({ data: JSON.stringify(clampData({ ...input.subjectData, refIds: placed.join(",") })) })
      .where(eq(schema.nodes.id, input.subjectId));
  }
  return placed.length;
}

export const subjectAssetActions = {
  saveSubjectAsset: defineAction({
    description: "把主体卡整包存入主体资产库：主图 + 最多 3 张辅助参考图 + 音色 + @名，跨项目一键放入。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ id: z.number(), auxCount: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "subject") throw new Error("只有主体卡能存为主体资产包。");
      const db = ctx.db<typeof schema>();
      const data = parseData(node.data);
      const auxIds = parseRefIdList(data.refIds);
      const auxRows = auxIds.length
        ? await db.select().from(schema.nodes).where(inArray(schema.nodes.id, auxIds))
        : [];
      const byId = new Map(auxRows.map((r) => [r.id, r]));
      const auxImages: AuxImage[] = auxIds.flatMap((id) => {
        const aux = byId.get(id);
        return aux && aux.boardId === node.boardId && aux.imageBlobKey && aux.kind !== "audio"
          ? [{ title: aux.title, imageBlobKey: aux.imageBlobKey, thumbBlobKey: aux.thumbBlobKey }]
          : [];
      });
      const rest = { ...data }; delete rest.refIds;
      const [row] = await db.insert(schema.cardTemplates).values({
        name: (node.title || "未命名主体").slice(0, 60), kind: "subject",
        title: clampTitle(node.title), w: clampCardW(node.w), h: clampCardH(node.h),
        color: node.color.slice(0, 20),
        data: JSON.stringify(clampData({ ...rest, subjectAsset: "1", auxImages: JSON.stringify(auxImages) })),
        imageBlobKey: node.imageBlobKey, thumbBlobKey: node.thumbBlobKey,
      }).returning();
      if (!row) throw new Error("存为主体资产包失败，请再试一次。");
      await logActivity(ctx, node.boardId, "存主体资产包", `「${row.name}」辅助图 ${auxImages.length} 张`);
      ctx.invalidateQueries();
      return { id: row.id, auxCount: auxImages.length };
    },
  }),
  listSubjectAssets: defineAction({
    description: "列出主体资产库里的整包主体（主图 + 辅助图数 + 音色 + @名），可跨项目放入画布（分页，含总数）。",
    request: z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      assets: z.array(z.object({
        id: z.number(), name: z.string(), imageUrl: z.string().nullable(),
        auxCount: z.number(), alias: z.string(), voice: z.string(),
        updatedAt: z.string(),
      })),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Bundle filter in SQL before LIMIT (templates share the
      // table and used to crowd bundles out of the newest 100).
      const isBundle = sql`json_extract(${schema.cardTemplates.data}, '$.subjectAsset') = '1'`;
      const rows = await db.select().from(schema.cardTemplates).where(isBundle)
        .orderBy(desc(schema.cardTemplates.updatedAt), desc(schema.cardTemplates.id))
        .limit(args.limit ?? 100).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() })
        .from(schema.cardTemplates).where(isBundle);
      const urls = await resolveBlobUrls(ctx,
        rows.map((r) => r.thumbBlobKey ?? r.imageBlobKey));
      return {
        total: totalRow?.n ?? rows.length,
        assets: rows.map((r) => {
          const d = parseData(r.data);
          const key = r.thumbBlobKey ?? r.imageBlobKey;
          return {
            id: r.id, name: r.name,
            imageUrl: key ? (urls.get(key) ?? null) : null,
            auxCount: parseAuxImages(d.auxImages).length,
            alias: (d.alias ?? "").trim(), voice: (d.voice ?? "").trim(),
            updatedAt: r.updatedAt.toISOString(),
          };
        }),
      };
    },
  }),
  applySubjectAsset: defineAction({
    description: "把主体资产包放入当前画布：主体卡 + 辅助参考图卡一起落位并连线挂好。",
    request: z.object({ assetId: idSchema, boardId: idSchema, x: coordSchema, y: coordSchema }),
    response: z.object({ node: nodeOut, auxCount: z.number() }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const [tpl] = await db.select().from(schema.cardTemplates)
        .where(eq(schema.cardTemplates.id, args.assetId)).limit(1);
      if (!tpl || parseData(tpl.data).subjectAsset !== "1") {
        throw new Error("这个主体资产包不存在了，可能已被删除。");
      }
      const data = parseData(stripCardLockJson(tpl.data));
      const auxImages = parseAuxImages(data.auxImages);
      delete data.subjectAsset; delete data.auxImages; delete data.refIds;
      const siblings = await db.select({ z: schema.nodes.z }).from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop = siblings.reduce((m, s2) => Math.max(m, s2.z), 0);
      const [row] = await db.insert(schema.nodes).values({
        boardId: args.boardId, kind: "subject", title: clampTitle(tpl.title),
        x: Math.round(args.x), y: Math.round(args.y), w: clampCardW(tpl.w), h: clampCardH(tpl.h),
        z: zTop + 1, color: tpl.color.slice(0, 20), data: JSON.stringify(clampData(data)),
        imageBlobKey: tpl.imageBlobKey, thumbBlobKey: tpl.thumbBlobKey,
      }).returning();
      if (!row) throw new Error("放入主体资产包失败，请再试一次。");
      const auxCount = await placeAuxCards(ctx, {
        boardId: args.boardId, subjectId: row.id, subjectTitle: tpl.title,
        subjectData: data, x: args.x, y: args.y, subjectW: tpl.w,
        zBase: zTop + 2, auxImages,
      });
      if (auxCount > 0) row.data = (await getNodeRow(ctx, row.id)).data;
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "放入主体资产包", `「${tpl.name}」辅助图 ${auxCount} 张`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row), auxCount };
    },
  }),
};

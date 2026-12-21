// Subject asset bundles  v1.4.4 split from library.ts):
//  + up to 3  + /@ stored as one bundle in
// card_templates, applied back as subject + aux cards together.
import { defineAction, z } from "@hatch/space-sdk";
import { count, desc, eq, inArray, sql } from "drizzle-orm";
import * as schema from "../schema";
import { clampCardH, clampCardW, clampData, clampTitle, coordSchema, parseData, stripCardLockJson, stripInternalData } from "../core";
import { assertBoardExists, nodeOut, edgeOut, nodeToOut, getNodeRow, logActivity, resolveBlobUrls, assertBoardCapacity, assertTemplateCapacity, batchWithTemplateCap, nextNodeId } from "../shared";
import type { BatchItem } from "drizzle-orm/batch";
import { parseAuxImages, parseRefIdList, placeAuxCards, type AuxImage } from "./subject-aux";
export { parseAuxImages, parseRefIdList, placeAuxCards, type AuxImage } from "./subject-aux";
import { idSchema } from "../validation";

export const subjectAssetActions = {
  saveSubjectAsset: defineAction({
    description: "把主体卡整包存入主体资产库：主图 + 最多 3 张辅助参考图 + 音色 + @名，跨项目一键放入。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ id: z.number(), auxCount: z.number(), pruned: z.number() }),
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
      await assertTemplateCapacity(ctx);
      const rest = stripInternalData(data); // #482 no board-local identity in packs
      const [insertedRows] = await batchWithTemplateCap(ctx, [
        db.insert(schema.cardTemplates).values({
          name: (node.title || "未命名主体").slice(0, 60), kind: "subject",
          title: clampTitle(node.title), w: clampCardW(node.w), h: clampCardH(node.h),
          color: node.color.slice(0, 20),
          data: JSON.stringify(clampData({ ...rest, subjectAsset: "1", auxImages: JSON.stringify(auxImages) })),
          imageBlobKey: node.imageBlobKey, thumbBlobKey: node.thumbBlobKey,
        }).returning() as BatchItem<"sqlite">,
      ]);
      const row = (insertedRows as { id: number; name: string }[])?.[0];
      if (!row) throw new Error("存为主体资产包失败，请再试一次。");
      await logActivity(ctx, node.boardId, "存主体资产包", `「${row.name}」辅助图 ${auxImages.length} 张`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["subjectAssets"], ["card-templates"], ["activity"]] });
      return { id: row.id, auxCount: auxImages.length, pruned: 0 };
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
    // Aux cards + edges ride along for the local patch (151).
    response: z.object({
      node: nodeOut, auxCount: z.number(),
      auxNodes: z.array(nodeOut), edges: z.array(edgeOut),
    }),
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
      await assertBoardCapacity(ctx, args.boardId, 1 + auxImages.length, auxImages.length);
      delete data.subjectAsset; delete data.auxImages;
      const cleanData = stripInternalData(data);
      const siblings = await db.select({ z: schema.nodes.z }).from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop = siblings.reduce((m, s2) => Math.max(m, s2.z), 0);
      // Atomic apply (review 140): subject + aux + edges + refIds
      // in ONE batch with pre-assigned ids — a mid-way failure
      // used to leave a half-placed subject and retry duplicated.
      const subjectId = await nextNodeId(ctx);
      const now = new Date();
      const subjectData = { ...cleanData };
      const placed = await placeAuxCards(ctx, {
        boardId: args.boardId, subjectId, subjectTitle: tpl.title,
        subjectData, x: args.x, y: args.y, subjectW: tpl.w,
        zBase: zTop + 2, auxImages, touchBoardId: args.boardId,
        subjectInsert: db.insert(schema.nodes).values({
          id: subjectId,
          boardId: args.boardId, kind: "subject", title: clampTitle(tpl.title),
          x: Math.round(args.x), y: Math.round(args.y), w: clampCardW(tpl.w), h: clampCardH(tpl.h),
          z: zTop + 1, color: tpl.color.slice(0, 20),
          data: JSON.stringify(clampData(subjectData)),
          imageBlobKey: tpl.imageBlobKey, thumbBlobKey: tpl.thumbBlobKey,
          createdAt: now, updatedAt: now,
        }),
      });
      const row = await getNodeRow(ctx, subjectId);
      await logActivity(ctx, args.boardId, "放入主体资产包", `「${tpl.name}」辅助图 ${placed.count} 张`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["subjectAssets"], ["card-templates"], ["activity"]] });
      return {
        node: await nodeToOut(ctx, row), auxCount: placed.count,
        auxNodes: placed.auxNodes, edges: placed.edges,
      };
    },
  }),
};

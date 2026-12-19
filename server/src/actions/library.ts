// Library actions: card templates + asset library (bookmarks split
// to ./bookmarks.ts in v1.2.5) — see docs/COMPONENTS.md.
import { defineAction, z } from "@hatch/space-sdk";
import { desc, eq, inArray } from "drizzle-orm";
import * as schema from "../schema";
import { coordSchema, parseData, stripCardLockJson } from "../core";
import { kindSchema, nodeOut, nodeToOut, touchBoard, getNodeRow, okResponse, logActivity } from "../shared";
import { idSchema, boardNameSchema, optionalBoardNameSchema } from "../validation";
import { PROJECT_TEMPLATE_KEYS, projectTemplateSeeds } from "../project-templates";
import { parseRefIdList, placeAuxCards, type AuxImage } from "./subject-assets";


export const libraryActions = {
  listTemplates: defineAction({
    description: "列出保存的卡片模板，可跨项目复用。",
    request: z.object({}),
    response: z.object({
      templates: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          kind: kindSchema,
          title: z.string(),
          imageUrl: z.string().nullable(),
          updatedAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.cardTemplates)
        .orderBy(desc(schema.cardTemplates.updatedAt), desc(schema.cardTemplates.id))
        .limit(100);
      return {
        templates: await Promise.all(
          rows.filter((r) => parseData(r.data).subjectAsset !== "1").map(async (r) => ({
            id: r.id,
            name: r.name,
            kind: r.kind,
            title: r.title,
            imageUrl: r.thumbBlobKey
              ? await ctx.blobs.getUrl(r.thumbBlobKey).catch(() => null)
              : r.imageBlobKey
                ? await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null)
                : null,
            updatedAt: r.updatedAt.toISOString(),
          })),
        ),
      };
    },
  }),
  saveTemplate: defineAction({
    description: "把一张卡存为模板，之后在任何项目里一键复用（含图片引用）。",
    request: z.object({ nodeId: idSchema, name: optionalBoardNameSchema }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      const [row] = await ctx
        .db<typeof schema>()
        .insert(schema.cardTemplates)
        .values({
          name: args.name || node.title || "未命名模板",
          kind: node.kind,
          title: node.title,
          w: node.w,
          h: node.h,
          color: node.color,
          data: node.data,
          imageBlobKey: node.imageBlobKey,
          thumbBlobKey: node.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("存为模板失败，请再试一次。");
      await logActivity(ctx, node.boardId, "存为模板", `「${row.name}」`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  applyTemplate: defineAction({
    description: "把卡片模板放到当前画布上成一张新卡。",
    request: z.object({
      templateId: idSchema, boardId: idSchema, x: coordSchema, y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [tpl] = await db
        .select()
        .from(schema.cardTemplates)
        .where(eq(schema.cardTemplates.id, args.templateId))
        .limit(1);
      if (!tpl) throw new Error("这个模板不存在了，可能已被删除。");
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: tpl.kind,
          title: tpl.title,
          x: Math.round(args.x),
          y: Math.round(args.y),
          w: tpl.w,
          h: tpl.h,
          z:
            tpl.kind === "frame"
              ? 0
              : siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1,
          color: tpl.color,
          data: stripCardLockJson(tpl.data),
          imageBlobKey: tpl.imageBlobKey,
          thumbBlobKey: tpl.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("使用模板失败，请再试一次。");
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "使用模板", `「${tpl.name}」放上画布`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  deleteTemplate: defineAction({
    description: "删除一个卡片模板（已放上画布的卡不受影响）。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [tpl] = await db.select().from(schema.cardTemplates).where(eq(schema.cardTemplates.id, args.id)).limit(1);
      await db.delete(schema.cardTemplates).where(eq(schema.cardTemplates.id, args.id));
      await logActivity(ctx, null, "删除模板", `「${tpl?.name || "模板"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  createBoardFromTemplate: defineAction({
    description:
      "用项目模板新建项目：短剧项目 / IP 表情包 / 人物 IP / UI 应用 / 产品视觉 / 音乐 MV，预置卡片结构与连线。",
    request: z.object({
      template: z.enum(PROJECT_TEMPLATE_KEYS),
      name: boardNameSchema,
    }),
    response: z.object({ id: z.number(), nodeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .insert(schema.boards)
        .values({ name: args.name })
        .returning();
      if (!board) throw new Error("新建项目失败，请再试一次。");
      const { seeds, links } = projectTemplateSeeds(args.template);
      const idByKey = new Map<string, number>();
      let z = 1;
      for (const seed of seeds) {
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: seed.kind,
            title: seed.title,
            x: seed.x,
            y: seed.y,
            w: seed.w,
            h: seed.h,
            z: seed.kind === "frame" ? 0 : z++,
            color: seed.color,
            data: JSON.stringify(seed.data ?? {}),
          })
          .returning();
        if (row) idByKey.set(seed.key, row.id);
      }
      for (const [fromKey, toKey, label] of links) {
        const fromId = idByKey.get(fromKey);
        const toId = idByKey.get(toKey);
        if (fromId != null && toId != null) {
          await db.insert(schema.edges).values({
            boardId: board.id,
            fromId,
            toId,
            label,
          });
        }
      }
      await logActivity(ctx, board.id, "模板新建项目", `${idByKey.size} 张预置卡`);
      ctx.invalidateQueries();
      return { id: board.id, nodeCount: idByKey.size };
    },
  }),
  listLibrary: defineAction({
    description:
      "跨项目资产库：列出所有项目里的人物/参考图/提示词/镜头等资产，可按分类和关键词找，拖入或放入当前画布复用。",
    request: z.object({}),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          boardId: z.number(),
          boardName: z.string(),
          kind: kindSchema,
          title: z.string(),
          color: z.string(),
          category: z.string(),
          tags: z.string(),
          favorite: z.boolean(),
          alias: z.string(),
          voice: z.string(),
          auxCount: z.number(),
          imageUrl: z.string().nullable(),
          summary: z.string(),
          updatedAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const boardRows = await db.select().from(schema.boards);
      const boardName = new Map(boardRows.map((b) => [b.id, b.name]));
      const rows = await db
        .select()
        .from(schema.nodes)
        .orderBy(desc(schema.nodes.updatedAt), desc(schema.nodes.id))
        .limit(600);
      const kindCategory: Record<string, string> = {
        character: "人物",
        image: "参考图",
        prompt: "提示词",
        shot: "镜头",
        ipadapter: "适配器",
        instantid: "适配器",
        subject: "主体",
        audio: "音频",
        lottie: "Lottie 动画",
        ui: "UI 设计",
      };
      const items = [];
      for (const r of rows) {
        if (r.kind === "frame" || r.kind === "comment" || r.kind === "note" || r.kind === "shape" || r.kind === "text") {
          continue;
        }
        const d = parseData(r.data);
        const summary = [
          d.caption,
          d.appearance,
          d.scene,
          d.prompt,
          d.role,
          d.note,
          d.fileName,
        ]
          .map((v) => (v ?? "").trim())
          .filter(Boolean)
          .join(" · ")
          .slice(0, 160);
        items.push({
          id: r.id,
          boardId: r.boardId,
          boardName: boardName.get(r.boardId) ?? "项目",
          kind: r.kind,
          title: r.title,
          color: r.color,
          category: (d.category ?? "").trim() || kindCategory[r.kind] || "其他",
          tags: d.tags ?? "",
          favorite: d.favorite === "1",
          alias: (d.alias ?? "").trim(),
          voice: (d.voice ?? "").trim(),
          auxCount: r.kind === "subject" ? parseRefIdList(d.refIds).length : 0,
          imageUrl: r.kind === "audio" || r.kind === "lottie"
            ? null
            : r.thumbBlobKey
              ? await ctx.blobs.getUrl(r.thumbBlobKey).catch(() => null)
              : r.imageBlobKey
                ? await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null)
                : null,
          summary,
          updatedAt: r.updatedAt.toISOString(),
        });
      }
      return { items };
    },
  }),
  insertFromLibrary: defineAction({
    description:
      "把资产库里的一张卡复制到当前画布（图片引用同一份），原项目里的卡不受影响。",
    request: z.object({
      sourceNodeId: idSchema,
      boardId: idSchema,
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const src = await getNodeRow(ctx, args.sourceNodeId);
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const data = parseData(src.data);
      // Board-local references do not travel: frame/slot/cover ids and
      // shot sequence numbers belong to the source board.
      for (const key of [
        "firstFrameId", "lastFrameId", "slotFront", "slotSide", "slotBack",
        "slotExpressions", "coverNodeId", "seq", "pinned", "layerLocked", "refIds",
      ]) {
        delete data[key];
      }
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: src.kind,
          title: src.title,
          x: Math.round(args.x),
          y: Math.round(args.y),
          w: src.w,
          h: src.h,
          z:
            src.kind === "frame"
              ? 0
              : siblings.reduce((m, s2) => Math.max(m, s2.z), 0) + 1,
          color: src.color,
          data: JSON.stringify(data),
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("放入画布失败，请再试一次。");
      // 主体资产包：辅助参考图跟着主体一起进画布并挂回 refIds。
      if (src.kind === "subject") {
        const auxIds = parseRefIdList(parseData(src.data).refIds);
        const auxRows = auxIds.length
          ? await db.select().from(schema.nodes).where(inArray(schema.nodes.id, auxIds))
          : [];
        const byId = new Map(auxRows.map((r) => [r.id, r]));
        const auxImages: AuxImage[] = auxIds.flatMap((id) => {
          const aux = byId.get(id);
          return aux && aux.boardId === src.boardId && aux.imageBlobKey && aux.kind !== "audio"
            ? [{ title: aux.title, imageBlobKey: aux.imageBlobKey, thumbBlobKey: aux.thumbBlobKey }]
            : [];
        });
        const auxCount = await placeAuxCards(ctx, {
          boardId: args.boardId, subjectId: row.id, subjectTitle: src.title,
          subjectData: data, x: args.x, y: args.y, subjectW: src.w,
          zBase: row.z + 1, auxImages,
        });
        if (auxCount > 0) row.data = (await getNodeRow(ctx, row.id)).data;
      }
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "资产库放入", `「${src.title || "未命名"}」`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
};

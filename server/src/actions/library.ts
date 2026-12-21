// Library actions: card templates + asset library (bookmarks split
// to ./bookmarks.ts in v1.2.5) — see docs/COMPONENTS.md.
import { defineAction, z } from "@hatch/space-sdk";
import { and, count, desc, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import * as schema from "../schema";
import { clampCardH, clampCardW, clampCoord, clampData, clampTitle, coordSchema, parseData, stripCardLockJson, stripInternalData, stripServerOwnedData } from "../core";
import { assertBoardExists, kindSchema, nextBoardId, nextEdgeId, nextNodeId, nodeOut, edgeOut, nodeToOut, touchBoardStatement, getNodeRow, logActivity, resolveBlobUrls, assertBoardCapacity, assertTemplateCapacity, batchWithBoardCapacity, batchWithBoardCountCap, batchWithTemplateCap, templateBlobKeys, reclaimBlobs } from "../shared";
import type { BatchItem } from "drizzle-orm/batch";
import { idSchema, boardNameSchema, optionalBoardNameSchema } from "../validation";
import { PROJECT_TEMPLATE_KEYS, projectTemplateSeeds } from "../project-templates";
import { parseRefIdList, placeAuxCards, type AuxImage } from "./subject-assets";


export const libraryActions = {
  listTemplates: defineAction({
    description: "列出保存的卡片模板，可跨项目复用（分页，含总数）。",
    request: z.object({
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      templates: z.array(z.object({
        id: z.number(), name: z.string(), kind: kindSchema, title: z.string(),
        imageUrl: z.string().nullable(), updatedAt: z.string(),
      })),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Filter in SQL (subject bundles share this table): taking the
      // newest 100 rows then filtering in memory let one class
      // crowd out the other.
      const notBundle = sql`coalesce(json_extract(${schema.cardTemplates.data}, '$.subjectAsset'), '') <> '1'`;
      const [rows, [totalRow]] = await Promise.all([
        db.select({
          id: schema.cardTemplates.id, name: schema.cardTemplates.name,
          kind: schema.cardTemplates.kind, title: schema.cardTemplates.title,
          imageBlobKey: schema.cardTemplates.imageBlobKey,
          thumbBlobKey: schema.cardTemplates.thumbBlobKey,
          updatedAt: schema.cardTemplates.updatedAt,
        }).from(schema.cardTemplates).where(notBundle)
          .orderBy(desc(schema.cardTemplates.updatedAt), desc(schema.cardTemplates.id))
          .limit(args.limit ?? 100).offset(args.offset ?? 0),
        db.select({ n: count() }).from(schema.cardTemplates).where(notBundle),
      ]);
      const urls = await resolveBlobUrls(ctx,
        rows.map((r) => r.thumbBlobKey ?? r.imageBlobKey));
      return {
        total: totalRow?.n ?? rows.length,
        templates: rows.map((r) => ({
          id: r.id, name: r.name, kind: r.kind, title: r.title,
          imageUrl: (r.thumbBlobKey ?? r.imageBlobKey)
            ? (urls.get((r.thumbBlobKey ?? r.imageBlobKey) as string) ?? null) : null,
          updatedAt: r.updatedAt.toISOString(),
        })),
      };
    },
  }),
  saveTemplate: defineAction({
    description: "把一张卡存为模板，之后在任何项目里一键复用（含图片引用）。",
    request: z.object({ nodeId: idSchema, name: optionalBoardNameSchema }),
    response: z.object({ id: z.number(), pruned: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      // Review17 #565: subject cards travel as asset packs, not templates.
      if (node.kind === "subject")
        throw new Error("Save subject cards as subject asset packs.");
      // At cap: refuse, never silently delete oldest (139).
      await assertTemplateCapacity(ctx);
      const db = ctx.db<typeof schema>();
      // Fix 275: count guard + insert in one batch so concurrent
      // saves cannot race past the 1000 template cap.
      const batchResults = await batchWithTemplateCap(ctx, [
        db.insert(schema.cardTemplates).values({
          name: (args.name || node.title || "未命名模板").slice(0, 60),
          kind: node.kind, title: clampTitle(node.title),
          w: clampCardW(node.w), h: clampCardH(node.h),
          color: node.color.slice(0, 20), data: JSON.stringify(stripInternalData(parseData(node.data))),
          imageBlobKey: node.imageBlobKey,
          thumbBlobKey: node.thumbBlobKey,
        }).returning() as BatchItem<"sqlite">,
      ]);
      const row = (batchResults as { id: number; name: string }[][])[0]?.[0];
      if (!row) throw new Error("存为模板失败，请再试一次。");
      await logActivity(ctx, node.boardId, "存为模板", `「${row.name}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["card-templates"], ["subjectAssets"], ["library"], ["activity"]] });
      return { id: row.id, pruned: 0 };
    },
  }),
  applyTemplate: defineAction({
    description: "把卡片模板放到当前画布上成一张新卡。",
    request: z.object({
      templateId: idSchema, boardId: idSchema, x: coordSchema, y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const [tpl] = await db
        .select()
        .from(schema.cardTemplates)
        .where(eq(schema.cardTemplates.id, args.templateId))
        .limit(1);
      if (!tpl) throw new Error("这个模板不存在了，可能已被删除。");
      // Review17 #565: a subject bundle is not a plain template.
      if (parseData(tpl.data).subjectAsset === "1")
        throw new Error("Subject asset pack: apply it from the subject library.");
      await assertBoardCapacity(ctx, args.boardId, 1);
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const [insertedRows] = await batchWithBoardCapacity(
        ctx, args.boardId, 1, 0, [
        db.insert(schema.nodes).values({
          boardId: args.boardId,
          kind: tpl.kind, title: clampTitle(tpl.title),
          x: Math.round(args.x), y: Math.round(args.y),
          w: clampCardW(tpl.w), h: clampCardH(tpl.h),
          z:
            tpl.kind === "frame"
              ? 0
              : siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1,
          color: tpl.color.slice(0, 20),
          data: JSON.stringify(stripInternalData(parseData(stripCardLockJson(tpl.data)))),
          imageBlobKey: tpl.imageBlobKey,
          thumbBlobKey: tpl.thumbBlobKey,
        }).returning() as BatchItem<"sqlite">,
        // Rev bump in the same batch (fix 267).
        touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">,
      ]);
      const row = (insertedRows as (typeof schema.nodes.$inferSelect)[])?.[0];
      if (!row) throw new Error("使用模板失败，请再试一次。");
      await logActivity(ctx, args.boardId, "使用模板", `「${tpl.name}」放上画布`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["card-templates"], ["subjectAssets"], ["library"], ["activity"]] });
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  deleteTemplate: defineAction({
    description: "删除一个卡片模板（已放上画布的卡不受影响）。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const [tpl] = await db.select().from(schema.cardTemplates).where(eq(schema.cardTemplates.id, args.id)).limit(1);
      const gone = await db.delete(schema.cardTemplates)
        .where(eq(schema.cardTemplates.id, args.id))
        .returning({ id: schema.cardTemplates.id });
      const deleted = gone.length > 0;
      // Fix 266: reclaim image/thumb/aux blobs nothing else uses.
      if (deleted && tpl) await reclaimBlobs(ctx, templateBlobKeys(tpl), "deleteTemplate");
      if (deleted) await logActivity(ctx, null, "删除模板", `「${tpl?.name || "模板"}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["card-templates"], ["subjectAssets"], ["library"], ["activity"]] });
      return { ok: true, deleted };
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
      const { seeds, links } = projectTemplateSeeds(args.template);
      // One batch with pre-assigned ids (fix 7): no half-built
      // project when a later insert fails.
      const boardId = await nextBoardId(ctx);
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const idByKey = new Map(seeds.map((seed) => [seed.key, nodeId++]));
      let z = 1;
      const statements: BatchItem<"sqlite">[] = [
        db.insert(schema.boards).values({ id: boardId, name: args.name }),
        ...seeds.map((seed) => db.insert(schema.nodes).values({
          id: idByKey.get(seed.key) ?? 0, boardId, kind: seed.kind,
          title: clampTitle(seed.title), x: clampCoord(seed.x), y: clampCoord(seed.y),
          w: clampCardW(seed.w), h: clampCardH(seed.h),
          z: seed.kind === "frame" ? 0 : z++, color: seed.color.slice(0, 20),
          data: JSON.stringify(clampData(seed.data ?? {})),
        })),
      ];
      for (const [fromKey, toKey, label] of links) {
        const fromId = idByKey.get(fromKey);
        const toId = idByKey.get(toKey);
        if (fromId != null && toId != null) {
          statements.push(db.insert(schema.edges).values({
            id: edgeId++, boardId, fromId, toId, label: label.slice(0, 60),
          }));
        }
      }
      await batchWithBoardCountCap(ctx, statements);
      await logActivity(ctx, boardId, "模板新建项目", `${idByKey.size} 张预置卡`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["card-templates"], ["subjectAssets"], ["library"], ["activity"]] });
      return { id: boardId, nodeCount: idByKey.size };
    },
  }),
  listLibrary: defineAction({
    description:
      "跨项目资产库：列出所有项目里的人物/参考图/提示词/镜头等资产，可按分类和关键词找，拖入或放入当前画布复用（可按 kind 过滤，分页含总数）。",
    request: z.object({
      kind: kindSchema.optional(),
      // Server-side search/category (item 66): the panel used to
      // pull 600 full rows and filter in the browser.
      q: z.string().trim().max(60).default(""),
      category: z.string().trim().max(40).default(""),
      limit: z.number().int().min(1).max(1000).default(120),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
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
          x: z.number(), y: z.number(), w: z.number(), h: z.number(),
        }),
      ),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Kind filter in SQL before LIMIT: excluded kinds used to eat
      // the 600-row window and push real assets out of reach.
      const kindFilter = args.kind
        ? eq(schema.nodes.kind, args.kind)
        : notInArray(schema.nodes.kind, ["frame", "comment", "note", "shape", "text"]);
      const filters = [kindFilter];
      if (args.q) {
        // Review #368: LIKE the trigger-maintained search_text
        // projection (title + category/tags/alias/prompt/
        // description/voice, migration 0017) — one narrow
        // column instead of seven json_extract calls over the
        // whole data blob per row per keystroke.
        const needle = `%${args.q.replace(/[%_\\]/g, "\\$&")}%`;
        filters.push(
          sql`${schema.nodes.searchText} LIKE ${needle} ESCAPE '\\'`,
        );
      }
      if (args.category) {
        // Explicit data.category wins; cards without one fall
        // under their kind's default category (mirrors the
        // mapping below).
        const kindDefaults: Record<string, string[]> = {
          "人物": ["character"], "参考图": ["image"], "提示词": ["prompt"],
          "镜头": ["shot"], "适配器": ["ipadapter", "instantid"],
          "主体": ["subject"], "音频": ["audio"], "Lottie 动画": ["lottie"],
          "UI 设计": ["ui"],
        };
        const kinds = kindDefaults[args.category] ?? [];
        const explicit = sql`json_extract(${schema.nodes.data}, '$.category') = ${args.category}`;
        filters.push(kinds.length > 0
          ? or(explicit, and(
              sql`coalesce(json_extract(${schema.nodes.data}, '$.category'), '') = ''`,
              inArray(schema.nodes.kind, kinds as never),
            ))!
          : explicit);
      }
      const where = and(...filters);
      // Summary columns only (item 66): geometry/z/createdAt
      // never leave the server for a list row.
      // Rows + total in parallel (review #368): the count used
      // to wait for the page query, doubling search latency.
      const [rows, [totalRow]] = await Promise.all([
        db.select({
          id: schema.nodes.id, boardId: schema.nodes.boardId,
          kind: schema.nodes.kind, title: schema.nodes.title,
          color: schema.nodes.color, data: schema.nodes.data,
          x: schema.nodes.x, y: schema.nodes.y, w: schema.nodes.w, h: schema.nodes.h,
          imageBlobKey: schema.nodes.imageBlobKey,
          thumbBlobKey: schema.nodes.thumbBlobKey,
          updatedAt: schema.nodes.updatedAt,
        }).from(schema.nodes).where(where)
          .orderBy(desc(schema.nodes.updatedAt), desc(schema.nodes.id))
          .limit(args.limit ?? 120).offset(args.offset ?? 0),
        db.select({ n: count() }).from(schema.nodes).where(where),
      ]);
      // Board names for this page only (review 142).
      const pageBoardIds = [...new Set(rows.map((r) => r.boardId))];
      const boardRows = pageBoardIds.length === 0 ? [] : await db
        .select({ id: schema.boards.id, name: schema.boards.name })
        .from(schema.boards)
        .where(inArray(schema.boards.id, pageBoardIds));
      const boardName = new Map(boardRows.map((b) => [b.id, b.name]));
      const urls = await resolveBlobUrls(ctx, rows.map((r) =>
        r.kind === "audio" || r.kind === "lottie" ? null : (r.thumbBlobKey ?? r.imageBlobKey)));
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
            : (r.thumbBlobKey ?? r.imageBlobKey)
              ? (urls.get((r.thumbBlobKey ?? r.imageBlobKey) as string) ?? null)
              : null,
          summary,
          updatedAt: r.updatedAt.toISOString(),
          x: r.x, y: r.y, w: r.w, h: r.h,
        });
      }
      return { items, total: totalRow?.n ?? items.length };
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
    // Aux cards + edges (subject insert) ride along so the
    // client patches locally instead of refetching (151).
    response: z.object({
      node: nodeOut,
      auxNodes: z.array(nodeOut), edges: z.array(edgeOut),
    }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      await assertBoardCapacity(ctx, args.boardId, 1);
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
        "slotExpressions", "coverNodeId", "seq", "pinned", "layerLocked", "refIds", "generatedFrom", "extendedFrom",
      ]) {
        delete data[key];
      }
      const [insertedRows] = await batchWithBoardCapacity(
        ctx, args.boardId, 1, 0, [
        db.insert(schema.nodes).values({
          boardId: args.boardId,
          kind: src.kind, title: clampTitle(src.title),
          x: Math.round(args.x), y: Math.round(args.y),
          w: clampCardW(src.w), h: clampCardH(src.h),
          z:
            src.kind === "frame"
              ? 0
              : siblings.reduce((m, s2) => Math.max(m, s2.z), 0) + 1,
          color: src.color.slice(0, 20),
          data: JSON.stringify(clampData(stripServerOwnedData(data))),
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        }).returning() as BatchItem<"sqlite">,
        // Rev bump in the same batch (fix 267); the aux landing
        // below carries its own same-batch touch.
        touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">,
      ]);
      const row = (insertedRows as (typeof schema.nodes.$inferSelect)[])?.[0];
      if (!row) throw new Error("放入画布失败，请再试一次。");
      let auxNodes: Awaited<ReturnType<typeof placeAuxCards>>["auxNodes"] = [];
      let auxEdges: Awaited<ReturnType<typeof placeAuxCards>>["edges"] = [];
      //  refIds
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
        let auxCount = 0;
        try {
          const placed = await placeAuxCards(ctx, {
            boardId: args.boardId, subjectId: row.id, subjectTitle: src.title,
            subjectData: data, x: args.x, y: args.y, subjectW: src.w,
            zBase: row.z + 1, auxImages, touchBoardId: args.boardId,
          });
          auxCount = placed.count;
          auxNodes = placed.auxNodes;
          auxEdges = placed.edges;
        } catch (err) {
          // No half-placed subject (review 140): roll the subject
          // card back so a retry does not duplicate it.
          await db.delete(schema.nodes).where(eq(schema.nodes.id, row.id));
          throw err;
        }
        if (auxCount > 0) row.data = (await getNodeRow(ctx, row.id)).data;
      }
      await logActivity(ctx, args.boardId, "资产库放入", `「${src.title || "未命名"}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["card-templates"], ["subjectAssets"], ["library"], ["activity"]] });
      return { node: await nodeToOut(ctx, row), auxNodes, edges: auxEdges };
    },
  }),
};

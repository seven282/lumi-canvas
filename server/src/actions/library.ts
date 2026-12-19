// Component engineering (v1.0.0): library actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "../schema";
import { coordSchema, parseData, stripCardLockJson } from "../core";
import { kindSchema, nodeOut, nodeToOut, touchBoard, getNodeRow, okResponse, logActivity } from "../shared";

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
          rows.map(async (r) => ({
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
    request: z.object({
      nodeId: z.number().int(),
      name: z.string().trim().max(60).default(""),
    }),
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
      templateId: z.number().int(),
      boardId: z.number().int(),
      x: coordSchema,
      y: coordSchema,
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
    request: z.object({ id: z.number().int() }),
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
      "用项目模板新建项目：短剧项目 / IP 表情包 / 人物 IP，预置卡片结构与连线。",
    request: z.object({
      template: z.enum(["short-drama", "sticker-pack", "character-ip"]),
      name: z.string().trim().min(1).max(60),
    }),
    response: z.object({ id: z.number(), nodeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .insert(schema.boards)
        .values({ name: args.name })
        .returning();
      if (!board) throw new Error("新建项目失败，请再试一次。");
      type Seed = {
        key: string;
        kind: z.infer<typeof kindSchema>;
        title: string;
        x: number;
        y: number;
        w: number;
        h: number;
        color: string;
        data?: Record<string, string>;
      };
      let seeds: Seed[] = [];
      let links: [string, string, string][] = [];
      if (args.template === "short-drama") {
        seeds = [
          { key: "frame-chars", kind: "frame", title: "人物资产", x: 0, y: 0, w: 660, h: 520, color: "blue", data: { note: "主角与配角定稿放这里" } },
          { key: "lead", kind: "character", title: "主角", x: 40, y: 70, w: 272, h: 392, color: "orange", data: { role: "主角" } },
          { key: "support", kind: "character", title: "配角", x: 348, y: 70, w: 272, h: 392, color: "rose", data: { role: "配角" } },
          { key: "style", kind: "prompt", title: "画面风格", x: 720, y: 0, w: 280, h: 250, color: "blue", data: { prompt: "", params: "16:9 · 5s" } },
          { key: "shot1", kind: "shot", title: "镜头 01", x: 720, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "shot2", kind: "shot", title: "镜头 02", x: 1060, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "shot3", kind: "shot", title: "镜头 03", x: 1400, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "note", kind: "note", title: "制作备注", x: 1060, y: 0, w: 280, h: 190, color: "sand", data: { text: "先定人物，再逐镜填场景、动作、运镜；镜头卡连人物后可一键出分镜图。" } },
        ];
        links = [
          ["lead", "shot1", "出场"],
          ["lead", "shot2", "出场"],
          ["support", "shot2", "出场"],
          ["style", "shot1", "提示词"],
        ];
      } else if (args.template === "sticker-pack") {
        const names = ["01 打招呼", "02 开心", "03 委屈", "04 睡觉", "05 拥抱", "06 无语", "07 生气", "08 惊讶", "09 得意"];
        seeds = [
          { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角", consistency: "生成新表情时在人物卡点「生成」，写表情动作，结果自动落成新卡。" } },
          { key: "frame-grid", kind: "frame", title: "表情包九宫格", x: 340, y: 0, w: 940, h: 1120, color: "violet", data: { note: "九个表情排这里，整组可单独导出 ZIP" } },
          ...names.map((title, i): Seed => ({
            key: `expr-${i}`,
            kind: "image",
            title,
            x: 380 + (i % 3) * 300,
            y: 70 + Math.floor(i / 3) * 350,
            w: 264,
            h: 320,
            color: "violet",
            data: { caption: `表情：${title.slice(3)}` },
          })),
          { key: "note", kind: "note", title: "表情包备注", x: 0, y: 440, w: 272, h: 190, color: "sand", data: { text: "定稿图放人物卡；每个表情生成后拖进九宫格框对号入座。" } },
        ];
        links = [["lead", "expr-0", "参考图"]];
      } else {
        seeds = [
          { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角" } },
          { key: "final", kind: "image", title: "定稿图", x: 330, y: 0, w: 264, h: 330, color: "violet", data: { caption: "最终定稿，生成时以人物卡提示词为准" } },
          { key: "turnaround", kind: "image", title: "三视图", x: 650, y: 0, w: 320, h: 330, color: "violet", data: { caption: "正 / 侧 / 背三视图" } },
          { key: "rules", kind: "note", title: "IP 规则", x: 0, y: 440, w: 272, h: 220, color: "sand", data: { text: "比例、标志物、禁用项写这里；改版先看这张。" } },
          { key: "prompt", kind: "prompt", title: "一致性提示词", x: 330, y: 380, w: 300, h: 250, color: "blue", data: {} },
          { key: "frame-expr", kind: "frame", title: "表情与动作", x: 700, y: 380, w: 640, h: 520, color: "lime", data: { note: "生成的新表情新动作收这里" } },
        ];
        links = [
          ["final", "lead", "定妆参考"],
          ["prompt", "lead", "提示词"],
        ];
      }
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
          category: z.string(),
          tags: z.string(),
          favorite: z.boolean(),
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
          category: (d.category ?? "").trim() || kindCategory[r.kind] || "其他",
          tags: d.tags ?? "",
          favorite: d.favorite === "1",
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
      sourceNodeId: z.number().int(),
      boardId: z.number().int(),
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
        "firstFrameId",
        "lastFrameId",
        "slotFront",
        "slotSide",
        "slotBack",
        "slotExpressions",
        "coverNodeId",
        "seq",
        "pinned",
        "layerLocked",
        "refIds",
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
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "资产库放入", `「${src.title || "未命名"}」`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  listBookmarks: defineAction({
    description: "列出这个项目保存的书签视角（常用区域一键跳回）。",
    request: z.object({ boardId: z.number().int() }),
    response: z.object({
      bookmarks: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          x: z.number(),
          y: z.number(),
          k: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId))
        .orderBy(asc(schema.viewBookmarks.id));
      return {
        bookmarks: rows.map((r) => ({
          id: r.id,
          name: r.name,
          x: r.x,
          y: r.y,
          k: r.k,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  createBookmark: defineAction({
    description: "把当前画布视角存为书签，之后一键跳回这块区域。",
    request: z.object({
      boardId: z.number().int(),
      name: z.string().trim().max(40).default(""),
      x: coordSchema,
      y: coordSchema,
      k: z.number().min(0.05).max(4),
    }),
    response: z.object({ id: z.number(), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.viewBookmarks.id })
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId));
      const name = args.name || `视角 ${existing.length + 1}`;
      const [row] = await db
        .insert(schema.viewBookmarks)
        .values({
          boardId: args.boardId,
          name,
          x: args.x,
          y: args.y,
          k: args.k,
        })
        .returning();
      if (!row) throw new Error("保存视角失败，请再试一次。");
      await logActivity(ctx, args.boardId, "保存书签视角", `「${row.name}」`);
      ctx.invalidateQueries();
      return { id: row.id, name: row.name };
    },
  }),
  renameBookmark: defineAction({
    description: "给已保存的书签视角改名（画布书签命名，v1.2.4）。",
    request: z.object({
      id: z.number().int(),
      name: z.string().trim().min(1).max(40),
    }),
    response: z.object({ id: z.number(), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [bm] = await db
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.id, args.id))
        .limit(1);
      if (!bm) throw new Error("这个书签已经不在了，请刷新再试。");
      await db
        .update(schema.viewBookmarks)
        .set({ name: args.name })
        .where(eq(schema.viewBookmarks.id, args.id));
      await logActivity(ctx, bm.boardId, "书签改名", `「${bm.name}」→「${args.name}」`);
      ctx.invalidateQueries();
      return { id: args.id, name: args.name };
    },
  }),
  deleteBookmark: defineAction({
    description: "删除一个书签视角。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [bm] = await db.select().from(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id)).limit(1);
      await db.delete(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id));
      if (bm) await logActivity(ctx, bm.boardId, "删除书签视角", `「${bm.name}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
};

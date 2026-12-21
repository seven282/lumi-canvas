// Batch card import (v1.6.56, upsert v1.6.57): add a row of new
// cards (with optional images/audio) above everything already on
// a board, so an agent-side import never covers existing work.
// Idempotent by importKey (stored in card data): re-running the
// same import returns the cards already there instead of
// duplicating them. A card may instead name matchTitle to update
// an existing card in place (title/kind/size/data replaced,
// position kept) — how an agent completes storyboard cards it
// created earlier without duplicating them. imageFromTitle
// reuses another card's picture, firstFrameTitle/lastFrameTitle
// hang frame references, linkFromTitle ensures a labelled edge.
import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampData, dataInSchema, parseData } from "../core";
import {
  audioFamilyOf, decodeBase64Strict, IMAGE_DATA_ERROR,
  IMAGE_MIME_ERROR, IMAGE_MIMES, IMAGE_SIZE_ERROR,
  sniffAudioMime, sniffImageMime,
} from "../media-sniff";
import {
  assertBoardExists, batchWithBoardCapacity, discardBlob,
  enforceRateLimit, kindSchema, logActivity, nextNodeId,
  touchBoardStatement,
} from "../shared";
import {
  cardHeightSchema, cardWidthSchema, idSchema, titleDefaultSchema,
} from "../validation";

export interface ImportBounds { minX: number; minY: number }
export interface ImportSize { w: number; h: number }

/** Row placement: tops aligned, 48 apart, the whole row 96
 *  above the highest existing card (origin on an empty board),
 *  so imported cards never overlap what is already there. */
export function planImportRow(
  bounds: ImportBounds | null,
  sizes: ImportSize[],
): { x: number; y: number }[] {
  const maxH = sizes.reduce((m, s) => Math.max(m, s.h), 0);
  const y = bounds ? bounds.minY - maxH - 96 : 0;
  let x = bounds ? bounds.minX : 0;
  return sizes.map((s) => {
    const pos = { x, y };
    x += s.w + 48;
    return pos;
  });
}

const MSG = { tooBig: "一次导入的文件太大了，分批导入。", dup: "导入清单里有重复的 importKey，无法导入。", missing: "不在这个画布上，无法导入。", borrow: "借图的卡", noImage: "还没有图片，不能借图。", first: "首帧卡", last: "尾帧卡", link: "连线来源", audioCard: "是音频/Lottie 卡，不能带图片导入。", notAudio: "不是音频卡，不能带音频导入。", audioData: "音频数据损坏，或格式和扩展名对不上。", audioSize: "音频太大了，请选 20MB 以内的文件。" };
const fail: (m: string) => never = (m) => { throw new Error(m); };
const refTitleSchema = z.string().trim().min(1).max(120).optional();
const importCardSchema = z.object({
  importKey: z.string().trim().min(1).max(120),
  kind: kindSchema,
  title: titleDefaultSchema,
  w: cardWidthSchema,
  h: cardHeightSchema,
  color: z.string().max(20).default("orange"),
  data: dataInSchema.default({}),
  imageBase64: z.string().min(1).max(16_000_000).optional(),
  imageMimeType: z.string().max(60).optional(),
  audioBase64: z.string().min(1).max(8_000_000).optional(),
  audioMimeType: z.string().max(60).optional(),
  matchTitle: refTitleSchema,
  imageFromTitle: refTitleSchema,
  firstFrameTitle: refTitleSchema,
  lastFrameTitle: refTitleSchema,
  linkFromTitle: refTitleSchema,
  linkLabel: z.string().max(40).optional(),
});

export const importCardActions = {
  importCards: defineAction({
    description:
      "把一批卡片（可带图片/音频）导入画布：新卡整行加到现有内容上方不遮挡；带 matchTitle 的更新已有卡（位置不动），同一 importKey 重跑不重复建卡；可借图、挂首尾帧、连线到主体/镜头。",
    request: z.object({
      boardId: idSchema,
      cards: z.array(importCardSchema).min(1).max(20),
    }).refine(
      (v) => v.cards.reduce(
        (n, c) => n + (c.imageBase64?.length ?? 0) + (c.audioBase64?.length ?? 0),
        0,
      ) <= 24_000_000, { message: MSG.tooBig },
    ),
    response: z.object({
      cards: z.array(z.object({
        importKey: z.string(),
        id: z.number(),
        title: z.string(),
        x: z.number(),
        y: z.number(),
        created: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      await assertBoardExists(ctx, args.boardId);
      await enforceRateLimit(ctx, "upload", "importCards", args.boardId);
      const keys = args.cards.map((c) => c.importKey);
      if (new Set(keys).size !== keys.length) fail(MSG.dup);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({
          id: schema.nodes.id, title: schema.nodes.title,
          kind: schema.nodes.kind,
          x: schema.nodes.x, y: schema.nodes.y,
          w: schema.nodes.w, h: schema.nodes.h, z: schema.nodes.z,
          data: schema.nodes.data,
          imageBlobKey: schema.nodes.imageBlobKey,
          thumbBlobKey: schema.nodes.thumbBlobKey,
        })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const byKey = new Map<string, (typeof existing)[number]>();
      const byTitle = new Map<string, (typeof existing)[number]>();
      for (const row of existing) {
        const key = parseData(row.data).importKey;
        if (key && keys.includes(key)) byKey.set(key, row);
        if (!byTitle.has(row.title)) byTitle.set(row.title, row);
      }
      const targetOf = (card: (typeof args.cards)[number]) =>
        byKey.get(card.importKey) ??
        (card.matchTitle ? byTitle.get(card.matchTitle) : undefined);
      // Resolve every cross-card reference before any write, so a
      // typo'd title cannot leave a half-imported batch behind.
      const resolveTitle = (title: string | undefined, what: string) => {
        if (!title) return undefined;
        const row = byTitle.get(title);
        if (!row) fail(`${what}「${title}」${MSG.missing}`);
        return row;
      };
      for (const card of args.cards) {
        const imageFrom = resolveTitle(card.imageFromTitle, MSG.borrow); if (imageFrom && !imageFrom.imageBlobKey) fail(`「${card.imageFromTitle}」${MSG.noImage}`);
        resolveTitle(card.firstFrameTitle, MSG.first); resolveTitle(card.lastFrameTitle, MSG.last);
        if (card.linkFromTitle && !byTitle.has(card.linkFromTitle) && !args.cards.some((c) => c.title === card.linkFromTitle)) fail(`${MSG.link}「${card.linkFromTitle}」${MSG.missing}`);
      }
      // Validate every file before any write (same magic-byte
      // rules as single uploads).
      const files = new Map<string, { bytes: Uint8Array; mime: string }>();
      for (const card of args.cards) {
        if (card.imageBase64) {
          if (card.kind === "audio" || card.kind === "lottie") {
            fail(`「${card.title || card.importKey}」${MSG.audioCard}`);
          }
          const mime = card.imageMimeType ?? "";
          if (!IMAGE_MIMES.includes(mime)) fail(IMAGE_MIME_ERROR);
          const bytes = decodeBase64Strict(card.imageBase64);
          if (!bytes || sniffImageMime(bytes) !== mime) {
            fail(`${card.title || card.importKey}: ${IMAGE_DATA_ERROR}`);
          }
          if (bytes.byteLength > 12 * 1024 * 1024) {
            fail(IMAGE_SIZE_ERROR);
          }
          files.set(card.importKey, { bytes, mime });
        }
        if (card.audioBase64) {
          if (card.kind !== "audio") fail(`「${card.title || card.importKey}」${MSG.notAudio}`);
          const family = audioFamilyOf(card.audioMimeType ?? "");
          const bytes = decodeBase64Strict(card.audioBase64);
          if (!family || !bytes || sniffAudioMime(bytes) !== family) fail(`${card.title || card.importKey}: ${MSG.audioData}`);
          if (bytes.byteLength > 20 * 1024 * 1024) fail(MSG.audioSize);
          files.set(card.importKey, { bytes, mime: family });
        }
      }
      const toCreate = args.cards.filter((c) => !targetOf(c));
      const bounds = existing.length === 0 ? null : {
        minX: Math.min(...existing.map((r) => r.x)),
        minY: Math.min(...existing.map((r) => r.y)),
      };
      const positions = planImportRow(bounds, toCreate);
      const posByKey = new Map(toCreate.map((c, i) => [c.importKey, positions[i]]));
      const zTop = existing.reduce((m, r) => Math.max(m, r.z), 0);
      let nextId = await nextNodeId(ctx);
      const idByKey = new Map<string, number>();
      for (const card of args.cards) {
        const target = targetOf(card);
        idByKey.set(card.importKey, target ? target.id : nextId++);
      }
      const idByTitle = new Map<string, number>();
      for (const row of existing) {
        if (!idByTitle.has(row.title)) idByTitle.set(row.title, row.id);
      }
      for (const card of args.cards) {
        idByTitle.set(card.title, idByKey.get(card.importKey) ?? 0);
      }
      const existingEdges = await db
        .select({
          id: schema.edges.id, fromId: schema.edges.fromId,
          toId: schema.edges.toId, label: schema.edges.label,
        })
        .from(schema.edges)
        .where(eq(schema.edges.boardId, args.boardId));
      const blobKeys: string[] = [];
      try {
        const statements: BatchItem<"sqlite">[] = [];
        let createIndex = 0;
        for (const card of args.cards) {
          const target = targetOf(card);
          // Plain importKey re-run is a no-op (never clobbers
          // edits made since); only matchTitle updates in place.
          if (target && !card.matchTitle) continue;
          const id = idByKey.get(card.importKey) ?? 0;
          let imageBlobKey: string | null | undefined;
          let thumbBlobKey: string | null | undefined;
          const file = files.get(card.importKey);
          if (file) {
            const ext = file.mime.split("/")[1] ?? "png";
            imageBlobKey = `nodes/${id}/import-${crypto.randomUUID()}.${ext}`;
            await ctx.blobs.put(imageBlobKey, file.bytes, {
              contentType: file.mime,
            });
            blobKeys.push(imageBlobKey);
            thumbBlobKey = null;
          } else if (card.imageFromTitle) {
            const from = byTitle.get(card.imageFromTitle);
            imageBlobKey = from?.imageBlobKey ?? null;
            thumbBlobKey = from?.thumbBlobKey ?? null;
          }
          const data = clampData({
            ...card.data,
            importKey: card.importKey,
            ...(card.firstFrameTitle
              ? { firstFrameId: String(idByTitle.get(card.firstFrameTitle) ?? "") }
              : {}),
            ...(card.lastFrameTitle
              ? { lastFrameId: String(idByTitle.get(card.lastFrameTitle) ?? "") }
              : {}),
          });
          if (target) {
            statements.push(db.update(schema.nodes).set({
              kind: card.kind, title: card.title,
              w: card.w, h: card.h, color: card.color,
              data: JSON.stringify(data),
              ...(imageBlobKey !== undefined
                ? { imageBlobKey, thumbBlobKey: thumbBlobKey ?? null }
                : {}),
              updatedAt: new Date(),
            }).where(eq(schema.nodes.id, target.id)) as BatchItem<"sqlite">);
          } else {
            const pos = posByKey.get(card.importKey) ?? { x: 0, y: 0 };
            statements.push(db.insert(schema.nodes).values({
              id, boardId: args.boardId, kind: card.kind,
              title: card.title, x: pos.x, y: pos.y,
              w: card.w, h: card.h, z: zTop + createIndex + 1,
              color: card.color, data: JSON.stringify(data),
              imageBlobKey: imageBlobKey ?? null,
              thumbBlobKey: thumbBlobKey ?? null,
            }) as BatchItem<"sqlite">);
            createIndex++;
          }
          if (card.linkFromTitle) {
            const fromId = idByTitle.get(card.linkFromTitle) ?? 0;
            if (fromId && fromId !== id) {
              const edge = existingEdges.find((e) =>
                (e.fromId === fromId && e.toId === id) ||
                (e.fromId === id && e.toId === fromId));
              if (!edge) {
                statements.push(db.insert(schema.edges).values({
                  boardId: args.boardId, fromId, toId: id,
                  label: card.linkLabel ?? "",
                }) as BatchItem<"sqlite">);
                existingEdges.push({
                  id: -1, fromId, toId: id, label: card.linkLabel ?? "",
                });
              } else if (edge.id > 0 && card.linkLabel &&
                edge.label !== card.linkLabel) {
                statements.push(db.update(schema.edges)
                  .set({ label: card.linkLabel })
                  .where(eq(schema.edges.id, edge.id)) as BatchItem<"sqlite">);
              }
            }
          }
        }
        statements.push(
          touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">,
        );
        await batchWithBoardCapacity(
          ctx, args.boardId, toCreate.length, 0, statements,
        );
      } catch (err) {
        for (const key of blobKeys) await discardBlob(ctx, key);
        throw err;
      }
      const updated = args.cards.filter(
        (c) => targetOf(c) && c.matchTitle,
      ).length;
      await logActivity(
        ctx, args.boardId, "导入卡片", `新增 ${toCreate.length} 张、更新 ${updated} 张：${args.cards.map((c) => `「${c.title || "未命名"}」`).join("、")}`,
      );
      ctx.invalidateQueries();
      return {
        cards: args.cards.map((card) => {
          const target = targetOf(card);
          const pos = posByKey.get(card.importKey);
          return {
            importKey: card.importKey,
            id: idByKey.get(card.importKey) ?? 0,
            title: card.title,
            x: target ? target.x : (pos?.x ?? 0),
            y: target ? target.y : (pos?.y ?? 0),
            created: !target,
          };
        }),
      };
    },
  }),
};

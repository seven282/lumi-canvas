// Batch card import (v1.6.56): add a row of new cards (with
// optional images) above everything already on a board, so an
// agent-side import never covers existing work. Idempotent by
// importKey (stored in card data): re-running the same import
// returns the cards already there instead of duplicating them.
import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampData, dataInSchema, parseData } from "../core";
import { decodeBase64Strict, IMAGE_DATA_ERROR, IMAGE_MIME_ERROR, IMAGE_MIMES, IMAGE_SIZE_ERROR, sniffImageMime } from "../media-sniff";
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
});

export const importCardActions = {
  importCards: defineAction({
    description:
      "把一批新卡片（可带图片）整行加到画布现有内容上方，不遮挡已有卡；同一 importKey 重跑不重复建卡。",
    request: z.object({
      boardId: idSchema,
      cards: z.array(importCardSchema).min(1).max(20),
    }).refine(
      (v) => v.cards.reduce((n, c) => n + (c.imageBase64?.length ?? 0), 0) <= 24_000_000,
      { message: "一次导入的图片太大了，分批导入。" },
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
      if (new Set(keys).size !== keys.length) {
        throw new Error("导入清单里有重复的 importKey，无法导入。");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({
          id: schema.nodes.id, title: schema.nodes.title,
          x: schema.nodes.x, y: schema.nodes.y,
          w: schema.nodes.w, h: schema.nodes.h, z: schema.nodes.z,
          data: schema.nodes.data,
        })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const byKey = new Map<string, (typeof existing)[number]>();
      for (const row of existing) {
        const key = parseData(row.data).importKey;
        if (key && keys.includes(key)) byKey.set(key, row);
      }
      const toCreate = args.cards.filter((c) => !byKey.has(c.importKey));
      // Validate every image before any write, so a bad file
      // cannot leave a half-imported row behind.
      const images = new Map<string, { bytes: Uint8Array; mime: string }>();
      for (const card of toCreate) {
        if (!card.imageBase64) continue;
        const imageBase64 = card.imageBase64;
        const imageMimeType = card.imageMimeType;
        if (card.kind === "audio" || card.kind === "lottie") {
          throw new Error(`「${card.title || card.importKey}」是音频/Lottie 卡，不能带图片导入。`);
        }
        const mime = imageMimeType ?? "";
        if (!IMAGE_MIMES.includes(mime)) {
          throw new Error(IMAGE_MIME_ERROR);
        }
        const bytes = decodeBase64Strict(imageBase64);
        if (!bytes || sniffImageMime(bytes) !== mime) {
          throw new Error(`${card.title || card.importKey}: ${IMAGE_DATA_ERROR}`);
        }
        if (bytes.byteLength > 12 * 1024 * 1024) {
          throw new Error(IMAGE_SIZE_ERROR);
        }
        images.set(card.importKey, { bytes, mime });
      }
      const created = new Map<string, { id: number; x: number; y: number }>();
      if (toCreate.length > 0) {
        const bounds = existing.length === 0 ? null : {
          minX: Math.min(...existing.map((r) => r.x)),
          minY: Math.min(...existing.map((r) => r.y)),
        };
        const positions = planImportRow(bounds, toCreate);
        const zTop = existing.reduce((m, r) => Math.max(m, r.z), 0);
        let nextId = await nextNodeId(ctx);
        const blobKeys: string[] = [];
        try {
          const statements: BatchItem<"sqlite">[] = [];
          for (const [i, card] of toCreate.entries()) {
            const id = nextId++;
            const pos = positions[i] ?? { x: 0, y: 0 };
            let imageBlobKey: string | null = null;
            const image = images.get(card.importKey);
            if (image) {
              const ext = image.mime.split("/")[1] ?? "png";
              imageBlobKey = `nodes/${id}/import-${crypto.randomUUID()}.${ext}`;
              await ctx.blobs.put(imageBlobKey, image.bytes, {
                contentType: image.mime,
              });
              blobKeys.push(imageBlobKey);
            }
            created.set(card.importKey, { id, x: pos.x, y: pos.y });
            statements.push(db.insert(schema.nodes).values({
              id,
              boardId: args.boardId,
              kind: card.kind,
              title: card.title,
              x: pos.x,
              y: pos.y,
              w: card.w,
              h: card.h,
              z: zTop + i + 1,
              color: card.color,
              data: JSON.stringify(clampData({
                ...card.data, importKey: card.importKey,
              })),
              imageBlobKey,
            }) as BatchItem<"sqlite">);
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
        await logActivity(
          ctx, args.boardId, "导入卡片",
          `新增 ${toCreate.length} 张卡：${toCreate.map((c) => `「${c.title || "未命名"}」`).join("、")}`,
        );
        ctx.invalidateQueries();
      }
      return {
        cards: args.cards.map((card) => {
          const old = byKey.get(card.importKey);
          if (old) {
            return {
              importKey: card.importKey, id: old.id, title: old.title,
              x: old.x, y: old.y, created: false,
            };
          }
          const made = created.get(card.importKey);
          return {
            importKey: card.importKey, id: made?.id ?? 0,
            title: card.title, x: made?.x ?? 0, y: made?.y ?? 0,
            created: true,
          };
        }),
      };
    },
  }),
};

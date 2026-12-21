// Component engineering (v1.0.0): media actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "../schema";
import { audioFamilyOf, decodeBase64Strict, IMAGE_DATA_ERROR, IMAGE_MIME_ERROR, IMAGE_MIMES, IMAGE_SIZE_ERROR, sanitizeLottie, sniffAudioMime, sniffImageMime } from "../media-sniff";
import { clampData, parseDataStrict } from "../core";
import { getNodeRow, KIND_LABELS, logActivity, recordOps, enforceRateLimit, deleteBlobIfUnreferenced, discardBlob, casUpdateNodeAndTouchBoard } from "../shared";
import { idSchema } from "../validation";

/** Write-back guard (review 143): corrupt stored data must not
 *  be silently replaced by {} on upload — refuse and log ops. */
async function strictNodeData(
  ctx: Parameters<typeof recordOps>[0],
  node: { id: number; boardId: number; title: string; data: string },
): Promise<Record<string, string>> {
  const data = parseDataStrict(node.data);
  if (data == null) {
    await recordOps(ctx, "error", "", "upload", node.boardId,
      `卡 ${node.id}「${node.title || "未命名"}」的存量 data 已损坏，上传写回被拒绝以免清卡`);
    throw new Error("这张卡的存量数据已损坏，为避免把字段清掉已暂停上传。请先导出备份或联系支持处理这张卡。");
  }
  return data;
}

export const mediaActions = {
  uploadImage: defineAction({
    description: "把用户上传的图片存为卡片的参考图。",
    request: z.object({
      nodeId: idSchema,
      dataBase64: z.string().min(1).max(16_000_000),
      mimeType: z.string().max(60),
      thumbBase64: z.string().max(2_000_000).optional(),
      thumbMimeType: z.string().max(60).optional(),
    }),
    // thumb/blob keys/updatedAt ride along for the client's
    // local cache patch instead of a whole-board refetch (151).
    response: z.object({
      imageUrl: z.string(),
      thumbUrl: z.string().nullable(),
      imageBlobKey: z.string(),
      thumbBlobKey: z.string().nullable(),
      updatedAt: z.string(),
    }),
    async handler(ctx, args) {
      if (!IMAGE_MIMES.includes(args.mimeType)) {
        throw new Error(IMAGE_MIME_ERROR);
      }
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadImage", node.boardId);
      if (node.kind === "audio") {
        throw new Error("音频卡不能放图片，请选一张图片卡。");
      }
      if (node.kind === "lottie") {
        throw new Error("Lottie 卡不能放图片，请上传 Lottie JSON 动画文件。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error(IMAGE_DATA_ERROR);
      if (bytes.byteLength > 12 * 1024 * 1024) {
        throw new Error(IMAGE_SIZE_ERROR);
      }
      // Magic bytes must agree with the declared type: a renamed
      // HTML/SVG/script file is never stored as an "image".
      if (sniffImageMime(bytes) !== args.mimeType) {
        throw new Error(IMAGE_DATA_ERROR);
      }
      const ext = args.mimeType.split("/")[1] ?? "png";
      const key = `nodes/${args.nodeId}/${crypto.randomUUID()}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      // Thumbnail generated client-side so cards render a small image
      // and only the preview loads the full-size one.
      let thumbKey: string | null = null;
      if (
        args.thumbBase64 &&
        args.thumbMimeType &&
        /^image\/(png|jpeg|webp)$/.test(args.thumbMimeType)
      ) {
        const thumbBytes = decodeBase64Strict(args.thumbBase64);
        if (
          thumbBytes &&
          thumbBytes.byteLength <= 1024 * 1024 &&
          sniffImageMime(thumbBytes) === args.thumbMimeType
        ) {
          const text2 = args.thumbMimeType.split("/")[1] ?? "webp";
          thumbKey = `nodes/${args.nodeId}/thumb-${crypto.randomUUID()}.${text2}`;
          try {
            await ctx.blobs.put(thumbKey, thumbBytes, {
              contentType: args.thumbMimeType,
            });
          } catch (err) {
            // Review11: a failed thumb put must not orphan the
            // just-stored main image.
            await discardBlob(ctx, key);
            throw err;
          }
        }
      }
      const oldImageKey = node.imageBlobKey;
      const oldThumbKey = node.thumbBlobKey;
      let updatedAt: Date;
      try {
        updatedAt = await casUpdateNodeAndTouchBoard(ctx, node, { imageBlobKey: key, thumbBlobKey: thumbKey });
      } catch (err) {
        // Lost the race: remove the just-stored blobs, keep the
        // newer edit (item 42).
        await discardBlob(ctx, key);
        await discardBlob(ctx, thumbKey);
        throw err;
      }
      // Delete the replaced blobs only if nothing else references
      // them — duplicates, templates, snapshots and the recycle bin
      // may still point at the same picture (v1.5.3).
      if (oldImageKey !== key) await deleteBlobIfUnreferenced(ctx, oldImageKey);
      if (oldThumbKey !== thumbKey) await deleteBlobIfUnreferenced(ctx, oldThumbKey);
      await logActivity(
        ctx,
        node.boardId,
        "上传图片", `给「${node.title || KIND_LABELS[node.kind] || "卡片"}」换了图片`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        imageUrl: await ctx.blobs.getUrl(key),
        thumbUrl: thumbKey ? await ctx.blobs.getUrl(thumbKey) : null,
        imageBlobKey: key,
        thumbBlobKey: thumbKey,
        updatedAt: updatedAt.toISOString(),
      };
    },
  }),
  importNodeVideo: defineAction({
    description: "Restore a backed-up real video onto a shot card (ZIP import, magic-byte checked).",
    request: z.object({
      nodeId: idSchema,
      dataBase64: z.string().min(1).max(34_000_000),
      mimeType: z.enum(["video/mp4", "video/webm"]),
    }),
    response: z.object({ videoUrl: z.string(), updatedAt: z.string() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "importNodeVideo", node.boardId);
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes || bytes.byteLength > 24 * 1024 * 1024) {
        throw new Error("Video too large or corrupt (24MB cap); shot skipped.");
      }
      const isMp4 = bytes.length > 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
      const isWebm = bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
      if ((args.mimeType === "video/mp4" && !isMp4) || (args.mimeType === "video/webm" && !isWebm)) {
        throw new Error("Not a valid video file; restore refused.");
      }
      const data = await strictNodeData(ctx, node);
      const ext = args.mimeType === "video/webm" ? "webm" : "mp4";
      const key = `gen-video/import-${args.nodeId}-${crypto.randomUUID()}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const oldKey = data.genVideoKey;
      let updatedAt: Date;
      try {
        updatedAt = await casUpdateNodeAndTouchBoard(ctx, node, {
          data: JSON.stringify(clampData({
            ...data, genVideoKey: key, genStatus: "succeeded",
            genVideoProvider: "import", genVideoAt: new Date().toISOString(),
          })),
        });
      } catch (err) {
        await discardBlob(ctx, key);
        throw err;
      }
      if (oldKey && oldKey !== key) await deleteBlobIfUnreferenced(ctx, oldKey);
      await logActivity(ctx, node.boardId, "import-video", node.title);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return { videoUrl: await ctx.blobs.getUrl(key), updatedAt: updatedAt.toISOString() };
    },
  }),
  setNodeThumbnail: defineAction({
    description: "给 AI 生成图补一张客户端生成的缩略图（原图仍是生成图）。",
    request: z.object({
      nodeId: idSchema,
      imageBlobKey: z.string().min(1).max(300),
      thumbBase64: z.string().min(1).max(2_000_000),
      thumbMimeType: z.string().max(60),
    }),
    response: z.object({
      thumbUrl: z.string().nullable(),
      thumbBlobKey: z.string().nullable(),
      updatedAt: z.string().nullable(),
    }),
    async handler(ctx, args) {
      // Review #437: generated images landed thumb-less, so
      // every card/minimap/list render loaded the full image.
      // The client derives a 480px thumb from the generated
      // image and attaches it here; CAS on imageBlobKey means
      // a stale thumb can never land on a newer picture.
      if (!/^image\/(png|jpeg|webp)$/.test(args.thumbMimeType)) {
        throw new Error(IMAGE_MIME_ERROR);
      }
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "setNodeThumbnail", node.boardId);
      if (node.imageBlobKey !== args.imageBlobKey) {
        return { thumbUrl: null, thumbBlobKey: null, updatedAt: null };
      }
      const thumbBytes = decodeBase64Strict(args.thumbBase64);
      if (!thumbBytes || thumbBytes.byteLength > 1024 * 1024 ||
          sniffImageMime(thumbBytes) !== args.thumbMimeType) {
        throw new Error(IMAGE_DATA_ERROR);
      }
      const ext = args.thumbMimeType.split("/")[1] ?? "webp";
      const thumbKey = `nodes/${args.nodeId}/thumb-${crypto.randomUUID()}.${ext}`;
      await ctx.blobs.put(thumbKey, thumbBytes, { contentType: args.thumbMimeType });
      const oldThumbKey = node.thumbBlobKey;
      let updatedAt: Date;
      try {
        const fresh = await getNodeRow(ctx, args.nodeId);
        if (fresh.imageBlobKey !== args.imageBlobKey) {
          await discardBlob(ctx, thumbKey);
          return { thumbUrl: null, thumbBlobKey: null, updatedAt: null };
        }
        updatedAt = await casUpdateNodeAndTouchBoard(ctx, fresh, { thumbBlobKey: thumbKey });
      } catch (err) {
        await discardBlob(ctx, thumbKey);
        throw err;
      }
      // #536 backfill the generation-history thumb for this
      // image so history lists use it instead of the original.
      await ctx.db<typeof schema>().update(schema.generations)
        .set({ thumbBlobKey: thumbKey })
        .where(eq(schema.generations.imageBlobKey, args.imageBlobKey))
        .catch(() => undefined);
      if (oldThumbKey !== thumbKey) await deleteBlobIfUnreferenced(ctx, oldThumbKey);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        thumbUrl: await ctx.blobs.getUrl(thumbKey),
        thumbBlobKey: thumbKey,
        updatedAt: updatedAt.toISOString(),
      };
    },
  }),
  uploadAudio: defineAction({
    description: "把用户上传的音频存到音频卡上（配音/音效/配乐），带时长与波形峰值。",
    request: z.object({
      nodeId: idSchema,
      dataBase64: z.string().min(1).max(28_000_000),
      mimeType: z.string().max(60),
      fileName: z.string().max(120).default(""),
      durationSec: z.string().max(20).default(""),
      waveform: z.string().max(600).default(""),
    }),
    response: z.object({
      audioUrl: z.string(),
      imageBlobKey: z.string(),
      updatedAt: z.string(),
      data: z.record(z.string(), z.string()),
    }),
    async handler(ctx, args) {
      const family = audioFamilyOf(args.mimeType);
      if (!family) {
        throw new Error("只支持音频文件（MP3、WAV、M4A、OGG 等）。");
      }
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadAudio", node.boardId);
      if (node.kind !== "audio") {
        throw new Error("音频只能放到音频卡上。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error("音频数据损坏，请重新选择文件。");
      if (bytes.byteLength > 20 * 1024 * 1024) {
        throw new Error("音频太大了，请选 20MB 以内的文件。");
      }
      // Magic bytes must agree with the declared type, and the
      // stored content type is the sniffed canonical one — never
      // a client-supplied string.
      const sniffed = sniffAudioMime(bytes);
      if (sniffed !== family) {
        throw new Error("这个文件不是有效的音频，或格式和扩展名对不上。");
      }
      const ext = (args.fileName.split(".").pop() || sniffed.split("/")[1] || "mp3")
        .toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "mp3";
      // Review11: validate stored data BEFORE storing the blob,
      // so corrupt data cannot leave an orphan behind.
      const data = clampData({ ...(await strictNodeData(ctx, node)), fileName: args.fileName, durationSec: args.durationSec, waveform: args.waveform });
      const key = `nodes/${args.nodeId}/audio-${crypto.randomUUID()}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: sniffed });
      const oldKey = node.imageBlobKey;
      const oldThumbKey = node.thumbBlobKey;
      let updatedAt: Date;
      try {
        updatedAt = await casUpdateNodeAndTouchBoard(ctx, node, { imageBlobKey: key, thumbBlobKey: null, data: JSON.stringify(data) });
      } catch (err) {
        await discardBlob(ctx, key);
        throw err;
      }
      if (oldKey !== key) await deleteBlobIfUnreferenced(ctx, oldKey);
      await deleteBlobIfUnreferenced(ctx, oldThumbKey);
      await logActivity(ctx, node.boardId, "上传音频", `给「${node.title || "音频"}」换了音频`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        audioUrl: await ctx.blobs.getUrl(key),
        imageBlobKey: key,
        updatedAt: updatedAt.toISOString(),
        data,
      };
    },
  }),
  uploadLottie: defineAction({
    description: "把用户上传的 Lottie JSON 动画存到 Lottie 卡上，校验格式并记录帧率/时长/图层数。",
    request: z.object({
      nodeId: idSchema,
      dataBase64: z.string().min(1).max(12_000_000),
      fileName: z.string().max(120).default(""),
    }),
    response: z.object({
      lottieUrl: z.string(),
      imageBlobKey: z.string(),
      updatedAt: z.string(),
      data: z.record(z.string(), z.string()),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadLottie", node.boardId);
      if (node.kind !== "lottie") {
        throw new Error("Lottie 动画只能放到 Lottie 卡上。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error("动画文件数据损坏，请重新选择文件。");
      if (bytes.byteLength > 8 * 1024 * 1024) {
        throw new Error("Lottie 文件太大了，请选 8MB 以内的 JSON。");
      }
      // Validate the real Lottie shape server-side (version, frame
      // rate, in/out frames, stage size, layers) — a renamed
      // project/design JSON is never stored as an animation.
      let parsed: unknown;
      try {
        parsed = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        throw new Error("这个文件不是有效的 JSON，Lottie 要选 .json 动画文件。");
      }
      const o = (parsed ?? {}) as Record<string, unknown>;
      const fr = typeof o.fr === "number" ? o.fr : 0;
      const ip = typeof o.ip === "number" ? o.ip : NaN;
      const op = typeof o.op === "number" ? o.op : NaN;
      const w = typeof o.w === "number" ? o.w : 0;
      const h = typeof o.h === "number" ? o.h : 0;
      const layers = Array.isArray(o.layers) ? o.layers.length : 0;
      if (
        typeof o.v !== "string" || !o.v || !(fr > 0) || !(w > 0) || !(h > 0) ||
        !Number.isFinite(ip) || !Number.isFinite(op) || op <= ip || layers === 0
      ) {
        throw new Error("这不是 Lottie 动画文件（缺帧率/图层），请选 AE Bodymovin 或 LottieFiles 导出的 .json。");
      }
      // Strip expressions/external assets BEFORE storing
      // (review 133): lottie-web evaluates `x` expressions in
      // the page context — stored XSS for board viewers.
      const clean = sanitizeLottie(parsed);
      const cleanBytes = new TextEncoder().encode(JSON.stringify(clean.data));
      // Review11: strict stored-data check before the blob put.
      const existingData = await strictNodeData(ctx, node);
      const key = `nodes/${args.nodeId}/lottie-${crypto.randomUUID()}.json`;
      await ctx.blobs.put(key, cleanBytes, { contentType: "application/json" });
      const oldKey = node.imageBlobKey;
      const oldThumbKey = node.thumbBlobKey;
      const data = clampData({
        ...existingData,
        fileName: args.fileName,
        lottieFr: String(fr),
        lottieDuration: ((op - ip) / fr).toFixed(2),
        lottieW: String(w),
        lottieH: String(h),
        lottieLayers: String(layers),
      });
      let updatedAt: Date;
      try {
        updatedAt = await casUpdateNodeAndTouchBoard(ctx, node, { imageBlobKey: key, thumbBlobKey: null, data: JSON.stringify(data) });
      } catch (err) {
        await discardBlob(ctx, key);
        throw err;
      }
      if (oldKey !== key) await deleteBlobIfUnreferenced(ctx, oldKey);
      await deleteBlobIfUnreferenced(ctx, oldThumbKey);
      await logActivity(ctx, node.boardId, "上传 Lottie",
        `给「${node.title || "Lottie 动画"}」换了动画${clean.expressions + clean.externalAssets > 0 ? `（已剥离 ${clean.expressions} 条表达式、${clean.externalAssets} 个外部资源引用）` : ""}`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        lottieUrl: await ctx.blobs.getUrl(key),
        imageBlobKey: key,
        updatedAt: updatedAt.toISOString(),
        data,
      };
    },
  }),
  clearImage: defineAction({
    description: "移除卡片上的参考图（不删其他卡片共用的图片）。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ ok: z.literal(true), updatedAt: z.string() }),
    async handler(ctx, args): Promise<{ ok: true; updatedAt: string }> {
      const node = await getNodeRow(ctx, args.nodeId);
      const updatedAt = await casUpdateNodeAndTouchBoard(ctx, node, { imageBlobKey: null, thumbBlobKey: null });
      await deleteBlobIfUnreferenced(ctx, node.imageBlobKey);
      await deleteBlobIfUnreferenced(ctx, node.thumbBlobKey);
      await logActivity(ctx, node.boardId, "移除图片", `「${node.title || "未命名"}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return { ok: true, updatedAt: updatedAt.toISOString() };
    },
  }),
};

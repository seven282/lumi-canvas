import { defineAction, z } from "@hatch/space-sdk";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampData, coordSchema, referenceImageSchema } from "../core";
import { assertBoardExists, MAX_BOARD_NODES, nextEdgeId, nextNodeId, nodeOut, nodeToOut, getNodeRow, getNodeRowOrNull, okResponse, composeGeneration, inheritedEdgeInserts, referencePromptSuffix, logActivity, touchBoardStatement, enforceRateLimit, pruneRetention, discardBlob, reclaimBlobs, batchWithBoardCapacity } from "../shared";
import { idSchema, instructionSchema } from "../validation";

export const generationPlaceActions = {
  placeGeneration: defineAction({
    description: "Place a generation-history image back on the canvas as a card.",
    request: z.object({
      generationId: idSchema,
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({
      node: nodeOut,
      edge: z.object({
        id: z.number(), fromId: z.number(), toId: z.number(), label: z.string(),
      }).nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [gen] = await db
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.id, args.generationId))
        .limit(1);
      if (!gen) throw new Error("这条生成记录不存在了。");
      // Detached generation: its board is in the trash (v1.6.32).
      if (gen.boardId == null) {
        throw new Error("这条生成记录所属的项目已删除，先从回收站恢复项目，再放回画布。");
      }
      const genBoardId = gen.boardId;
      await assertBoardExists(ctx, genBoardId);
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, genBoardId));
      if (siblings.length >= MAX_BOARD_NODES) {
        throw new Error(`这个项目已达 ${MAX_BOARD_NODES} 张卡上限，先删掉一些再放回。`);
      }
      const landscape = gen.orientation === "landscape";
      const nodeId = await nextNodeId(ctx);
      const now = new Date();
      const row = {
        id: nodeId, boardId: genBoardId, kind: "image" as const,
        title: gen.instruction ? gen.instruction.slice(0, 32) : "生成图",
        x: Math.round(args.x), y: Math.round(args.y),
        w: landscape ? 340 : 264, h: landscape ? 260 : 330,
        z: siblings.reduce((m, s2) => Math.max(m, s2.z), 0) + 1,
        color: "violet",
        // Clamped (fix 3): long prompt must stay restorable.
        data: JSON.stringify(clampData({
          caption: gen.instruction ? `生成历史：${gen.instruction}` : "生成历史",
          prompt: gen.prompt,
        })),
        imageBlobKey: gen.imageBlobKey, thumbBlobKey: null,
        createdAt: now, updatedAt: now,
      };
      const sourceRow = gen.sourceNodeId != null
        ? await getNodeRowOrNull(ctx, gen.sourceNodeId)
        : null;
      const statements: BatchItem<"sqlite">[] = [db.insert(schema.nodes).values(row)];
      let placedEdge: { id: number; fromId: number; toId: number; label: string } | null = null; let edgeCount = 0;
      if (sourceRow && sourceRow.boardId === genBoardId) {
        placedEdge = {
          id: await nextEdgeId(ctx), fromId: sourceRow.id,
          toId: nodeId, label: "生成结果",
        };
        statements.push(db.insert(schema.edges).values({ ...placedEdge, boardId: genBoardId }));
        edgeCount = 1;
        const inherited = await inheritedEdgeInserts(ctx, genBoardId, sourceRow.id, nodeId, placedEdge.id + 1);
        statements.push(...inherited); edgeCount += inherited.length;
      }
      statements.push(touchBoardStatement(ctx, genBoardId)); // rev in-batch (267)
      await batchWithBoardCapacity(ctx, genBoardId, 1, edgeCount, statements);
      await logActivity(ctx, genBoardId, "生成图放回画布", `「${row.title}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      return { node: await nodeToOut(ctx, row), edge: placedEdge };
    },
  }),
  applyGeneration: defineAction({
    description: "把生成历史里的一张图设为某张卡的参考图。",
    request: z.object({
      generationId: idSchema,
      nodeId: idSchema,
    }),
    response: z.object({
      ok: z.literal(true),
      imageUrl: z.string().nullable(),
      imageBlobKey: z.string(),
      updatedAt: z.string(),
    }),
    async handler(ctx, args): Promise<{
      ok: true; imageUrl: string | null; imageBlobKey: string; updatedAt: string;
    }> {
      const db = ctx.db<typeof schema>();
      const [gen] = await db
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.id, args.generationId))
        .limit(1);
      if (!gen) throw new Error("这条生成记录不存在了。");
      const target = await getNodeRow(ctx, args.nodeId);
      // Review17 #556: detached/other-board generation cannot paste here.
      if (gen.boardId == null || gen.boardId !== target.boardId)
        throw new Error("Generation belongs to another project.");
      const nextUpdatedAt = new Date(Math.max(Date.now(), target.updatedAt.getTime() + 1));
      const [applied] = await db.batch([
        db.update(schema.nodes)
          .set({
            imageBlobKey: gen.imageBlobKey,
            thumbBlobKey: null,
            updatedAt: nextUpdatedAt,
          })
          .where(and(eq(schema.nodes.id, args.nodeId),
            eq(schema.nodes.updatedAt, target.updatedAt)))
          .returning({ id: schema.nodes.id }),
        touchBoardStatement(ctx, target.boardId),
      ]);
      if (!applied || applied.length === 0) {
        throw new Error("这张卡刚在其他设备修改或已被删除，刷新后再试。");
      }
      await logActivity(ctx, target.boardId, "设为参考图", `生成图设到「${target.title || "未命名"}」`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      return {
        ok: true,
        imageUrl: await ctx.blobs.getUrl(gen.imageBlobKey),
        imageBlobKey: gen.imageBlobKey,
        updatedAt: nextUpdatedAt.toISOString(),
      };
    },
  }),
  deleteGeneration: defineAction({
    description: "删除一条生成历史记录（画布上的卡片不受影响）。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [gen] = await db.select().from(schema.generations).where(eq(schema.generations.id, args.id)).limit(1);
      const gone = await db.delete(schema.generations)
        .where(eq(schema.generations.id, args.id))
        .returning({ id: schema.generations.id });
      if (gone.length > 0 && gen) {
        await reclaimBlobs(ctx, [gen.imageBlobKey], "deleteGeneration");
        await logActivity(ctx, gen.boardId, "删除生成记录", gen.instruction.slice(0, 40) || "生成图");
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      return { ok: true };
    },
  }),
  generateVariant: defineAction({
    description:
      "同一张卡多版本生成：只生成一张候选图记入生成历史，不落卡，供九宫格挑选后再放回画布或设为参考图。",
    request: z.object({
      sourceNodeId: idSchema,
      instruction: instructionSchema,
      orientation: z
        .enum(["square", "landscape", "portrait"])
        .optional(),
      variantIndex: z.number().int().min(0).max(20).default(0),
      reference: referenceImageSchema.optional(),
    }),
    response: z.object({
      generationId: z.number(),
      imageUrl: z.string(),
      prompt: z.string(),
    }),
    async handler(ctx, args) {
      const source = await getNodeRow(ctx, args.sourceNodeId);
      await enforceRateLimit(ctx, "generate", "generateVariant", source.boardId);
      const composed = await composeGeneration(
        ctx,
        source,
        args.instruction,
        args.orientation,
      );
      const twists = [
        "slightly different pose and camera angle",
        "different expression, closer framing",
        "wider framing, more environment visible",
        "three-quarter view, dynamic pose",
        "gentle smile, head tilted",
        "side profile view",
        "looking back over the shoulder",
        "arms raised in a cheerful gesture",
        "sitting pose, relaxed mood",
      ];
      const twist = twists[args.variantIndex % twists.length] ?? twists[0];
      const basePrompt = `${composed.prompt}, variation ${args.variantIndex + 1}: ${twist}`;
      const ref = await referencePromptSuffix(ctx, args.reference, basePrompt);
      const prompt = ref.prompt;
      const media = await ctx.tool.generate_media(prompt.slice(0, 3000), {
        orientation: composed.orientation,
      });
      const freshSource = await getNodeRowOrNull(ctx, args.sourceNodeId);
      if (!freshSource) {
        await discardBlob(ctx, media.blobKey);
        throw new Error("源卡片在生成期间被删除了，候选图已清理。");
      }
      const [gen] = await ctx
        .db<typeof schema>()
        .insert(schema.generations)
        .values({
          boardId: freshSource.boardId,
          sourceNodeId: freshSource.id,
          resultNodeId: null,
          instruction: args.instruction.trim(),
          prompt: prompt.slice(0, 3000),
          orientation: composed.orientation,
          imageBlobKey: media.blobKey,
        })
        .returning();
      await pruneRetention(ctx, "generations");
      await logActivity(
        ctx,
        freshSource.boardId,
        "AI 多版本生成",
        `「${freshSource.title || "卡片"}」第 ${args.variantIndex + 1} 版候选图`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      return {
        generationId: gen?.id ?? 0,
        imageUrl: media.url,
        prompt,
      };
    },
  }),
};

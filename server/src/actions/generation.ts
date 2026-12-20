// Component engineering (v1.0.0): generation actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampCoord, clampData, clampTitle, coordSchema, parseDataStrict, referenceImageSchema } from "../core";
import { assertBoardExists, MAX_BOARD_NODES, nextEdgeId, nextGenerationId, nextNodeId, nodeOut, nodeToOut, touchBoard, getNodeRow, okResponse, composeGeneration, referencePromptSuffix, stylePromptSuffix, logActivity, recordOps, touchBoardStatement, enforceRateLimit, resolveBlobUrls, pruneRetention, discardBlob } from "../shared";
import { idSchema, instructionSchema, orientationSchema } from "../validation";
import { aggregateGenerationStats } from "../generation-stats";

/** Seed reuse （种子复用， v1.2.3): the hosted model takes no seed
 *  parameter, so the seed rides in the prompt and is recorded on
 *  the card (data.genSeed) — same seed + instruction + reference
 *  is the reproducible recipe, and exports carry it onward. */
function seedSuffix(seed: string | undefined): string {
  const digits = (seed ?? "").replace(/\D/g, "").slice(0, 10);
  return digits ? `, seed: ${Number(digits) % 2147483648}` : "";
}
function seedValue(seed: string | undefined): string {
  const digits = (seed ?? "").replace(/\D/g, "").slice(0, 10);
  return digits ? String(Number(digits) % 2147483648) : "";
}

export const generationActions = {
  generateImage: defineAction({
    description: "按提示词 AI 生成一张人物参考图，存到卡片上。",
    request: z.object({
      nodeId: idSchema,
      prompt: z.string().trim().min(1).max(2000),
      orientation: orientationSchema.default("portrait"),
      reference: referenceImageSchema.optional(),
      seed: z.string().trim().max(10).optional(),
    }),
    response: z.object({ imageUrl: z.string(), referenceUsed: z.boolean() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "generate", "generateImage", node.boardId);
      const ref = await referencePromptSuffix(ctx, args.reference, args.prompt);
      const seededPrompt = ref.prompt + seedSuffix(args.seed);
      const media = await ctx.tool.generate_media(seededPrompt.slice(0, 3000), {
        orientation: args.orientation,
      });
      // Re-read after the long generation (fix 7): edits made
      // meanwhile must survive, and a deleted card must not
      // report success. CAS on the fresh updatedAt + returning.
      const db = ctx.db<typeof schema>();
      const fresh = await getNodeRow(ctx, args.nodeId).catch(() => null);
      if (!fresh) {
        await discardBlob(ctx, media.blobKey);
        throw new Error("这张卡在生成期间被删除了，生成图已清理。");
      }
      // Strict data (review 143): corrupt stored data + a seed
      // write-back would silently clear every field.
      const freshData = parseDataStrict(fresh.data);
      if (seedValue(args.seed) && freshData == null) {
        await discardBlob(ctx, media.blobKey);
        await recordOps(ctx, "error", "", "generateImage", fresh.boardId,
          `卡 ${fresh.id} 存量 data 已损坏，生成写回被拒绝以免清卡`);
        throw new Error("这张卡的存量数据已损坏，为避免把字段清掉已暂停保存生成图。");
      }
      const genId = await nextGenerationId(ctx);
      const results: unknown = await db.batch([
        db.update(schema.nodes).set({
          imageBlobKey: media.blobKey, thumbBlobKey: null,
          updatedAt: new Date(Math.max(Date.now(), fresh.updatedAt.getTime() + 1)),
          ...(seedValue(args.seed)
            ? { data: JSON.stringify(clampData({ ...(freshData ?? {}), genSeed: seedValue(args.seed) })) }
            : {}),
        }).where(and(eq(schema.nodes.id, args.nodeId),
          eq(schema.nodes.updatedAt, fresh.updatedAt)))
          .returning({ id: schema.nodes.id }),
        db.insert(schema.generations).values({
          id: genId, boardId: fresh.boardId, sourceNodeId: fresh.id,
          resultNodeId: fresh.id, instruction: "",
          prompt: seededPrompt.slice(0, 3000),
          orientation: args.orientation, imageBlobKey: media.blobKey,
        }),
        touchBoardStatement(ctx, fresh.boardId),
      ]);
      const hit = Array.isArray(results) ? results[0] : null;
      if (Array.isArray(hit) && hit.length === 0) {
        await db.delete(schema.generations).where(eq(schema.generations.id, genId));
        await discardBlob(ctx, media.blobKey);
        throw new Error("这张卡刚在其他设备修改，生成图未覆盖。请刷新后重试。");
      }
      await logActivity(
        ctx,
        fresh.boardId,
        "AI 生成参考图",
        `「${fresh.title || "未命名"}」`,
      );
      ctx.invalidateQueries();
      await pruneRetention(ctx, "generations");
      return { imageUrl: media.url, referenceUsed: ref.referenceUsed };
    },
  }),
  generateFromCard: defineAction({
    description:
      "从人物/镜头/参考图/提示词卡直接 AI 生成一张新图，结果自动落回画布成新卡并记入生成历史。",
    request: z.object({
      sourceNodeId: idSchema,
      instruction: instructionSchema,
      orientation: z
        .enum(["square", "landscape", "portrait"])
        .optional(),
      reference: referenceImageSchema.optional(),
      styleReference: referenceImageSchema.optional(),
      styleRefWeight: z.number().int().min(0).max(100).default(50),
      titleOverride: z.string().trim().max(80).optional(),
      seed: z.string().trim().max(10).optional(),
    }),
    response: z.object({ node: nodeOut, generationId: z.number(), referenceUsed: z.boolean() }),
    async handler(ctx, args) {
      const source = await getNodeRow(ctx, args.sourceNodeId);
      await enforceRateLimit(ctx, "generate", "generateFromCard", source.boardId);
      let { prompt, orientation, resultTitle, boardNodes } =
        await composeGeneration(
          ctx,
          source,
          args.instruction,
          args.orientation,
        );
      const instruction = args.instruction.trim();
      const db = ctx.db<typeof schema>();
      const ref = await referencePromptSuffix(ctx, args.reference, prompt);
      const style = await stylePromptSuffix(ctx, args.styleReference, args.styleRefWeight, ref.prompt);
      const finalPrompt = style.prompt + seedSuffix(args.seed);
      const media = await ctx.tool.generate_media(finalPrompt.slice(0, 3000), {
        orientation,
      });
      // Re-read after generation (fix 7): a source/board deleted
      // meanwhile must not leave an orphan card/edge/history.
      const freshSource = await getNodeRow(ctx, args.sourceNodeId).catch(() => null);
      if (!freshSource) {
        await discardBlob(ctx, media.blobKey);
        throw new Error("源卡片在生成期间被删除了，生成图已清理。");
      }
      try {
        await assertBoardExists(ctx, freshSource.boardId);
      } catch (e) {
        await discardBlob(ctx, media.blobKey);
        throw e;
      }
      boardNodes = await db.select().from(schema.nodes)
        .where(eq(schema.nodes.boardId, freshSource.boardId));
      if (boardNodes.length >= MAX_BOARD_NODES) {
        await discardBlob(ctx, media.blobKey);
        throw new Error(`这个项目已达 ${MAX_BOARD_NODES} 张卡上限，生成图未落卡。`);
      }
      // Land beside the source card, stepping down until the spot is free.
      const w = orientation === "landscape" ? 340 : 264;
      const h = orientation === "landscape" ? 260 : 330;
      const overlaps = (x: number, y: number) =>
        boardNodes.some(
          (n) =>
            n.kind !== "frame" &&
            x < n.x + n.w + 24 &&
            x + w + 24 > n.x &&
            y < n.y + n.h + 24 &&
            y + h + 24 > n.y,
        );
      // Nearest free spot around the source card (right first, then
      // spiralling out), so the result lands where the eye expects it.
      const candidates: { x: number; y: number; d: number }[] = [];
      for (let ring = 0; ring <= 8; ring++) {
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
            const cx = source.x + source.w + 56 + i * (w + 48);
            const cy = source.y + j * (h + 40);
            candidates.push({
              x: cx,
              y: cy,
              d: Math.hypot(cx - source.x, cy - source.y),
            });
          }
        }
      }
      candidates.sort((a, b) => a.d - b.d);
      const spot =
        candidates.find((c) => !overlaps(c.x, c.y)) ??
        candidates[candidates.length - 1] ?? {
          x: source.x + source.w + 56,
          y: source.y,
        };
      const x = spot.x;
      const y = spot.y;
      const zTop = boardNodes.reduce((m, n) => Math.max(m, n.z), 0) + 1;
      // Card + edge + history in ONE batch with pre-assigned
      // ids (fix 7); failure cleans the generated blob.
      const resultId = await nextNodeId(ctx);
      const edgeId = await nextEdgeId(ctx);
      const genId = await nextGenerationId(ctx);
      const now = new Date();
      const resultData = JSON.stringify(clampData({
        caption: `由「${freshSource.title || "卡片"}」生成${instruction ? `：${instruction}` : ""}${ref.referenceUsed ? "（参考图转文字描述）" : ""}${style.styleUsed ? `（风格描述强度 ${args.styleRefWeight}）` : ""}`,
        prompt: finalPrompt.slice(0, 3900),
        generatedFrom: String(freshSource.id),
        ...(seedValue(args.seed) ? { genSeed: seedValue(args.seed) } : {}),
        ...(ref.referenceUsed ? { referenceUsed: "1", referenceDesc: ref.referenceDesc.slice(0, 900) } : {}),
        ...(style.styleUsed ? { styleReferenceUsed: "1", styleRefWeight: String(args.styleRefWeight), styleDesc: style.styleDesc.slice(0, 600) } : {}),
      }));
      const result = {
        id: resultId, boardId: freshSource.boardId, kind: "image" as const,
        title: clampTitle(args.titleOverride?.trim() || resultTitle),
        x: clampCoord(Math.round(x)), y: clampCoord(Math.round(y)), w, h,
        z: zTop, color: "violet", data: resultData,
        imageBlobKey: media.blobKey, thumbBlobKey: null,
        createdAt: now, updatedAt: now,
      };
      try {
        await db.batch([
          db.insert(schema.nodes).values(result),
          db.insert(schema.edges).values({
            id: edgeId, boardId: freshSource.boardId,
            fromId: freshSource.id, toId: resultId, label: "生成结果",
          }),
          db.insert(schema.generations).values({
            id: genId, boardId: freshSource.boardId,
            sourceNodeId: freshSource.id, resultNodeId: resultId,
            instruction, prompt: finalPrompt.slice(0, 3000),
            orientation, imageBlobKey: media.blobKey,
          }),
        ]);
      } catch (e) {
        await discardBlob(ctx, media.blobKey);
        throw e;
      }
      await touchBoard(ctx, freshSource.boardId);
      await logActivity(
        ctx,
        freshSource.boardId,
        "AI 生成新图",
        `从「${freshSource.title || "卡片"}」生成「${resultTitle}」`,
      );
      ctx.invalidateQueries();
      await pruneRetention(ctx, "generations");
      return { node: await nodeToOut(ctx, result), generationId: genId, referenceUsed: ref.referenceUsed };
    },
  }),
  listGenerations: defineAction({
    description: "列出一张卡的 AI 生成历史（新到旧），可对比挑选（分页，含总数）。",
    request: z.object({
      nodeId: idSchema,
      limit: z.number().int().min(1).max(500).default(60),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      generations: z.array(z.object({
        id: z.number(), instruction: z.string(), prompt: z.string(),
        orientation: z.string(), imageUrl: z.string().nullable(),
        resultNodeId: z.number().nullable(), createdAt: z.string(),
      })),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.generations)
        .where(eq(schema.generations.sourceNodeId, args.nodeId))
        .orderBy(desc(schema.generations.createdAt), desc(schema.generations.id))
        .limit(args.limit ?? 60).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() }).from(schema.generations)
        .where(eq(schema.generations.sourceNodeId, args.nodeId));
      const urls = await resolveBlobUrls(ctx, rows.map((r) => r.imageBlobKey));
      return {
        total: totalRow?.n ?? rows.length,
        generations: rows.map((r) => ({
          id: r.id, instruction: r.instruction, prompt: r.prompt,
          orientation: r.orientation,
          imageUrl: urls.get(r.imageBlobKey) ?? null,
          resultNodeId: r.resultNodeId,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  generationStats: defineAction({
    description:
      "生成成本统计：按生成次数汇总今天/近7天/近30天、方向、近14天趋势与项目排行（不估算金额）。",
    request: z.object({
      tzOffsetMin: z.number().int().min(-720).max(840).default(480),
    }),
    response: z.object({
      total: z.number(),
      sampled: z.number(),
      truncated: z.boolean(),
      today: z.number(),
      last7Days: z.number(),
      last30Days: z.number(),
      byOrientation: z.array(
        z.object({ orientation: z.string(), count: z.number() }),
      ),
      byDay: z.array(z.object({ day: z.string(), count: z.number() })),
      byBoard: z.array(
        z.object({
          boardId: z.number(),
          boardName: z.string(),
          count: z.number(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.generations);
      const rows = await db
        .select({
          createdAt: schema.generations.createdAt,
          orientation: schema.generations.orientation,
          boardId: schema.generations.boardId,
          detachedBoardId: schema.generations.detachedBoardId,
        })
        .from(schema.generations)
        .orderBy(desc(schema.generations.createdAt), desc(schema.generations.id))
        .limit(10001);
      const truncated = rows.length > 10000;
      // Board names for the sampled rows only (review 142), not
      // a full boards table scan.
      const statBoardIds = [...new Set(rows.map((r) => r.boardId ?? r.detachedBoardId)
        .filter((id): id is number => id != null))];
      const boards = statBoardIds.length === 0 ? [] : await db
        .select({ id: schema.boards.id, name: schema.boards.name })
        .from(schema.boards)
        .where(inArray(schema.boards.id, statBoardIds));
      const boardNames: Record<number, string> = {};
      for (const b of boards) boardNames[b.id] = b.name;
      const stats = aggregateGenerationStats(
        rows.slice(0, 10000).map((r) => ({
          createdAtMs: r.createdAt.getTime(),
          orientation: r.orientation,
          // Detached rows (board in trash) group under their
          // origin board, shown as 已删除项目 (v1.6.32).
          boardId: r.boardId ?? r.detachedBoardId ?? 0,
        })),
        boardNames,
        Date.now(),
        args.tzOffsetMin,
      );
      return { total: totalRow?.n ?? 0, truncated, ...stats };
    },
  }),
  placeGeneration: defineAction({
    description: "把生成历史里的一张图重新放回画布成卡片。",
    request: z.object({
      generationId: idSchema,
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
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
        // Clamped (fix 3): a long stored prompt must not make
        // the card unrestorable from snapshot/trash.
        data: JSON.stringify(clampData({
          caption: gen.instruction ? `生成历史：${gen.instruction}` : "生成历史",
          prompt: gen.prompt,
        })),
        imageBlobKey: gen.imageBlobKey, thumbBlobKey: null,
        createdAt: now, updatedAt: now,
      };
      const sourceRow = gen.sourceNodeId != null
        ? await getNodeRow(ctx, gen.sourceNodeId).catch(() => null)
        : null;
      const statements: BatchItem<"sqlite">[] = [db.insert(schema.nodes).values(row)];
      if (sourceRow && sourceRow.boardId === genBoardId) {
        statements.push(db.insert(schema.edges).values({
          id: await nextEdgeId(ctx), boardId: genBoardId,
          fromId: sourceRow.id, toId: nodeId, label: "生成结果",
        }));
      }
      const [firstStmt, ...restStmts] = statements;
      if (firstStmt) await db.batch([firstStmt, ...restStmts]);
      await touchBoard(ctx, genBoardId);
      await logActivity(ctx, genBoardId, "生成图放回画布", `「${row.title}」`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  applyGeneration: defineAction({
    description: "把生成历史里的一张图设为某张卡的参考图。",
    request: z.object({
      generationId: idSchema,
      nodeId: idSchema,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [gen] = await db
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.id, args.generationId))
        .limit(1);
      if (!gen) throw new Error("这条生成记录不存在了。");
      const target = await getNodeRow(ctx, args.nodeId);
      const [applied] = await db.batch([
        db.update(schema.nodes)
          .set({
            imageBlobKey: gen.imageBlobKey,
            thumbBlobKey: null,
            updatedAt: new Date(Math.max(Date.now(), target.updatedAt.getTime() + 1)),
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
      ctx.invalidateQueries();
      return { ok: true };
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
      if (gone.length > 0 && gen) await logActivity(ctx, gen.boardId, "删除生成记录", gen.instruction.slice(0, 40) || "生成图");
      ctx.invalidateQueries();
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
      const freshSource = await getNodeRow(ctx, args.sourceNodeId).catch(() => null);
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
      ctx.invalidateQueries();
      return {
        generationId: gen?.id ?? 0,
        imageUrl: media.url,
        prompt,
      };
    },
  }),
};

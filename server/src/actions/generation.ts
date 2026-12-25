// Component engineering (v1.0.0): generation actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampCoord, clampData, clampTitle, parseDataStrict, referenceImageSchema } from "../core";
import { assertBoardExists, MAX_BOARD_NODES, nextEdgeId, nextGenerationId, nextNodeId, nodeOut, nodeToOut, getNodeRow, getNodeRowOrNull, composeGeneration, inheritedEdgeInserts, referencePromptSuffix, stylePromptSuffix, logActivity, recordOps, touchBoardStatement, enforceRateLimit, resolveBlobUrls, pruneRetention, discardBlob, batchWithBoardCapacity } from "../shared";
import { idSchema, instructionSchema, orientationSchema } from "../validation";
import { assembleGenerationStats } from "../generation-stats";

/** Seed reuse  v1.2.3): the hosted model takes no seed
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

/** #536 list rows carry thumbUrl (generation thumb first, then
 *  the result card's thumb) so 48px history rows stop decoding
 *  the full image; imageUrl stays the original for preview. */
async function generationThumbUrls(
  ctx: Parameters<typeof resolveBlobUrls>[0],
  rows: { thumbBlobKey: string | null; resultNodeId: number | null }[],
): Promise<Map<number, string | null>> {
  const db = ctx.db<typeof schema>();
  const needNode = rows.filter((r) => !r.thumbBlobKey && r.resultNodeId != null)
    .map((r) => r.resultNodeId as number);
  const nodeThumbs = new Map<number, string | null>();
  if (needNode.length > 0) {
    const nodes = await db.select({ id: schema.nodes.id, thumb: schema.nodes.thumbBlobKey })
      .from(schema.nodes).where(inArray(schema.nodes.id, [...new Set(needNode)]));
    for (const n of nodes) nodeThumbs.set(n.id, n.thumb);
  }
  const keyOf = (r: (typeof rows)[number]) =>
    r.thumbBlobKey ?? (r.resultNodeId != null ? nodeThumbs.get(r.resultNodeId) ?? null : null);
  const urls = await resolveBlobUrls(ctx, rows.map(keyOf));
  return new Map(rows.map((r, i) => [i, keyOf(r) ? urls.get(keyOf(r) as string) ?? null : null]));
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
    // Blob key + updatedAt (+ seed data) ride along so the
    // client patches its cache instead of refetching (151).
    response: z.object({
      imageUrl: z.string(),
      referenceUsed: z.boolean(),
      imageBlobKey: z.string(),
      updatedAt: z.string(),
      data: z.record(z.string(), z.string()).nullable(),
    }),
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
      const fresh = await getNodeRowOrNull(ctx, args.nodeId);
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
      const nextUpdatedAt = new Date(Math.max(Date.now(), fresh.updatedAt.getTime() + 1));
      const nextData = seedValue(args.seed)
        ? clampData({ ...(freshData ?? {}), genSeed: seedValue(args.seed) })
        : null;
      const results: unknown = await db.batch([
        db.update(schema.nodes).set({
          imageBlobKey: media.blobKey, thumbBlobKey: null,
          updatedAt: nextUpdatedAt,
          ...(nextData ? { data: JSON.stringify(nextData) } : {}),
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      await pruneRetention(ctx, "generations");
      return {
        imageUrl: media.url,
        referenceUsed: ref.referenceUsed,
        imageBlobKey: media.blobKey,
        updatedAt: nextUpdatedAt.toISOString(),
        data: nextData,
      };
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
    // The  edge rides along for the local patch (151).
    response: z.object({
      node: nodeOut, generationId: z.number(), referenceUsed: z.boolean(),
      edge: z.object({
        id: z.number(), fromId: z.number(), toId: z.number(), label: z.string(),
      }),
    }),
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
      const freshSource = await getNodeRowOrNull(ctx, args.sourceNodeId);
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
      // v1.7.15: prompt/subject upstreams inherit to the branch.
      const inherited = await inheritedEdgeInserts(ctx, freshSource.boardId, freshSource.id, resultId, edgeId + 1);
      try {
        await batchWithBoardCapacity(ctx, freshSource.boardId, 1, 1 + inherited.length, [
          db.insert(schema.nodes).values(result) as BatchItem<"sqlite">,
          db.insert(schema.edges).values({
            id: edgeId, boardId: freshSource.boardId,
            fromId: freshSource.id, toId: resultId, label: "生成结果",
          }),
          ...inherited as BatchItem<"sqlite">[],
          db.insert(schema.generations).values({
            id: genId, boardId: freshSource.boardId,
            sourceNodeId: freshSource.id, resultNodeId: resultId,
            instruction, prompt: finalPrompt.slice(0, 3000),
            orientation, imageBlobKey: media.blobKey,
          }),
          // Rev bump in the same batch (fix 267).
          touchBoardStatement(ctx, freshSource.boardId),
        ]);
      } catch (e) {
        await discardBlob(ctx, media.blobKey);
        throw e;
      }
      await logActivity(
        ctx,
        freshSource.boardId,
        "AI 生成新图",
        `从「${freshSource.title || "卡片"}」生成「${resultTitle}」`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["generations"], ["board-generations"], ["generation-stats"], ["activity"]] });
      await pruneRetention(ctx, "generations");
      return {
        node: await nodeToOut(ctx, result), generationId: genId,
        referenceUsed: ref.referenceUsed,
        edge: { id: edgeId, fromId: freshSource.id, toId: resultId, label: "生成结果" },
      };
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
        thumbUrl: z.string().nullable(),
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
      const thumbs = await generationThumbUrls(ctx, rows);
      return {
        total: totalRow?.n ?? rows.length,
        generations: rows.map((r, i) => ({
          id: r.id, instruction: r.instruction, prompt: r.prompt,
          orientation: r.orientation,
          imageUrl: urls.get(r.imageBlobKey) ?? null,
          thumbUrl: thumbs.get(i) ?? null,
          resultNodeId: r.resultNodeId,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),
  listBoardGenerations: defineAction({
    description: "List board-wide generation history (cross-card, newest first) for locate/restore.",
    request: z.object({
      boardId: idSchema,
      limit: z.number().int().min(1).max(500).default(60),
      offset: z.number().int().min(0).max(100000).default(0),
    }),
    response: z.object({
      generations: z.array(z.object({
        id: z.number(), instruction: z.string(), imageUrl: z.string().nullable(),
        thumbUrl: z.string().nullable(),
        sourceNodeId: z.number().nullable(), resultNodeId: z.number().nullable(),
        createdAt: z.string(),
      })),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.generations)
        .where(eq(schema.generations.boardId, args.boardId))
        .orderBy(desc(schema.generations.createdAt), desc(schema.generations.id))
        .limit(args.limit ?? 60).offset(args.offset ?? 0);
      const [totalRow] = await db.select({ n: count() })
        .from(schema.generations)
        .where(eq(schema.generations.boardId, args.boardId));
      const urls = await resolveBlobUrls(ctx, rows.map((r) => r.imageBlobKey));
      const thumbs = await generationThumbUrls(ctx, rows);
      return {
        total: totalRow?.n ?? rows.length,
        generations: rows.map((r, i) => ({
          id: r.id, instruction: r.instruction,
          imageUrl: urls.get(r.imageBlobKey) ?? null,
          thumbUrl: thumbs.get(i) ?? null,
          sourceNodeId: r.sourceNodeId, resultNodeId: r.resultNodeId,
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
      const nowMs = Date.now();
      const tzMs = args.tzOffsetMin * 60_000;
      const dayMs = 86_400_000;
      // Today window in the client's timezone (same boundary
      // generationDayKey uses).
      const todayStart = Math.floor((nowMs + tzMs) / dayMs) * dayMs - tzMs;
      // SQL GROUP BY over the sampled subquery (review14 #477):
      // semantics unchanged — newest 10000 rows, truncated
      // flagged — but no 10001-row haul into JS. Detached rows
      // group under their origin board (v1.6.32).
      const sampled = sql`(
        SELECT created_at, orientation,
               COALESCE(board_id, detached_board_id, 0) AS bid
        FROM generations
        ORDER BY created_at DESC, id DESC LIMIT 10000)`;
      const [totalRow] = await db
        .select({ n: count() })
        .from(schema.generations);
      const total = totalRow?.n ?? 0;
      const windows = await db.all(sql`
        SELECT COUNT(*) AS sampled,
          COALESCE(SUM(CASE WHEN created_at >= ${todayStart}
            AND created_at < ${todayStart + dayMs} THEN 1 ELSE 0 END), 0) AS today,
          COALESCE(SUM(CASE WHEN created_at > ${nowMs - 7 * dayMs}
            THEN 1 ELSE 0 END), 0) AS last7,
          COALESCE(SUM(CASE WHEN created_at > ${nowMs - 30 * dayMs}
            THEN 1 ELSE 0 END), 0) AS last30
        FROM ${sampled}`) as Record<string, unknown>[];
      const byOrientation = await db.all(sql`
        SELECT orientation, COUNT(*) AS n FROM ${sampled}
        GROUP BY orientation ORDER BY n DESC, orientation ASC`,
      ) as Record<string, unknown>[];
      const byDayRows = await db.all(sql`
        SELECT strftime('%Y-%m-%d', (created_at + ${tzMs}) / 1000,
                 'unixepoch') AS day, COUNT(*) AS n
        FROM ${sampled}
        WHERE created_at >= ${todayStart - 13 * dayMs}
        GROUP BY day`) as Record<string, unknown>[];
      const byBoardRows = await db.all(sql`
        SELECT bid, COUNT(*) AS n FROM ${sampled}
        GROUP BY bid ORDER BY n DESC, bid ASC LIMIT 5`,
      ) as Record<string, unknown>[];
      const statBoardIds = byBoardRows
        .map((r) => Number(r.bid)).filter((id) => id > 0);
      const boards = statBoardIds.length === 0 ? [] : await db
        .select({ id: schema.boards.id, name: schema.boards.name })
        .from(schema.boards)
        .where(inArray(schema.boards.id, statBoardIds));
      const boardNames: Record<number, string> = {};
      for (const b of boards) boardNames[b.id] = b.name;
      const w = windows[0] ?? {};
      const stats = assembleGenerationStats({
        sampled: Number(w.sampled ?? 0),
        today: Number(w.today ?? 0),
        last7Days: Number(w.last7 ?? 0),
        last30Days: Number(w.last30 ?? 0),
        byOrientation: byOrientation.map((r) => ({
          orientation: String(r.orientation), count: Number(r.n),
        })),
        dayCounts: new Map(byDayRows.map((r) =>
          [String(r.day), Number(r.n)] as const)),
        byBoard: byBoardRows.map((r) => ({
          boardId: Number(r.bid), count: Number(r.n),
        })),
      }, boardNames, nowMs, args.tzOffsetMin);
      return { total, truncated: total > 10000, ...stats };
    },
  }),
};

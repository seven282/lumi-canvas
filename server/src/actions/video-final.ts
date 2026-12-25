// Final-film backfill (split from video-gen.ts, v1.6.82):
// attachFinalFilm + getShotVideoUrl. Only shots with a real
// landed clip may claim verified; manifest reads back
// genVideoKey/genVideoUrl/duration per shot for verification.
import { defineAction, z } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampData, parseData } from "../core";
import { strictData } from "../video-state";
import {
  assertBoardExists, batchWithBoardCapacity,
  boardRevGuardStatement, deleteBlobIfUnreferenced, discardBlob,
  enforceRateLimit, getNodeRow, MAX_BOARD_NODES, logActivity,
  nextEdgeId, nextNodeId, touchBoardStatement,
} from "../shared";
import { idSchema } from "../validation";
import { decodeBase64Strict } from "../media-sniff";
import { assertOwner, VERIFIED } from "./video-gen";
import { FLOW_ROLE_LABEL } from "../node-flow";

export const videoFinalActions = {
  attachFinalFilm: defineAction({
    description:
      "把已生成验收的成片（MP4）回填画布：成片卡挂完整视频可在卡面播放；只有真正挂上逐镜片段（或已有片段）的镜头才标注已生成验收，无片段镜头不标；manifest 逐镜读回 genVideoKey/genVideoUrl/时长供核验。同一 importKey 重跑不重复建卡。",
    request: z.object({
      boardId: idSchema,
      importKey: z.string().regex(/^[A-Za-z0-9._-]{1,120}$/),
      title: z.string().trim().min(1).max(120),
      durationSec: z.number().min(1).max(600).default(12),
      note: z.string().max(2000).default(""),
      shotTitles: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
      shotClips: z.array(z.object({
        title: z.string().trim().min(1).max(120),
        videoBase64: z.string().min(16).max(28_000_000),
      })).max(50).default([]),
      videoBase64: z.string().min(16).max(28_000_000),
      // Optional landing spot (v1.7.19): caller places the new
      // card beside its keyframes without naming shots (which
      // would mark them timeline). Absent = right of shot row.
      x: z.number().min(-100000).max(100000).optional(),
      y: z.number().min(-100000).max(100000).optional(),
    }).refine(
      (v) => v.videoBase64.length +
        v.shotClips.reduce((n, c) => n + c.videoBase64.length, 0) <= 64_000_000,
      { message: "video:total-too-big" },
    ).refine(
      (v) => new Set(v.shotClips.map((c) => c.title)).size === v.shotClips.length &&
        v.shotClips.every((c) => v.shotTitles.includes(c.title)),
      { message: "video:clip-title-mismatch" },
    ),
    response: z.object({
      finalNodeId: z.number(),
      created: z.boolean(),
      markedShots: z.number(),
      videoUrl: z.string(),
      // Verifiable manifest (v1.6.67): what actually landed.
      manifest: z.object({
        final: z.object({
          nodeId: z.number(), title: z.string(),
          attached: z.boolean(), genVideoKey: z.string(),
          genVideoUrl: z.string(), durationSec: z.number(),
        }),
        shots: z.array(z.object({
          nodeId: z.number(), title: z.string(),
          clipAttached: z.boolean(), verified: z.boolean(),
          genVideoKey: z.string(), genVideoUrl: z.string(),
          durationSec: z.number(),
        })),
      }),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      await assertBoardExists(ctx, args.boardId);
      await enforceRateLimit(ctx, "upload", "attachFinalFilm", args.boardId);
      const bytes = decodeBase64Strict(args.videoBase64);
      // MP4 magic: size(4) + "ftyp" — a renamed file never lands.
      const isMp4 = bytes != null && bytes.byteLength > 12 &&
        String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
      if (!bytes || !isMp4) throw new Error("video:bad-mp4");
      if (bytes.byteLength > 20 * 1024 * 1024)
        throw new Error("video:too-big");
      const db = ctx.db<typeof schema>();
      const [board] = await db.select({ rev: schema.boards.rev })
        .from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
      if (!board) throw new Error("video:board-gone");
      const rows = await db.select().from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const existingMatches = rows.filter(
        (r) => parseData(r.data).importKey === args.importKey,
      );
      if (existingMatches.length > 1)
        throw new Error("video:duplicate-import");
      const existing = existingMatches[0];
      const existingData = existing ? strictData(existing) : {};
      if (new Set(args.shotTitles).size !== args.shotTitles.length)
        throw new Error("video:duplicate-shot");
      const shots = args.shotTitles.map((title) => {
        const matches = rows.filter(
          (r) => r.title === title && r.kind === "shot",
        );
        if (matches.length > 1)
          throw new Error(`video:duplicate-shot:${title}`);
        const shot = matches[0];
        if (!shot) throw new Error(`video:shot-missing:${title}`);
        const d = strictData(shot);
        if (d.shotRole === "reference" || d.shotRole === "cover" ||
            d.importKey === "lumi-weekend-shot" ||
            title.includes("分镜参考"))
          throw new Error(`video:shot-not-timeline:${title}`);
        return shot;
      });
      // Validate every clip before any put: a bad clip must
      // not overwrite the film the existing card still plays.
      const clipBytesList = args.shotClips.map((clip) => {
        const clipBytes = decodeBase64Strict(clip.videoBase64);
        const clipMp4 = clipBytes != null && clipBytes.byteLength > 12 &&
          String.fromCharCode(...clipBytes.slice(4, 8)) === "ftyp";
        if (!clipBytes || !clipMp4) throw new Error("video:bad-mp4");
        if (clipBytes.byteLength > 20 * 1024 * 1024)
          throw new Error("video:too-big");
        return clipBytes;
      });
      const now = new Date();
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const key = `gen-video/final-${args.boardId}-${args.importKey}-${stamp}.mp4`;
      const shotData = new Map(shots.map((shot) => [shot.id, strictData(shot)]));
      const oldKeys = [
        existingData.genVideoKey,
        ...shots.map((shot) => shotData.get(shot.id)?.genVideoKey),
      ].filter((k): k is string => Boolean(k));
      // #527 capacity: creating the final-film card respects the
      // whole-board cap like every other create path.
      if (!existing && rows.length >= MAX_BOARD_NODES) throw new Error("video:board-full");
      const newKeys = [key];
      const clipKeys = new Map<string, string>();
      try {
        await ctx.blobs.put(key, bytes, { contentType: "video/mp4" });
        for (const [i, clip] of args.shotClips.entries()) {
          const clipKey = `gen-video/${args.boardId}-${args.importKey}-shot${i + 1}-${stamp}.mp4`;
          newKeys.push(clipKey);
          await ctx.blobs.put(clipKey, clipBytesList[i]!, { contentType: "video/mp4" });
          clipKeys.set(clip.title, clipKey);
        }
      } catch (err) {
        // #527 puts were outside the cleanup try: a failed clip
        // put orphaned the final film blob.
        for (const k of newKeys) await discardBlob(ctx, k);
        throw err;
      }
      const finalId = existing?.id ?? (await nextNodeId(ctx));
      const statements: BatchItem<"sqlite">[] = [];
      try {
        const finalData = clampData({
          ...existingData,
          importKey: args.importKey,
          finalFilm: "1",
          shotRole: "final",
          genError: "",
          genUpdatedAt: now.toISOString(),
          duration: String(args.durationSec),
          genVideoKey: key,
          genVideoProvider: "agent",
          genVideoAt: now.toISOString(),
          genStatus: VERIFIED,
          note: args.note,
        });
        if (existing) {
          statements.push(db.update(schema.nodes).set({
            title: args.title, data: JSON.stringify(finalData), updatedAt: now,
          }).where(eq(schema.nodes.id, existing.id)) as BatchItem<"sqlite">);
        } else {
          // Land right of the shot row, tops aligned, never covering it.
          const anchor = shots[0];
          const x = args.x ?? (shots.length
            ? Math.max(...shots.map((s) => s.x + s.w)) + 48 : 0);
          const y = args.y ?? (anchor ? anchor.y : 0);
          const z = rows.reduce((m, r) => Math.max(m, r.z), 0) + 1;
          statements.push(db.insert(schema.nodes).values({
            id: finalId, boardId: args.boardId, kind: "shot",
            title: args.title, x, y, w: 320, h: 560, z,
            color: "orange", data: JSON.stringify(finalData),
          }) as BatchItem<"sqlite">);
        }
        shots.forEach((shot, i) => {
          const data = shotData.get(shot.id) ?? {};
          const clipKey = clipKeys.get(shot.title);
          // v1.6.82: no clip landed (and none already on the
          // card) = never verified over a poster image; a
          // stale verified stamp from that bug is cleared.
          const verified = Boolean(clipKey || data.genVideoKey);
          statements.push(db.update(schema.nodes).set({
            data: JSON.stringify(clampData({
              ...data,
              seq: data.seq || String(i + 1),
              shotRole: "timeline",
              genStatus: verified ? VERIFIED
                : data.genStatus === VERIFIED ? "" : data.genStatus ?? "",
              genError: "",
              genUpdatedAt: now.toISOString(),
              genFinalFilm: args.title,
              ...(clipKey ? {
                genVideoKey: clipKey,
                genVideoProvider: "agent",
                genVideoAt: now.toISOString(),
              } : {}),
              // Accepted-film joins dissolve+zoom 0.45s
              // (v1.6.62 ; a stale hard-cut or
              // directional-wipe note must not bypass it.
              trans: i < shots.length - 1 ? "叠化" : data.trans ?? "",
              transition: i < shots.length - 1
                ? "硬切·动作匹配（默认）"
                : data.transition ?? "",
              pipTransition: i < shots.length - 1
                ? "none"
                : data.pipTransition ?? "",
              visualAnchor: data.visualAnchor || "主体居中，头顶留白与相邻镜一致",
              cutPoint: data.cutPoint || "动作落点切",
            })),
            updatedAt: now,
          }).where(eq(schema.nodes.id, shot.id)) as BatchItem<"sqlite">);
        });
        // Node separation (v1.7.15): clips auto-link to the
        // final film, idempotent on re-attach.
        const existingEdges = await db.select().from(schema.edges)
          .where(eq(schema.edges.boardId, args.boardId));
        const linkedPairs = new Set(
          existingEdges.map((e) => `${e.fromId}->${e.toId}`),
        );
        let nextEdge = await nextEdgeId(ctx);
        let newEdges = 0;
        for (const shot of shots) {
          if (linkedPairs.has(`${shot.id}->${finalId}`)) continue;
          statements.push(db.insert(schema.edges).values({
            id: nextEdge++, boardId: args.boardId,
            fromId: shot.id, toId: finalId, label: FLOW_ROLE_LABEL.final,
          }) as BatchItem<"sqlite">);
          newEdges++;
        }
        statements.push(touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">);
        statements.unshift(boardRevGuardStatement(
          ctx, args.boardId, board.rev,
        ) as BatchItem<"sqlite">);
        // #527 insert path rides the atomic capacity guard.
        await batchWithBoardCapacity(
          ctx, args.boardId, existing ? 0 : 1, newEdges, statements);
      } catch (err) {
        for (const k of newKeys) await discardBlob(ctx, k);
        throw err;
      }
      // Batch landed: reclaim superseded film/clip blobs.
      for (const k of oldKeys)
        if (!newKeys.includes(k)) await deleteBlobIfUnreferenced(ctx, k);
      // Read back what actually landed, per shot: key + a
      // resolvable URL + persisted duration. A shot only counts
      // verified when all three check out (v1.6.82).
      const landed = await db.select().from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const landedById = new Map(landed.map((r) => [r.id, r]));
      const urlOf = async (k: string) =>
        k ? await ctx.blobs.getUrl(k).catch(() => "") : "";
      const durOf = (d: Record<string, string>) =>
        Number.parseFloat(d.duration ?? "") || 0;
      const finalRow = landedById.get(finalId);
      const finalKey = finalRow ? strictData(finalRow).genVideoKey ?? "" : "";
      const manifestShots = await Promise.all(shots.map(async (shot) => {
        const row = landedById.get(shot.id);
        const d = row ? strictData(row) : {};
        const genVideoKey = d.genVideoKey ?? "";
        const genVideoUrl = await urlOf(genVideoKey);
        return {
          nodeId: shot.id, title: shot.title,
          clipAttached: clipKeys.has(shot.title),
          verified: Boolean(genVideoKey && genVideoUrl) &&
            d.genStatus === VERIFIED,
          genVideoKey, genVideoUrl, durationSec: durOf(d),
        };
      }));
      const verifiedCount = manifestShots.filter((s) => s.verified).length;
      await logActivity(ctx, args.boardId, "final-film",
        `${args.title} · ${verifiedCount}/${shots.length} shots ${VERIFIED}`);
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      return {
        finalNodeId: finalId,
        created: !existing,
        markedShots: verifiedCount,
        videoUrl: await urlOf(finalKey || key),
        manifest: {
          final: {
            nodeId: finalId, title: args.title,
            attached: Boolean(finalKey), genVideoKey: finalKey,
            genVideoUrl: await urlOf(finalKey),
            durationSec: args.durationSec,
          },
          shots: manifestShots,
        },
      };
    },
  }),
  getShotVideoUrl: defineAction({
    description:
      "取镜头卡已生成的视频地址（图生视频成片），没有则返回空；卡面播放用它优先于图片动画。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ url: z.string() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      const data = strictData(node);
      if (!data.genVideoKey?.startsWith("gen-video/")) return { url: "" };
      return { url: await ctx.blobs.getUrl(data.genVideoKey).catch(() => "") };
    },
  }),
};

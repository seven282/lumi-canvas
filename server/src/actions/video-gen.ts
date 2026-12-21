// BYOK per-shot image-to-video (v1.6.58): start one shot's
// generation against the owner's video model (first frame +
// subject reference images ride in the vendor request, see
// video-byok.ts), poll it, and on success download the clip
// into blobs and stamp it on the shot card (genVideoKey) so
// the timeline merge prefers the real clip over the image
// animation fallback. Owner-only like every BYOK surface;
// the key never leaves the server. Images arrive as base64
// from the client (blobs have no server-side byte read) and
// are magic-byte checked before they are forwarded.
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "../schema";
import { clampData, parseData, parseDataStrict } from "../core";
import {
  assertBoardExists,
  casUpdateNodeAndTouchBoard,
  deleteBlobIfUnreferenced,
  discardBlob,
  enforceRateLimit,
  getNodeRow,
  logActivity,
  nextNodeId,
  touchBoardStatement,
} from "../shared";
import type { BatchItem } from "drizzle-orm/batch";
import { idSchema } from "../validation";
import { decodeBase64Strict, sniffImageMime } from "../media-sniff";
import { isOwnerViewer } from "../viewer-guard";
import { byokPrivileged, byokResolveFn } from "../byok-resolve";
import {
  VIDEO_ADAPTERS,
  callVideoVendor,
  downloadVideo,
  isVideoProvider,
  type VideoImage,
} from "../video-byok";

const VERIFIED = "已生成验收";
function assertOwner(ctx: Ctx) {
  if (!isOwnerViewer(ctx))
    throw new Error("video:owner-only");
}

const imageIn = z.object({
  base64: z.string().min(16).max(6_000_000),
  mime: z.string().max(40),
});

/** Magic-byte check: the declared mime is never trusted. */
function checkedImage(img: { base64: string; mime: string }): VideoImage {
  const bytes = decodeBase64Strict(img.base64);
  const mime = bytes ? sniffImageMime(bytes) : null;
  if (!bytes || !mime || mime === "image/gif")
    throw new Error("video:bad-image");
  return { base64: img.base64.replace(/\s+/g, ""), mime };
}

async function videoConfig(ctx: Ctx, modelId: number) {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.aiModels)
    .where(eq(schema.aiModels.id, modelId));
  if (!row) throw new Error("video:model-gone");
  if (!isVideoProvider(row.provider))
    throw new Error("video:not-video-model");
  if (!row.apiKey)
    throw new Error("video:no-key");
  return {
    row,
    config: { baseUrl: row.baseUrl, model: row.model, apiKey: row.apiKey },
    adapter: VIDEO_ADAPTERS[row.provider]!,
  };
}

export const videoGenActions = {
  startShotVideo: defineAction({
    privileged: byokPrivileged,
    description:
      "用所有者自己的视频模型（BYOK：可灵/Seedance/Vidu/通义万相/海螺/Veo/自定义）为单个镜头启动图生视频：请求带首帧图、主体参考图（定妆图）、提示词、负面词与时长，返回任务 ID 供轮询。",
    request: z.object({
      modelId: idSchema,
      nodeId: idSchema,
      prompt: z.string().trim().min(1).max(4000),
      negative: z.string().max(1000).default(""),
      durationSec: z.number().min(1).max(30).default(5),
      subjectText: z.string().max(1000).default(""),
      firstFrame: imageIn,
      lastFrame: imageIn.nullable().default(null),
      refs: z.array(imageIn).max(3).default([]),
    }),
    response: z.object({
      taskId: z.string(),
      provider: z.string(),
      supportsRefs: z.boolean(),
      note: z.string(),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      await enforceRateLimit(ctx, "generate", "startShotVideo", null);
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "shot")
        throw new Error("video:not-shot");
      const { row, config, adapter } = await videoConfig(ctx, args.modelId);
      const input = {
        prompt: args.prompt,
        negative: args.negative,
        durationSec: args.durationSec,
        subjectText: args.subjectText,
        firstFrame: checkedImage(args.firstFrame),
        lastFrame: args.lastFrame ? checkedImage(args.lastFrame) : null,
        refs: args.refs.map(checkedImage),
      };
      const request = await adapter.create(config, input);
      const payload = await callVideoVendor(config, request, {
        resolveFn: byokResolveFn(ctx),
      });
      const rawTaskId = adapter.parseCreate(payload);
      // Kling polls on the endpoint that created the task.
      const taskId =
        row.provider === "kling" && input.refs.length > 0
          ? `multi:${rawTaskId}`
          : rawTaskId;
      await logActivity(
        ctx,
        node.boardId,
        "图生视频",
        `「${node.title || "镜头"}」已提交 ${row.name} 逐镜生成（首帧${input.refs.length ? ` + ${input.refs.length} 张主体参考图` : ""}）`,
      );
      return {
        taskId,
        provider: row.provider,
        supportsRefs: adapter.supportsRefs,
        note: adapter.supportsRefs
          ? ""
          : "video:no-refs-note",
      };
    },
  }),
  pollShotVideo: defineAction({
    privileged: byokPrivileged,
    description:
      "轮询单个镜头的图生视频任务；成功时把成片下载进画布存储并记到镜头卡上（合并导出成片优先用它），失败只影响这一镜，可单独重出。",
    request: z.object({
      modelId: idSchema,
      nodeId: idSchema,
      taskId: z.string().min(1).max(300),
    }),
    response: z.object({
      status: z.enum(["running", "succeeded", "failed"]),
      error: z.string(),
      videoUrl: z.string(),
    }),
    async handler(ctx, args) {
      assertOwner(ctx);
      await enforceRateLimit(ctx, "ai", "pollShotVideo", null);
      const node = await getNodeRow(ctx, args.nodeId);
      const data = parseDataStrict(node.data) ?? {};
      // Repeat poll after success: already downloaded + stamped.
      if (data.genVideoTaskId === args.taskId && data.genVideoKey) {
        return {
          status: "succeeded" as const,
          error: "",
          videoUrl: await ctx.blobs.getUrl(data.genVideoKey),
        };
      }
      const { row, config, adapter } = await videoConfig(ctx, args.modelId);
      const multi = args.taskId.startsWith("multi:");
      const rawTaskId = multi ? args.taskId.slice(6) : args.taskId;
      const resolveFn = byokResolveFn(ctx);
      const payload = await callVideoVendor(
        config,
        await adapter.poll(config, rawTaskId, multi),
        { resolveFn },
      );
      const poll = adapter.parsePoll(payload);
      if (poll.status === "running")
        return { status: "running" as const, error: "", videoUrl: "" };
      if (poll.status === "failed")
        return { status: "failed" as const, error: poll.error, videoUrl: "" };
      let videoUrl =
        poll.status === "succeeded" ? poll.videoUrl : "";
      if (poll.status === "succeeded-file") {
        if (!adapter.resolveFile || !adapter.parseFile)
          return {
            status: "failed" as const,
            error: "video:no-download-channel",
            videoUrl: "",
          };
        const filePayload = await callVideoVendor(
          config,
          await adapter.resolveFile(config, poll.fileId),
          { resolveFn },
        );
        videoUrl = adapter.parseFile(filePayload);
      }
      const clip = await downloadVideo(videoUrl, {
        headers: adapter.downloadHeaders?.(config),
        resolveFn,
      });
      const ext = clip.contentType === "video/webm" ? "webm" : "mp4";
      const key = `gen-video/${node.id}-${Date.now()}.${ext}`;
      await ctx.blobs.put(key, clip.bytes, { contentType: clip.contentType });
      const fresh = await getNodeRow(ctx, args.nodeId);
      const freshData = parseDataStrict(fresh.data) ?? {};
      try {
        await casUpdateNodeAndTouchBoard(ctx, fresh, {
        data: JSON.stringify(
          clampData({
            ...freshData,
            genVideoKey: key,
            genVideoTaskId: args.taskId,
            genVideoProvider: row.provider,
            genVideoAt: new Date().toISOString(),
          }),
        ),
        });
      } catch (err) {
        // CAS lost / node gone: the new clip must not orphan.
        await discardBlob(ctx, key);
        throw err;
      }
      if (freshData.genVideoKey && freshData.genVideoKey !== key)
        await deleteBlobIfUnreferenced(ctx, freshData.genVideoKey);
      await logActivity(
        ctx,
        node.boardId,
        "图生视频完成",
        `「${node.title || "镜头"}」成片已回画布，合并导出成片会优先用它`,
      );
      return {
        status: "succeeded" as const,
        error: "",
        videoUrl: await ctx.blobs.getUrl(key),
      };
    },
  }),
  attachFinalFilm: defineAction({
    description:
      "把已生成验收的成片（MP4）回填画布：成片卡挂完整视频可在卡面播放（不进时间线逐镜队列，避免重复计时长），逐镜镜头卡标注已生成验收并按顺序定镜号；同一 importKey 重跑不重复建卡、不覆盖镜头原字段。",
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
      const rows = await db.select().from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const existing = rows.find(
        (r) => parseData(r.data).importKey === args.importKey,
      );
      const shots = args.shotTitles.map((title) => {
        const shot = rows.find((r) => r.title === title && r.kind === "shot");
        if (!shot) throw new Error(`video:shot-missing:${title}`);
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
      const oldKeys = [
        existing ? parseData(existing.data).genVideoKey : undefined,
        ...shots.map((shot) => parseData(shot.data).genVideoKey),
      ].filter((k): k is string => Boolean(k));
      const newKeys = [key];
      await ctx.blobs.put(key, bytes, { contentType: "video/mp4" });
      const clipKeys = new Map<string, string>();
      for (const [i, clip] of args.shotClips.entries()) {
        const clipKey = `gen-video/${args.boardId}-${args.importKey}-shot${i + 1}-${stamp}.mp4`;
        await ctx.blobs.put(clipKey, clipBytesList[i]!, { contentType: "video/mp4" });
        clipKeys.set(clip.title, clipKey);
        newKeys.push(clipKey);
      }
      const finalId = existing?.id ?? (await nextNodeId(ctx));
      const statements: BatchItem<"sqlite">[] = [];
      try {
        const finalData = clampData({
          ...(existing ? parseData(existing.data) : {}),
          importKey: args.importKey,
          finalFilm: "1",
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
          const x = shots.length
            ? Math.max(...shots.map((s) => s.x + s.w)) + 48 : 0;
          const y = anchor ? anchor.y : 0;
          const z = rows.reduce((m, r) => Math.max(m, r.z), 0) + 1;
          statements.push(db.insert(schema.nodes).values({
            id: finalId, boardId: args.boardId, kind: "shot",
            title: args.title, x, y, w: 320, h: 560, z,
            color: "orange", data: JSON.stringify(finalData),
          }) as BatchItem<"sqlite">);
        }
        shots.forEach((shot, i) => {
          const data = parseData(shot.data);
          const clipKey = clipKeys.get(shot.title);
          statements.push(db.update(schema.nodes).set({
            data: JSON.stringify(clampData({
              ...data,
              seq: data.seq || String(i + 1),
              genStatus: VERIFIED,
              genFinalFilm: args.title,
              ...(clipKey ? {
                genVideoKey: clipKey,
                genVideoProvider: "agent",
                genVideoAt: now.toISOString(),
              } : {}),
              // Accepted-film joins dissolve+zoom 0.25s
              // (v1.6.62 去翻页感）; a stale hard-cut or
              // directional-wipe note must not bypass it.
              trans: i < shots.length - 1 ? "叠化" : data.trans ?? "",
              transition: i < shots.length - 1
                ? "叠化+缩放（0.25秒）"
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
        statements.push(touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">);
        const [first, ...rest] = statements;
        if (first) await db.batch([first, ...rest]);
      } catch (err) {
        for (const k of newKeys) await discardBlob(ctx, k);
        throw err;
      }
      // Batch landed: reclaim superseded film/clip blobs.
      for (const k of oldKeys)
        if (!newKeys.includes(k)) await deleteBlobIfUnreferenced(ctx, k);
      await logActivity(ctx, args.boardId, "final-film", `${args.title} · ${shots.length} shots ${VERIFIED}`);
      ctx.invalidateQueries();
      return {
        finalNodeId: finalId,
        created: !existing,
        markedShots: shots.length,
        videoUrl: await ctx.blobs.getUrl(key),
      };
    },
  }),
  getShotVideoUrl: defineAction({
    description:
      "取镜头卡已生成的视频地址（图生视频成片），没有则返回空；合并导出成片用它优先于图片动画。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ url: z.string() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      const data = parseDataStrict(node.data) ?? {};
      if (!data.genVideoKey?.startsWith("gen-video/")) return { url: "" };
      return { url: await ctx.blobs.getUrl(data.genVideoKey).catch(() => "") };
    },
  }),
};

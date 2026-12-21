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
import { clampData, parseDataStrict } from "../core";
import {
  casUpdateNodeAndTouchBoard,
  enforceRateLimit,
  getNodeRow,
  logActivity,
} from "../shared";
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
  getShotVideoUrl: defineAction({
    description:
      "取镜头卡已生成的视频地址（图生视频成片），没有则返回空；合并导出成片用它优先于图片动画。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({ url: z.string() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      const data = parseDataStrict(node.data) ?? {};
      if (!data.genVideoKey) return { url: "" };
      return { url: await ctx.blobs.getUrl(data.genVideoKey).catch(() => "") };
    },
  }),
};

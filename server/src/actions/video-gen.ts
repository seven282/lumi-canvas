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
import { clampData } from "../core";
import { stampGenState, strictData } from "../video-state";
import {
  casUpdateNodeAndTouchBoard, deleteBlobIfUnreferenced,
  discardBlob, enforceRateLimit, getNodeRow, logActivity,
} from "../shared";
import { idSchema } from "../validation";
import { decodeBase64Strict, sniffImageMime } from "../media-sniff";
import { isOwnerViewer } from "../viewer-guard";
import { byokPrivileged, byokResolveFn } from "../byok-resolve";
import { resolveProviderBaseUrl } from "../provider-presets";
import {
  VIDEO_ADAPTERS,
  callVideoVendor,
  downloadVideo,
  isVideoProvider,
  type VideoImage,
} from "../video-byok";

export const VERIFIED = "已生成验收"; const GEN_RUNNING = "生成中"; const GEN_FAILED = "生成失败"; const GEN_DONE = "已生成";
export function assertOwner(ctx: Ctx) {
  if (!isOwnerViewer(ctx))
    throw new Error("video:owner-only");
}

/** Persist generation state on the shot card (v1.6.67);
 *  fields are server-owned (core.ts) against forgery. */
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
    config: {
      baseUrl: resolveProviderBaseUrl(row.provider, row.baseUrl),
      model: row.model, apiKey: row.apiKey,
    },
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
      idempotencyKey: z.string().regex(/^[A-Za-z0-9._-]{8,120}$/).optional(),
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
      // Review #427: reserve the paid submission BEFORE calling
      // the vendor. The placeholder CAS lands on the version we
      // read, so concurrent duplicate clicks cannot both create
      // paid tasks; a retry with the same key either returns the
      // recorded task or reports submit-unknown instead of
      // paying twice when the vendor response was lost.
      const idempotencyKey = args.idempotencyKey ?? crypto.randomUUID();
      const existingData = strictData(node);
      if (existingData.genIdempotencyKey === idempotencyKey) {
        if (existingData.genTaskId) {
          return {
            taskId: existingData.genTaskId,
            provider: existingData.genVideoProvider || row.provider,
            supportsRefs: adapter.supportsRefs,
            note: "",
          };
        }
        throw new Error("video:submit-unknown");
      }
      await casUpdateNodeAndTouchBoard(ctx, node, {
        data: JSON.stringify(clampData({
          ...existingData,
          genStatus: GEN_RUNNING,
          genTaskId: "",
          genError: "",
          genIdempotencyKey: idempotencyKey,
          genVideoProvider: row.provider,
          genUpdatedAt: new Date().toISOString(),
        })),
      });
      let taskId = "";
      let submitUnknown = false;
      try {
        const request = await adapter.create(config, input);
        let payload: unknown;
        try {
          payload = await callVideoVendor(config, request, {
            resolveFn: byokResolveFn(ctx),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "";
          // Timeout / unreachable may mean the vendor accepted
          // the paid task but the response never arrived.
          submitUnknown =
            message === "video:timeout" || message === "video:unreachable";
          throw err;
        }
        let rawTaskId: string;
        try {
          rawTaskId = adapter.parseCreate(payload);
        } catch (err) {
          submitUnknown = true;
          throw err;
        }
        taskId =
          row.provider === "kling" && input.refs.length > 0
            ? `multi:${rawTaskId}`
            : rawTaskId;
      } catch (err) {
        const message = err instanceof Error ? err.message : "video:gen-failed";
        await stampGenState(ctx, node.id, {
          genStatus: submitUnknown ? GEN_RUNNING : GEN_FAILED,
          genTaskId: "",
          genError: submitUnknown ? "video:submit-unknown" : message.slice(0, 300),
          genIdempotencyKey: submitUnknown ? idempotencyKey : "",
        }).catch(() => undefined);
        throw submitUnknown ? new Error("video:submit-unknown") : err;
      }
      await stampGenState(ctx, node.id, { genStatus: GEN_RUNNING,
        genTaskId: taskId, genVideoTaskId: taskId, genError: "",
        genIdempotencyKey: idempotencyKey,
        genVideoProvider: row.provider });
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
      "轮询单个镜头的图生视频任务；成功时把成片下载进画布存储并记到镜头卡上（卡面播放优先用它），失败只影响这一镜，可单独重出。",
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
      const data = strictData(node);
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
      if (poll.status === "running") {
        if (data.genStatus !== GEN_RUNNING || data.genTaskId !== args.taskId)
          await stampGenState(ctx, node.id,
            { genStatus: GEN_RUNNING, genTaskId: args.taskId, genError: "" });
        return { status: "running" as const, error: "", videoUrl: "" };
      }
      if (poll.status === "failed") {
        await stampGenState(ctx, node.id, { genStatus: GEN_FAILED,
          genTaskId: args.taskId, genError: poll.error.slice(0, 300) });
        return { status: "failed" as const, error: poll.error, videoUrl: "" };
      }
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
        // #584: first hop must be the configured vendor origin or
        // Veo's official host before the key header is attached.
        allowedOrigins: [
          ...(() => { try { return [new URL(config.baseUrl).origin]; }
            catch { return []; } })(),
          "https://generativelanguage.googleapis.com",
        ],
        resolveFn,
      });
      const ext = clip.contentType === "video/webm" ? "webm" : "mp4";
      const key = `gen-video/${node.id}-${Date.now()}.${ext}`;
      const fresh = await getNodeRow(ctx, args.nodeId);
      const freshData = strictData(fresh);
      await ctx.blobs.put(key, clip.bytes, { contentType: clip.contentType });
      try {
        await casUpdateNodeAndTouchBoard(ctx, fresh, {
        data: JSON.stringify(
          clampData({
            ...freshData,
            genVideoKey: key,
            genVideoTaskId: args.taskId,
            genTaskId: args.taskId, genStatus: GEN_DONE, genError: "",
            genUpdatedAt: new Date().toISOString(),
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
      await logActivity(
        ctx,
        node.boardId,
        "图生视频完成",
        `「${node.title || "镜头"}」成片已回画布，卡面可直接播放下载`,
      );
      return {
        status: "succeeded" as const,
        error: "",
        videoUrl: await ctx.blobs.getUrl(key),
      };
    },
  }),};

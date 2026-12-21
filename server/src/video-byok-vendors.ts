// Vendor adapters for the BYOK image-to-video layer: each
// vendor's native request shape (first frame + subject
// reference images where the vendor accepts them) and poll
// response parser. Pure builders/parsers, mock-tested in
// tests/video-byok-1658.test.ts. Transport, guards and the
// registry live in video-byok.ts (helpers in -core). Failure strings are
// "video:<code>" for the client to map (server copy ratchet);
// raw vendor messages pass through untouched.
import { ByokError } from "./ai-byok";
import {
  base,
  bearer,
  clampInt,
  dataUrl,
  foldNegative,
  foldSubject,
  jsonHeaders,
  klingAuth,
  rec,
  snap,
  str,
  taskIdOrThrow,
  type VideoAdapter,
  type VideoImage,
} from "./video-byok-core";

export const kling: VideoAdapter = {
  key: "kling",
  supportsRefs: true,
  async create(config, input) {
    const auth = await klingAuth(config);
    const duration = String(snap(input.durationSec, [5, 10]));
    // Subject refs ride the multi-image endpoint; a lone first
    // frame (+ optional tail) uses image2video.
    if (input.refs.length > 0) {
      return {
        url: `${base(config)}/v1/videos/multi-image2video`,
        method: "POST",
        headers: jsonHeaders(auth),
        body: JSON.stringify({
          model_name: config.model.trim(),
          image_list: [input.firstFrame, ...input.refs].map((img) => ({
            image: img.base64,
          })),
          prompt: input.prompt,
          negative_prompt: input.negative,
          duration,
          mode: "std",
        }),
      };
    }
    return {
      url: `${base(config)}/v1/videos/image2video`,
      method: "POST",
      headers: jsonHeaders(auth),
      body: JSON.stringify({
        model_name: config.model.trim(),
        image: input.firstFrame.base64,
        ...(input.lastFrame ? { image_tail: input.lastFrame.base64 } : {}),
        prompt: input.prompt,
        negative_prompt: input.negative,
        duration,
        mode: "std",
      }),
    };
  },
  parseCreate: (payload) =>
    taskIdOrThrow(str(rec(rec(payload).data).task_id), payload),
  async poll(config, taskId, multi) {
    const kind = multi ? "multi-image2video" : "image2video";
    return {
      url: `${base(config)}/v1/videos/${kind}/${encodeURIComponent(taskId)}`,
      method: "GET",
      headers: { Authorization: await klingAuth(config) },
    };
  },
  parsePoll(payload) {
    const data = rec(rec(payload).data);
    const status = str(data.task_status);
    if (status === "succeed") {
      const videos = rec(data.task_result).videos;
      const url = Array.isArray(videos) ? str(rec(videos[0]).url) : "";
      return url
        ? { status: "succeeded", videoUrl: url }
        : { status: "failed", error: "video:no-video-url" };
    }
    if (status === "failed")
      return {
        status: "failed",
        error: str(data.task_status_msg) || "video:gen-failed",
      };
    return { status: "running" };
  },
};

export const seedance: VideoAdapter = {
  key: "seedance",
  supportsRefs: true,
  async create(config, input) {
    // Ark scenarios are mutually exclusive: first/last frame OR
    // reference images. With subject refs, every image rides as
    // reference_image and the prompt pins the first as the
    // opening frame; without refs, strict first/last frame.
    const content: Record<string, unknown>[] = [
      {
        type: "text",
        text:
          input.refs.length > 0
            ? `以第一张图为首帧画面，主体与后续参考图保持一致。${foldNegative(input)}`
            : foldNegative(input),
      },
    ];
    if (input.refs.length > 0) {
      for (const img of [input.firstFrame, ...input.refs])
        content.push({
          type: "image_url",
          image_url: { url: dataUrl(img) },
          role: "reference_image",
        });
    } else {
      content.push({
        type: "image_url",
        image_url: { url: dataUrl(input.firstFrame) },
        role: "first_frame",
      });
      if (input.lastFrame)
        content.push({
          type: "image_url",
          image_url: { url: dataUrl(input.lastFrame) },
          role: "last_frame",
        });
    }
    return {
      url: `${base(config)}/api/v3/contents/generations/tasks`,
      method: "POST",
      headers: jsonHeaders(bearer(config)),
      body: JSON.stringify({
        model: config.model.trim(),
        content,
        duration: clampInt(input.durationSec, 4, 15),
        watermark: false,
      }),
    };
  },
  parseCreate: (payload) => taskIdOrThrow(str(rec(payload).id), payload),
  async poll(config, taskId) {
    return {
      url: `${base(config)}/api/v3/contents/generations/tasks/${encodeURIComponent(taskId)}`,
      method: "GET",
      headers: { Authorization: bearer(config) },
    };
  },
  parsePoll(payload) {
    const row = rec(payload);
    const status = str(row.status);
    if (status === "succeeded") {
      const url = str(rec(row.content).video_url);
      return url
        ? { status: "succeeded", videoUrl: url }
        : { status: "failed", error: "video:no-video-url" };
    }
    if (status === "failed" || status === "cancelled")
      return {
        status: "failed",
        error: str(rec(row.error).message) || "video:gen-failed",
      };
    return { status: "running" };
  },
};

export const vidu: VideoAdapter = {
  key: "vidu",
  supportsRefs: true,
  async create(config, input) {
    const headers = jsonHeaders(`Token ${config.apiKey.trim()}`);
    const duration = clampInt(input.durationSec, 1, 10);
    if (input.refs.length > 0) {
      return {
        url: `${base(config)}/ent/v2/reference2video`,
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model.trim(),
          subjects: [
            { name: "首帧", images: [dataUrl(input.firstFrame)] },
            { name: "主体", images: input.refs.map(dataUrl) },
          ],
          prompt: `以[@首帧]为首帧画面，主体与[@主体]保持一致。${foldNegative(input)}`,
          duration,
        }),
      };
    }
    return {
      url: `${base(config)}/ent/v2/img2video`,
      method: "POST",
      headers,
      body: JSON.stringify({
        model: config.model.trim(),
        images: [dataUrl(input.firstFrame)],
        prompt: foldNegative(input),
        duration,
      }),
    };
  },
  parseCreate: (payload) =>
    taskIdOrThrow(str(rec(payload).task_id) || str(rec(payload).id), payload),
  async poll(config, taskId) {
    return {
      url: `${base(config)}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`,
      method: "GET",
      headers: { Authorization: `Token ${config.apiKey.trim()}` },
    };
  },
  parsePoll(payload) {
    const row = rec(payload);
    const state = str(row.state) || str(row.status);
    if (state === "success" || state === "succeeded") {
      const creations = row.creations;
      const url = Array.isArray(creations) ? str(rec(creations[0]).url) : "";
      return url
        ? { status: "succeeded", videoUrl: url }
        : { status: "failed", error: "video:no-video-url" };
    }
    if (state === "failed" || state === "fail")
      return {
        status: "failed",
        error: str(row.err_code) || "video:gen-failed",
      };
    return { status: "running" };
  },
};

export const wanxiang: VideoAdapter = {
  key: "wanxiang",
  supportsRefs: false,
  async create(config, input) {
    return {
      url: `${base(config)}/api/v1/services/aigc/video-generation/video-synthesis`,
      method: "POST",
      headers: { ...jsonHeaders(bearer(config)), "X-DashScope-Async": "enable" },
      body: JSON.stringify({
        model: config.model.trim(),
        input: {
          prompt: foldSubject(input),
          negative_prompt: input.negative,
          img_url: dataUrl(input.firstFrame),
        },
        parameters: { duration: clampInt(input.durationSec, 3, 10) },
      }),
    };
  },
  parseCreate: (payload) =>
    taskIdOrThrow(str(rec(rec(payload).output).task_id), payload),
  async poll(config, taskId) {
    return {
      url: `${base(config)}/api/v1/tasks/${encodeURIComponent(taskId)}`,
      method: "GET",
      headers: { Authorization: bearer(config) },
    };
  },
  parsePoll(payload) {
    const output = rec(rec(payload).output);
    const status = str(output.task_status);
    if (status === "SUCCEEDED") {
      const url = str(output.video_url);
      return url
        ? { status: "succeeded", videoUrl: url }
        : { status: "failed", error: "video:no-video-url" };
    }
    if (status === "FAILED" || status === "CANCELED" || status === "UNKNOWN")
      return {
        status: "failed",
        error: str(output.message) || "video:gen-failed",
      };
    return { status: "running" };
  },
};

export const hailuo: VideoAdapter = {
  key: "hailuo",
  supportsRefs: false,
  async create(config, input) {
    const model = config.model.trim();
    // Only the S2V subject model takes reference images; the
    // Hailuo i2v models take first/last frame only.
    const subjectRef =
      input.refs.length > 0 && /^S2V/i.test(model)
        ? [
            {
              type: "character",
              image: input.refs.map(dataUrl),
            },
          ]
        : null;
    return {
      url: `${base(config)}/v1/video_generation`,
      method: "POST",
      headers: jsonHeaders(bearer(config)),
      body: JSON.stringify({
        model,
        prompt: foldNegative(subjectRef ? input : { ...input, prompt: foldSubject(input) }),
        first_frame_image: dataUrl(input.firstFrame),
        ...(input.lastFrame
          ? { last_frame_image: dataUrl(input.lastFrame) }
          : {}),
        ...(subjectRef ? { subject_reference: subjectRef } : {}),
        duration: snap(input.durationSec, [6, 10]),
        resolution: "768P",
      }),
    };
  },
  parseCreate(payload) {
    const row = rec(payload);
    const code = rec(row.base_resp).status_code;
    if (typeof code === "number" && code !== 0)
      throw new ByokError(
        "shape",
        str(rec(row.base_resp).status_msg) || "video:vendor-rejected",
      );
    return taskIdOrThrow(str(row.task_id), payload);
  },
  async poll(config, taskId) {
    return {
      url: `${base(config)}/v1/query/video_generation?task_id=${encodeURIComponent(taskId)}`,
      method: "GET",
      headers: { Authorization: bearer(config) },
    };
  },
  parsePoll(payload) {
    const row = rec(payload);
    const status = str(row.status);
    if (status === "Success") {
      const fileId = row.file_id;
      return fileId != null && String(fileId)
        ? { status: "succeeded-file", fileId: String(fileId) }
        : { status: "failed", error: "video:no-file-id" };
    }
    if (status === "Fail")
      return { status: "failed", error: "video:gen-failed" };
    return { status: "running" };
  },
  async resolveFile(config, fileId) {
    return {
      url: `${base(config)}/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`,
      method: "GET",
      headers: { Authorization: bearer(config) },
    };
  },
  parseFile: (payload) =>
    taskIdOrThrow(str(rec(rec(payload).file).download_url), payload),
};

export const veo: VideoAdapter = {
  key: "veo",
  supportsRefs: true,
  async create(config, input) {
    const img = (i: VideoImage) => ({
      bytesBase64Encoded: i.base64,
      mimeType: i.mime,
    });
    return {
      url: `${base(config)}/models/${encodeURIComponent(config.model.trim())}:predictLongRunning`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey.trim(),
      },
      body: JSON.stringify({
        instances: [
          {
            prompt: input.prompt,
            image: img(input.firstFrame),
            ...(input.lastFrame ? { lastFrame: img(input.lastFrame) } : {}),
            ...(input.refs.length > 0
              ? {
                  referenceImages: input.refs.slice(0, 3).map((ref) => ({
                    image: img(ref),
                    referenceType: "asset",
                  })),
                }
              : {}),
          },
        ],
        parameters: {
          // Veo only accepts 4/6/8s; reference images need 8s.
          durationSeconds:
            input.refs.length > 0 ? 8 : snap(input.durationSec, [4, 6, 8]),
          ...(input.negative.trim()
            ? { negativePrompt: input.negative.trim() }
            : {}),
        },
      }),
    };
  },
  parseCreate: (payload) => taskIdOrThrow(str(rec(payload).name), payload),
  async poll(config, taskId) {
    if (!/^[A-Za-z0-9._\-/]+$/.test(taskId) || taskId.includes(".."))
      throw new ByokError("shape", "video:bad-task-id");
    return {
      url: `${base(config)}/${taskId}`,
      method: "GET",
      headers: { "x-goog-api-key": config.apiKey.trim() },
    };
  },
  parsePoll(payload) {
    const row = rec(payload);
    if (row.done !== true) return { status: "running" };
    if (row.error)
      return {
        status: "failed",
        error: str(rec(row.error).message) || "video:gen-failed",
      };
    const samples = rec(rec(row.response).generateVideoResponse).generatedSamples;
    const uri = Array.isArray(samples)
      ? str(rec(rec(samples[0]).video).uri)
      : "";
    return uri
      ? { status: "succeeded", videoUrl: uri }
      : { status: "failed", error: "video:no-video-url" };
  },
  downloadHeaders: (config) => ({ "x-goog-api-key": config.apiKey.trim() }),
};

/** Custom OpenAI-compatible video endpoint, documented shape:
 *  POST {base}/videos/generations {model, prompt,
 *  negative_prompt, duration, image, last_frame,
 *  reference_images[]} (images as data URLs), then
 *  GET {base}/videos/generations/{id} -> {status, video_url}. */
export const customVideo: VideoAdapter = {
  key: "custom-video",
  supportsRefs: true,
  async create(config, input) {
    return {
      url: `${base(config)}/videos/generations`,
      method: "POST",
      headers: jsonHeaders(bearer(config)),
      body: JSON.stringify({
        model: config.model.trim(),
        prompt: input.prompt,
        negative_prompt: input.negative,
        duration: clampInt(input.durationSec, 1, 30),
        image: dataUrl(input.firstFrame),
        ...(input.lastFrame ? { last_frame: dataUrl(input.lastFrame) } : {}),
        reference_images: input.refs.map(dataUrl),
      }),
    };
  },
  parseCreate: (payload) =>
    taskIdOrThrow(str(rec(payload).id) || str(rec(payload).task_id), payload),
  async poll(config, taskId) {
    return {
      url: `${base(config)}/videos/generations/${encodeURIComponent(taskId)}`,
      method: "GET",
      headers: { Authorization: bearer(config) },
    };
  },
  parsePoll(payload) {
    const row = rec(payload);
    const status = str(row.status).toLowerCase();
    if (["succeeded", "success", "completed", "done"].includes(status)) {
      const data = row.data;
      const url =
        str(row.video_url) ||
        str(row.url) ||
        (Array.isArray(data) ? str(rec(data[0]).url) : "");
      return url
        ? { status: "succeeded", videoUrl: url }
        : { status: "failed", error: "video:no-video-url" };
    }
    if (["failed", "fail", "error", "cancelled"].includes(status))
      return {
        status: "failed",
        error: str(rec(row.error).message) || "video:gen-failed",
      };
    return { status: "running" };
  },
};

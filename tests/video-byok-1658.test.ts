// v1.6.58 BYOK image-to-video adapters: every vendor request
// carries the first frame + subject reference images (where
// the vendor has a reference channel), prompt, negative and
// duration in its native shape; poll parsers map vendor
// states; the guarded caller sends the key server-side only.
import { describe, expect, test } from "bun:test";
import {
  VIDEO_ADAPTERS,
  callVideoVendor,
  downloadVideo,
  isVideoProvider,
  type VideoGenInput,
} from "../server/src/video-byok";
import { ByokError } from "../server/src/ai-byok";
import { VIDEO_PROVIDER_PRESETS, isVideoProviderKey } from "../client/src/lib/ai-models";

const img = (tag: string) => ({ base64: `QUJD${tag}`, mime: "image/png" });
const input: VideoGenInput = {
  prompt: "小鹿挥爪打招呼，镜头缓推",
  negative: "deformed hands, watermark",
  durationSec: 3,
  firstFrame: img("RklSU1Q="),
  lastFrame: img("TEFTVA=="),
  refs: [img("UkVGQQ=="), img("UkVGQg==")],
  subjectText: "奶油色毛绒小鹿，头身比 2:1",
};
const config = (provider: string) => ({
  baseUrl: VIDEO_PROVIDER_PRESETS.find((p) => p.key === provider)?.baseUrl ||
    "https://video.example.com/v1",
  model: "test-model",
  apiKey: provider === "kling" ? "ak-test:sk-test" : "sk-test-key",
});

describe("图生视频适配层 v1.6.58", () => {
  test("厂商预设与适配器一一对应", () => {
    for (const preset of VIDEO_PROVIDER_PRESETS) {
      expect(isVideoProvider(preset.key)).toBe(true);
      expect(isVideoProviderKey(preset.key)).toBe(true);
      expect(VIDEO_ADAPTERS[preset.key]).toBeDefined();
    }
    expect(isVideoProvider("openai")).toBe(false);
  });

  test("可灵：主体参考图走 multi-image2video，JWT 鉴权，负面词与时长在载荷里", async () => {
    const req = await VIDEO_ADAPTERS.kling!.create(config("kling"), input);
    expect(req.url).toBe("https://api.klingai.com/v1/videos/multi-image2video");
    expect(req.headers.Authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const body = JSON.parse(req.body!);
    expect(body.image_list).toHaveLength(3);
    expect(body.image_list[0].image).toBe(input.firstFrame.base64);
    expect(body.image_list[1].image).toBe(input.refs[0]!.base64);
    expect(body.negative_prompt).toContain("watermark");
    expect(body.duration).toBe("5");
    const poll = await VIDEO_ADAPTERS.kling!.poll(config("kling"), "t1", true);
    expect(poll.url).toContain("/multi-image2video/t1");
    expect(
      VIDEO_ADAPTERS.kling!.parsePoll({
        data: { task_status: "succeed", task_result: { videos: [{ url: "https://x/v.mp4" }] } },
      }),
    ).toEqual({ status: "succeeded", videoUrl: "https://x/v.mp4" });
  });

  test("Seedance：参考图 role=reference_image，首帧在最前", async () => {
    const req = await VIDEO_ADAPTERS.seedance!.create(config("seedance"), input);
    expect(req.url).toContain("/api/v3/contents/generations/tasks");
    expect(req.headers.Authorization).toBe("Bearer sk-test-key");
    const body = JSON.parse(req.body!);
    const images = body.content.filter((c: { type: string }) => c.type === "image_url");
    expect(images).toHaveLength(3);
    expect(images.every((c: { role: string }) => c.role === "reference_image")).toBe(true);
    expect(images[0].image_url.url).toContain(input.firstFrame.base64);
    expect(images[1].image_url.url).toContain(input.refs[0]!.base64);
    expect(body.content[0].text).toContain("避免");
    expect(body.duration).toBe(4);
    // No refs: strict first/last frame scenario.
    const framed = await VIDEO_ADAPTERS.seedance!.create(config("seedance"), {
      ...input,
      refs: [],
    });
    const roles = JSON.parse(framed.body!).content
      .filter((c: { type: string }) => c.type === "image_url")
      .map((c: { role: string }) => c.role);
    expect(roles).toEqual(["first_frame", "last_frame"]);
    expect(
      VIDEO_ADAPTERS.seedance!.parsePoll({
        status: "succeeded",
        content: { video_url: "https://x/v.mp4" },
      }),
    ).toEqual({ status: "succeeded", videoUrl: "https://x/v.mp4" });
  });

  test("Vidu：subjects 带首帧与主体定妆图，Token 鉴权", async () => {
    const req = await VIDEO_ADAPTERS.vidu!.create(config("vidu"), input);
    expect(req.url).toBe("https://api.vidu.cn/ent/v2/reference2video");
    expect(req.headers.Authorization).toBe("Token sk-test-key");
    const body = JSON.parse(req.body!);
    expect(body.subjects[0].images[0]).toContain(input.firstFrame.base64);
    expect(body.subjects[1].images).toHaveLength(2);
    expect(body.subjects[1].images[0]).toContain(input.refs[0]!.base64);
    expect(body.prompt).toContain("[@主体]");
    expect(
      VIDEO_ADAPTERS.vidu!.parsePoll({
        state: "success",
        creations: [{ url: "https://x/v.mp4" }],
      }),
    ).toEqual({ status: "succeeded", videoUrl: "https://x/v.mp4" });
  });

  test("通义万相：首帧 + 原生负面词，主体文字折进提示词（无参考图通道）", async () => {
    const adapter = VIDEO_ADAPTERS.wanxiang!;
    expect(adapter.supportsRefs).toBe(false);
    const req = await adapter.create(config("wanxiang"), input);
    expect(req.headers["X-DashScope-Async"]).toBe("enable");
    const body = JSON.parse(req.body!);
    expect(body.input.img_url).toContain(input.firstFrame.base64);
    expect(body.input.negative_prompt).toContain("watermark");
    expect(body.input.prompt).toContain("头身比");
    expect(body.parameters.duration).toBe(3);
    expect(
      adapter.parsePoll({
        output: { task_status: "SUCCEEDED", video_url: "https://x/v.mp4" },
      }),
    ).toEqual({ status: "succeeded", videoUrl: "https://x/v.mp4" });
  });

  test("海螺：首尾帧 + 时长吸附 6 秒，成功先拿 file_id 再换下载地址", async () => {
    const adapter = VIDEO_ADAPTERS.hailuo!;
    const req = await adapter.create(config("hailuo"), input);
    const body = JSON.parse(req.body!);
    expect(body.first_frame_image).toContain(input.firstFrame.base64);
    expect(body.last_frame_image).toContain(input.lastFrame!.base64);
    expect(body.duration).toBe(6);
    expect(adapter.parsePoll({ status: "Success", file_id: 12345 })).toEqual({
      status: "succeeded-file",
      fileId: "12345",
    });
    expect(
      adapter.parseFile!({ file: { download_url: "https://x/v.mp4" } }),
    ).toBe("https://x/v.mp4");
  });

  test("Veo：首帧 + referenceImages asset，参考图强制 8 秒，负面词原生字段", async () => {
    const req = await VIDEO_ADAPTERS.veo!.create(config("veo"), input);
    expect(req.url).toContain(":predictLongRunning");
    expect(req.headers["x-goog-api-key"]).toBe("sk-test-key");
    const body = JSON.parse(req.body!);
    expect(body.instances[0].image.bytesBase64Encoded).toBe(input.firstFrame.base64);
    expect(body.instances[0].referenceImages).toHaveLength(2);
    expect(body.instances[0].referenceImages[0].referenceType).toBe("asset");
    expect(body.instances[0].referenceImages[0].image.bytesBase64Encoded).toBe(
      input.refs[0]!.base64,
    );
    expect(body.parameters.durationSeconds).toBe(8);
    expect(body.parameters.negativePrompt).toContain("watermark");
    expect(
      VIDEO_ADAPTERS.veo!.parsePoll({
        done: true,
        response: {
          generateVideoResponse: {
            generatedSamples: [{ video: { uri: "https://x/v.mp4" } }],
          },
        },
      }),
    ).toEqual({ status: "succeeded", videoUrl: "https://x/v.mp4" });
  });

  test("自定义 OpenAI 兼容：reference_images 数组带定妆图", async () => {
    const req = await VIDEO_ADAPTERS["custom-video"]!.create(
      config("custom-video"),
      input,
    );
    expect(req.url).toBe("https://video.example.com/v1/videos/generations");
    const body = JSON.parse(req.body!);
    expect(body.image).toContain(input.firstFrame.base64);
    expect(body.reference_images).toHaveLength(2);
    expect(body.reference_images[0]).toContain(input.refs[0]!.base64);
    expect(body.negative_prompt).toContain("watermark");
  });

  test("守卫调用：mock fetch 收到带参考图的载荷与服务端 Key", async () => {
    const adapter = VIDEO_ADAPTERS.seedance!;
    const req = await adapter.create(config("seedance"), input);
    let seenUrl = "";
    let seenBody = "";
    let seenAuth = "";
    const payload = await callVideoVendor(config("seedance"), req, {
      fetchFn: async (url, init) => {
        seenUrl = url;
        seenBody = typeof init.body === "string" ? init.body : "";
        seenAuth = init.headers.Authorization ?? "";
        return {
          ok: true,
          status: 200,
          headers: { get: () => "application/json" },
          text: async () => JSON.stringify({ id: "task-1" }),
          json: async () => ({ id: "task-1" }),
        };
      },
    });
    expect(seenUrl).toContain("ark.cn-beijing.volces.com");
    expect(seenAuth).toBe("Bearer sk-test-key");
    expect(seenBody).toContain(input.refs[0]!.base64);
    expect(adapter.parseCreate(payload)).toBe("task-1");
  });
});

describe("视频厂商守卫调用错误路径", () => {
  const config = {
    baseUrl: "https://video.example.com/v1",
    model: "m", apiKey: "sk-test",
  };
  const req = {
    url: "https://video.example.com/v1/videos",
    method: "POST" as const,
    headers: { Authorization: "Bearer sk-test" },
    body: "{}",
  };
  const jsonRes = (status: number) => ({
    ok: status < 300, status,
    headers: { get: () => "application/json" },
    text: async () => JSON.stringify({ id: "t1" }),
    json: async () => ({ id: "t1" }),
  });

  test("无 Key / 坏地址在请求前拒绝", async () => {
    let calls = 0;
    const fetchFn = async () => { calls++; return jsonRes(200); };
    await expect(callVideoVendor(
      { ...config, apiKey: "  " }, req, { fetchFn },
    )).rejects.toThrow("video:no-key");
    await expect(callVideoVendor(
      { ...config, baseUrl: "http://video.example.com" },
      req, { fetchFn },
    )).rejects.toBeInstanceOf(ByokError);
    expect(calls).toBe(0);
  });

  test("超时/中断/连不上映射为可行动错误码", async () => {
    const boom = (name: string) => async () => {
      const e = new Error(name);
      e.name = name;
      throw e;
    };
    await expect(callVideoVendor(config, req,
      { fetchFn: boom("TimeoutError") }))
      .rejects.toThrow("video:timeout");
    await expect(callVideoVendor(config, req,
      { fetchFn: boom("AbortError") }))
      .rejects.toThrow("video:timeout");
    await expect(callVideoVendor(config, req,
      { fetchFn: boom("TypeError") }))
      .rejects.toThrow("video:unreachable");
  });

  test("401/403 是 auth、其余是 http，状态码保留", async () => {
    for (const [status, code] of
      [[401, "auth"], [403, "auth"], [500, "http"]] as const) {
      const err = await callVideoVendor(config, req, {
        fetchFn: async () => jsonRes(status),
      }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ByokError);
      expect((err as ByokError).code).toBe(code);
      expect((err as ByokError).status).toBe(status);
      expect((err as Error).message).not.toContain("sk-test");
    }
  });
});

describe("成片下载守卫错误路径", () => {
  const resolveFn = async () => ["93.184.216.34"];
  const mp4 = () => {
    const b = new Uint8Array(16);
    b.set([0, 0, 0, 24], 0);
    b.set([102, 116, 121, 112], 4);
    return b;
  };

  test("坏 URL / 非 https / 内网在请求前拒绝", async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return new Response(mp4(), { status: 200 });
    }) as unknown as typeof fetch;
    await expect(downloadVideo("不是地址",
      { fetchFn, resolveFn })).rejects.toThrow("video:bad-url");
    await expect(downloadVideo("http://vendor.example.com/v.mp4",
      { fetchFn, resolveFn })).rejects.toThrow("video:unsafe-url");
    await expect(downloadVideo("https://127.0.0.1/v.mp4",
      { fetchFn, resolveFn })).rejects.toThrow("video:unsafe-url");
    expect(calls).toBe(0);
  });

  test("重定向无 location / 超过跳数拒绝", async () => {
    const noLoc = (async () =>
      new Response(null, { status: 302 })) as unknown as typeof fetch;
    await expect(downloadVideo(
      "https://vendor.example.com/v.mp4",
      { fetchFn: noLoc, resolveFn },
    )).rejects.toThrow("video:redirect-unsafe");
    let hops = 0;
    const loop = (async () => {
      hops++;
      return new Response(null, {
        status: 302,
        headers: { location: "https://vendor.example.com/next" },
      });
    }) as unknown as typeof fetch;
    await expect(downloadVideo(
      "https://vendor.example.com/v.mp4",
      { fetchFn: loop, resolveFn },
    )).rejects.toThrow("video:redirect-unsafe");
    expect(hops).toBe(4);
  });

  test("下载失败状态与非视频魔数拒绝，WebM 放行", async () => {
    const fail = (async () =>
      new Response("no", { status: 502 })) as unknown as typeof fetch;
    await expect(downloadVideo(
      "https://vendor.example.com/v.mp4",
      { fetchFn: fail, resolveFn },
    )).rejects.toThrow("video:download-failed:502");
    const down = (async () => {
      throw new Error("socket");
    }) as unknown as typeof fetch;
    await expect(downloadVideo(
      "https://vendor.example.com/v.mp4",
      { fetchFn: down, resolveFn },
    )).rejects.toThrow("video:download-failed");
    const html = (async () =>
      new Response("<html>not video</html>",
        { status: 200 })) as unknown as typeof fetch;
    await expect(downloadVideo(
      "https://vendor.example.com/v.mp4",
      { fetchFn: html, resolveFn },
    )).rejects.toThrow("video:not-video");
    const webm = new Uint8Array(
      [0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
    const ok = (async () =>
      new Response(webm, { status: 200 })) as unknown as typeof fetch;
    const out = await downloadVideo(
      "https://vendor.example.com/v.webm",
      { fetchFn: ok, resolveFn });
    expect(out.contentType).toBe("video/webm");
    expect(out.bytes.length).toBe(8);
  });
});

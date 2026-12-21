// startShotVideo/pollShotVideo/getShotVideoUrl integration
// cases (v1.6.58), registered from tests/integration.test.ts
// for the action-coverage counter. Vendor calls run against
// the BYOK fake-fetch seam; the clip download stubs global
// fetch. No live model, no network.
import { describe, expect, test } from "bun:test";
import { Actions } from "../server/src/actions";
import { setByokFetchForTest } from "../server/src/ai-byok";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Deps = { call: any; makeCtx: any; PNG_1PX: string };

export function registerVideoGenCases({ call, makeCtx, PNG_1PX }: Deps) {
  describe("integration: BYOK 图生视频逐镜生成 (v1.6.58)", () => {
    test("start carries refs, poll downloads clip onto the shot card", async () => {
      const ctx = makeCtx();
      const { id: boardId } = await call(Actions.createBoard, ctx, {
        name: "短片",
      });
      const shot = await call(Actions.createNode, ctx, {
        boardId, kind: "shot", title: "镜1 打招呼", x: 0, y: 0,
        w: 300, h: 400, color: "orange",
        data: { duration: "3", negative: "watermark" },
      });
      const saved = await call(Actions.saveAiModel, ctx, {
        name: "Seedance", provider: "seedance",
        baseUrl: "https://ark.cn-beijing.volces.com",
        model: "doubao-seedance-test", apiKey: "sk-video-test",
      });
      expect(saved.model.keyHint).not.toContain("sk-video-test");

      let createBody = "";
      let pollCount = 0;
      setByokFetchForTest(async (url, init) => {
        const json = (value: unknown) => ({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" },
          text: async () => JSON.stringify(value),
          json: async () => value,
        });
        if (init.method === "POST") {
          createBody = init.body ?? "";
          expect(init.headers.Authorization).toBe("Bearer sk-video-test");
          return json({ id: "task-9" });
        }
        pollCount++;
        return json(
          pollCount === 1
            ? { status: "running" }
            : {
                status: "succeeded",
                content: { video_url: "https://cdn.example.com/clip.mp4" },
              },
        );
      });
      const realFetch = globalThis.fetch;
      globalThis.fetch = (async () => {
        const bytes = new Uint8Array(64);
        bytes.set([0, 0, 0, 24], 0);
        bytes.set([... "ftypisom"].map((c) => c.charCodeAt(0)), 4);
        return new Response(bytes, {
          status: 200,
          headers: { "content-type": "video/mp4" },
        });
      }) as typeof fetch;
      try {
        const started = await call(Actions.startShotVideo, ctx, {
          modelId: saved.model.id,
          nodeId: shot.node.id,
          prompt: "小鹿挥爪打招呼",
          negative: "watermark",
          durationSec: 3,
          subjectText: "奶油色毛绒小鹿",
          firstFrame: { base64: PNG_1PX, mime: "image/png" },
          refs: [{ base64: PNG_1PX, mime: "image/png" }],
        });
        expect(started.taskId).toBe("task-9");
        expect(started.supportsRefs).toBe(true);
        const images = JSON.parse(createBody).content.filter(
          (c: { type: string }) => c.type === "image_url",
        );
        expect(images).toHaveLength(2);
        expect(images[1].role).toBe("reference_image");

        const running = await call(Actions.pollShotVideo, ctx, {
          modelId: saved.model.id, nodeId: shot.node.id, taskId: "task-9",
        });
        expect(running.status).toBe("running");
        const done = await call(Actions.pollShotVideo, ctx, {
          modelId: saved.model.id, nodeId: shot.node.id, taskId: "task-9",
        });
        expect(done.status).toBe("succeeded");
        expect(done.videoUrl).toContain("gen-video/");
        // Repeat poll is idempotent (no second download).
        const again = await call(Actions.pollShotVideo, ctx, {
          modelId: saved.model.id, nodeId: shot.node.id, taskId: "task-9",
        });
        expect(again.videoUrl).toBe(done.videoUrl);
        const url = await call(Actions.getShotVideoUrl, ctx, {
          nodeId: shot.node.id,
        });
        expect(url.url).toBe(done.videoUrl);
        const board = await call(Actions.getBoard, ctx, { boardId });
        const row = board.nodes.find(
          (n: { id: number }) => n.id === shot.node.id,
        );
        expect(row.data.genVideoProvider).toBe("seedance");
        expect(row.data.genVideoKey).toContain("gen-video/");
      } finally {
        setByokFetchForTest(null);
        globalThis.fetch = realFetch;
      }
    });

    test("chat model / missing key refused with fallback guidance", async () => {
      const ctx = makeCtx();
      const { id: boardId } = await call(Actions.createBoard, ctx, {
        name: "短片",
      });
      const shot = await call(Actions.createNode, ctx, {
        boardId, kind: "shot", title: "镜1", x: 0, y: 0,
        w: 300, h: 400, color: "orange", data: {},
      });
      const chat = await call(Actions.saveAiModel, ctx, {
        name: "DeepSeek", provider: "deepseek",
        baseUrl: "https://api.deepseek.com",
        model: "deepseek-chat", apiKey: "sk-chat",
      });
      await expect(
        call(Actions.startShotVideo, ctx, {
          modelId: chat.model.id, nodeId: shot.node.id,
          prompt: "动起来",
          firstFrame: { base64: PNG_1PX, mime: "image/png" },
        }),
      ).rejects.toThrow("video:not-video-model");
      // Missing key: refused with the no-key code the client
      // maps to guidance + image-animation fallback copy.
      const video = await call(Actions.saveAiModel, ctx, {
        name: "可灵", provider: "kling",
        baseUrl: "https://api.klingai.com",
        model: "kling-v2-1", apiKey: "sk-video",
      });
      await call(Actions.clearAiModelKeys, ctx, {});
      await expect(
        call(Actions.startShotVideo, ctx, {
          modelId: video.model.id, nodeId: shot.node.id,
          prompt: "动起来",
          firstFrame: { base64: PNG_1PX, mime: "image/png" },
        }),
      ).rejects.toThrow("video:no-key");
    });
  });
}

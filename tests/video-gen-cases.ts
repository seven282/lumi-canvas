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
      setByokFetchForTest(async (_url, init) => {
        const json = (value: unknown) => ({
          ok: true,
          status: 200,
          headers: { get: () => "application/json" },
          text: async () => JSON.stringify(value),
          json: async () => value,
        });
        if (init.method === "POST") {
          createBody = typeof init.body === "string" ? init.body : "";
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
      }) as unknown as typeof fetch;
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
        // Persisted generation state (v1.6.67): reopening the
        // dialog reads status/task back from the card.
        expect(row.data.genStatus).toBe("已生成");
        expect(row.data.genTaskId).toBe("task-9");
        expect(row.data.genError).toBe("");
        expect(row.data.genUpdatedAt).toBeTruthy();
        expect(row.genVideoUrl).toBe(done.videoUrl);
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

    test("attachFinalFilm backfills playable final card + marks shots (v1.6.59)", async () => {
      const ctx = makeCtx();
      const { id: boardId } = await call(Actions.createBoard, ctx, {
        name: "小鹿lumi",
      });
      for (const title of ["周末短片 01 · 打招呼（图生视频）", "周末短片 02 · 软乎乎拥抱（图生视频）"]) {
        await call(Actions.createNode, ctx, {
          boardId, kind: "shot", title, x: 0, y: 0,
          w: 320, h: 420, color: "pink",
          data: { duration: "3", action: "挥爪" },
        });
      }
      const bytes = new Uint8Array(64);
      bytes.set([0, 0, 0, 24], 0);
      bytes.set([..."ftypisom"].map((c) => c.charCodeAt(0)), 4);
      const videoBase64 = Buffer.from(bytes).toString("base64");
      const args = {
        boardId, importKey: "lumi-weekend-final",
        title: "周末短片 · 成片（已生成验收）", durationSec: 12,
        note: "720x1280 12秒含音乐音效字幕",
        shotTitles: ["周末短片 01 · 打招呼（图生视频）", "周末短片 02 · 软乎乎拥抱（图生视频）"],
        shotClips: [
          { title: "周末短片 01 · 打招呼（图生视频）", videoBase64 },
          { title: "周末短片 02 · 软乎乎拥抱（图生视频）", videoBase64 },
        ],
        videoBase64,
      };
      const done = await call(Actions.attachFinalFilm, ctx, args);
      // Verifiable manifest (v1.6.67).
      expect(done.manifest.final.attached).toBe(true);
      expect(done.manifest.final.nodeId).toBe(done.finalNodeId);
      expect(done.manifest.shots).toHaveLength(2);
      expect(done.manifest.shots.every(
        (x: { clipAttached: boolean }) => x.clipAttached)).toBe(true);
      expect(done.created).toBe(true);
      expect(done.markedShots).toBe(2);
      expect(done.videoUrl).toBeTruthy();
      // Idempotent re-run: same card, no duplicate.
      const again = await call(Actions.attachFinalFilm, ctx, args);
      expect(again.created).toBe(false);
      expect(again.finalNodeId).toBe(done.finalNodeId);
      const board = await call(Actions.getBoard, ctx, { boardId });
      const finals = board.nodes.filter(
        (n: { data: Record<string, string> }) => n.data.finalFilm === "1",
      );
      expect(finals).toHaveLength(1);
      expect(finals[0].genVideoUrl).toBe(again.videoUrl); // #374 re-run swaps in a fresh key
      expect(finals[0].data.genStatus).toBe("已生成验收");
      expect(finals[0].data.shotRole).toBe("final");
      const shots = board.nodes.filter(
        (n: { data: Record<string, string> }) => n.data.finalFilm !== "1",
      );
      expect(shots.map((s: { data: Record<string, string> }) => s.data.seq)).toEqual(["1", "2"]);
      expect(shots.every((s: { data: Record<string, string> }) =>
        s.data.genStatus === "已生成验收" && s.data.action === "挥爪" &&
        s.data.shotRole === "timeline")).toBe(true);
      // Per-shot clips land on the shot cards (playable on face).
      expect(shots.every((s: { genVideoUrl: string | null }) =>
        Boolean(s.genVideoUrl))).toBe(true);
      expect(shots[0].data.trans).toBe("叠化");
      expect(shots[0].data.visualAnchor).toBeTruthy();
      expect(shots[0].data.cutPoint).toBeTruthy();
      await expect(call(Actions.attachFinalFilm, ctx, {
        ...args, importKey: "bad", videoBase64: PNG_1PX,
      })).rejects.toThrow("video:bad-mp4");
      // A reference card can never be marked as a timeline shot.
      await call(Actions.createNode, ctx, {
        boardId, kind: "shot", title: "周末短片 · 分镜参考", x: 0, y: 900,
        w: 320, h: 420, color: "pink", data: { duration: "12" },
      });
      // v1.6.82: no per-shot clips = no shot may claim 已验收;
      // manifest readback carries key/url/duration per shot.
      const bare = await call(Actions.attachFinalFilm, ctx, {
        ...args, importKey: "bare-final", shotClips: [],
      });
      expect(bare.markedShots).toBe(2); // clips from prior run remain
      const fresh = await call(Actions.createBoard, ctx, { name: "裸回填" });
      for (const title of ["镜A", "镜B"]) {
        await call(Actions.createNode, ctx, {
          boardId: fresh.id, kind: "shot", title, x: 0, y: 0,
          w: 320, h: 420, color: "pink", data: { duration: "3" },
        });
      }
      const noClips = await call(Actions.attachFinalFilm, ctx, {
        boardId: fresh.id, importKey: "no-clips", title: "成片",
        durationSec: 6, note: "", shotTitles: ["镜A", "镜B"],
        shotClips: [], videoBase64,
      });
      expect(noClips.markedShots).toBe(0);
      expect(noClips.manifest.shots.every(
        (x: { verified: boolean; genVideoKey: string }) =>
          !x.verified && x.genVideoKey === "")).toBe(true);
      expect(noClips.manifest.final.genVideoKey).toContain("gen-video/");
      expect(noClips.manifest.final.genVideoUrl).toBeTruthy();
      const oneClip = await call(Actions.attachFinalFilm, ctx, {
        boardId: fresh.id, importKey: "no-clips", title: "成片",
        durationSec: 6, note: "", shotTitles: ["镜A", "镜B"],
        shotClips: [{ title: "镜A", videoBase64 }], videoBase64,
      });
      expect(oneClip.markedShots).toBe(1);
      expect(oneClip.manifest.shots[0]).toMatchObject({
        verified: true, clipAttached: true, durationSec: 3 });
      expect(oneClip.manifest.shots[0].genVideoUrl).toBeTruthy();
      expect(oneClip.manifest.shots[1].verified).toBe(false);
      const freshBoard = await call(Actions.getBoard, ctx,
        { boardId: fresh.id });
      const freshShots = freshBoard.nodes.filter(
        (n: { kind: string; data: Record<string, string> }) =>
          n.kind === "shot" && n.data.finalFilm !== "1");
      expect(freshShots.map(
        (n: { data: Record<string, string> }) => n.data.genStatus))
        .toEqual(["已生成验收", ""]);
      // v1.7.19: explicit landing spot, no shots named/marked.
      const placed = await call(Actions.attachFinalFilm, ctx, {
        boardId: fresh.id, importKey: "placed-final", title: "定点成片",
        durationSec: 10, note: "", shotTitles: [], shotClips: [],
        videoBase64, x: 1234, y: 567,
      });
      const placedBoard = await call(Actions.getBoard, ctx,
        { boardId: fresh.id });
      const placedCard = placedBoard.nodes.find(
        (n: { id: number }) => n.id === placed.finalNodeId);
      expect([placedCard.x, placedCard.y]).toEqual([1234, 567]);
      await expect(call(Actions.attachFinalFilm, ctx, {
        ...args, importKey: "ref-guard",
        shotTitles: ["周末短片 · 分镜参考"], shotClips: [],
      })).rejects.toThrow("video:shot-not-timeline");
    });
  });
}

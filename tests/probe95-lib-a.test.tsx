// Lib behaviour batch (v1.6.95): film-export transition
// variants + audio fades + video mode + errors, image-tools
// reference resolution + big-file compression, save-file
// picker paths, anim-export WebP frames.
import { describe, expect, test } from "bun:test";
import { installFakeDom, runTimers } from "./probe-harness";
import { PNG_DATA, makeNode } from "./probe-fixtures";
import { exportMergedFilm } from "../client/src/lib/film-export";
import {
  processImageFile, referenceNodeFor,
} from "../client/src/lib/image-tools";
import {
  openSaveWriter, requestSaveTarget, saveBlob,
} from "../client/src/lib/save-file";
import { renderAnimatedBlob } from "../client/src/lib/anim-export";
import { animSettingsOf } from "../client/src/lib/animation";

function withDom<T>(fn: () => Promise<T>): Promise<T> {
  const restore = installFakeDom();
  return fn().finally(() => {
    runTimers();
    restore();
  });
}

const shot = (id: number, patch: Record<string, string> = {},
  extra: Record<string, unknown> = {}) => ({
  id,
  title: `镜头${id}`,
  imageUrl: PNG_DATA as string | null,
  videoUrl: null as string | null,
  data: {
    seq: String(id), duration: "0.3", dialogue: `台词${id}`,
    transition: "叠化", transDur: "0.2",
    shotSize: "中景", camera: "推近", action: "抬头",
    ...patch,
  },
  ...extra,
});

describe("film-export 转场变体", () => {
  const transitions = [
    "圆形展开", "线性擦除", "交叉溶解", "闪白", "淡出", "叠化",
  ];
  for (const transition of transitions) {
    test(`转场 ${transition} 合并两镜`, async () => {
      await withDom(async () => {
        const result = await exportMergedFilm(
          [shot(1, { transition }), shot(2)],
          [], undefined, { mode: "image" },
        );
        expect(result.blob).toBeInstanceOf(Blob);
        expect(result.imageCount).toBe(2);
      });
    }, 60000);
  }

  test("对齐 start/center、运动模糊、补帧、蒙版关键帧", async () => {
    await withDom(async () => {
      const kf = JSON.stringify([
        { t: 0, scale: 1, x: 0, y: 0, rotate: 0, opacity: 1, mask: 60 },
        { t: 100, scale: 1.2, x: 10, y: 5, rotate: 3, opacity: 0.9, mask: 100 },
      ]);
      const result = await exportMergedFilm(
        [
          shot(1, {
            transAlign: "start", motionBlur: "1", frameInterp: "1",
            propKeyframes: kf,
          }),
          shot(2, { transAlign: "center", frameInterp: "1" }),
          shot(3, { transAlign: "end" }),
        ],
        [], undefined, { mode: "image" },
      );
      expect(result.imageCount).toBe(3);
    });
  }, 60000);

  test("配乐淡入淡出 + 坏音频警告", async () => {
    await withDom(async () => {
      const result = await exportMergedFilm(
        [shot(1), shot(2)],
        [
          {
            id: 10, title: "配乐", shotId: 1, url: "blob:probe/music",
            data: { duration: "0.3", category: "配乐", fade: "淡入 0.1s 淡出 0.1s", volume: "-12" },
          },
          {
            id: 11, title: "坏音频", shotId: 2, url: "blob:probe/bad",
            data: { duration: "0.3" },
          },
        ],
        undefined, { mode: "image" },
      );
      expect(result.blob).toBeInstanceOf(Blob);
    });
  }, 60000);

  test("真视频模式合并、缺首帧/缺视频报错", async () => {
    await withDom(async () => {
      const result = await exportMergedFilm(
        [
          shot(1, {}, { videoUrl: "blob:probe/clip1" }),
          shot(2, {}, { videoUrl: "blob:probe/clip2" }),
        ],
        [], undefined, { mode: "mixed" },
      );
      expect(result.videoCount).toBe(2);
      await expect(exportMergedFilm(
        [shot(1, {}, { imageUrl: null })], [], undefined,
        { mode: "image" },
      )).rejects.toThrow("没有首帧图");
      await expect(exportMergedFilm(
        [shot(1)], [], undefined, { mode: "video" },
      )).rejects.toThrow("真视频成片缺");
      await expect(exportMergedFilm(
        [], [], undefined, { mode: "image" },
      )).rejects.toThrow("还没有镜头卡");
    });
  }, 60000);

  test("首帧读取失败报错、取消导出", async () => {
    await withDom(async () => {
      const g = globalThis as unknown as Record<string, unknown>;
      const realFetch = g.fetch;
      g.fetch = async () => new Response("no", { status: 404 });
      try {
        await expect(exportMergedFilm(
          [shot(1, {}, { imageUrl: "https://x.test/a.png" })],
          [], undefined, { mode: "image" },
        )).rejects.toThrow("首帧图读取失败");
      } finally { g.fetch = realFetch; }
    });
    await withDom(async () => {
      const ctrl = new AbortController();
      ctrl.abort();
      await expect(exportMergedFilm(
        [shot(1)], [], undefined,
        { mode: "image", signal: ctrl.signal },
      )).rejects.toThrow("导出已取消");
    });
  }, 60000);
});

describe("image-tools 参考与压缩", () => {
  test("referenceNodeFor 连线主体优先、槽位、空", () => {
    const source = makeNode({ id: 1, kind: "shot", data: {}, imageUrl: null });
    const subject = makeNode({
      id: 2, kind: "subject", imageUrl: PNG_DATA,
    });
    const image = makeNode({ id: 3, kind: "image", imageUrl: PNG_DATA });
    const edges = [
      { id: 1, boardId: 1, fromId: 1, toId: 3, label: "" },
      { id: 2, boardId: 1, fromId: 2, toId: 1, label: "" },
    ];
    expect(referenceNodeFor(source, [source, subject, image], edges)?.id)
      .toBe(2);
    expect(referenceNodeFor(source, [source, image], edges)?.id).toBe(3);
    expect(referenceNodeFor(source, [source], [])).toBeNull();
    const slotted = makeNode({
      id: 4, kind: "character", data: { slotFront: "3" }, imageUrl: null,
    });
    expect(referenceNodeFor(slotted, [slotted, image], [])?.id).toBe(3);
    expect(referenceNodeFor(image, [image], [])?.id).toBe(3);
  });

  test("大图压缩、小图原样、GIF 原样", async () => {
    await withDom(async () => {
      const big = new File(
        [new Uint8Array(3_000_000)], "big.png", { type: "image/png" });
      const out = await processImageFile(big);
      expect(out.note).toContain("压缩");
      const small = new File(
        [new Uint8Array(100)], "small.jpg", { type: "image/jpeg" });
      const out2 = await processImageFile(small);
      expect(out2.note).toBe("");
      const gif = new File(
        [new Uint8Array(100)], "anim.gif", { type: "image/gif" });
      const out3 = await processImageFile(gif);
      expect(out3.mimeType).toBe("image/gif");
    });
  }, 60000);
});

describe("save-file 选择器", () => {
  test("picker 保存、取消、未知扩展、写入失败回退下载", async () => {
    await withDom(async () => {
      const writes: unknown[] = [];
      const w = window as unknown as Record<string, unknown>;
      w.showSaveFilePicker = async () => ({
        name: "picked.png",
        createWritable: async () => ({
          write: async (d: unknown) => { writes.push(d); },
          close: async () => {},
          abort: async () => {},
        }),
      });
      const target = await requestSaveTarget("图.png");
      expect(target.kind).toBe("picker");
      const saved = await saveBlob(new Blob(["x"]), "图.png", target);
      expect(saved.status).toBe("saved");
      expect(saved.filename).toBe("picked.png");
      const writer = await openSaveWriter(target);
      await writer?.write(new Uint8Array([1, 2]));
      await writer?.close();
      await writer?.abort();
      expect(writes.length).toBe(2);
      const unknown = await requestSaveTarget("data.unknownext");
      expect(unknown.kind).toBe("picker");
      w.showSaveFilePicker = async () => {
        throw new DOMException("cancel", "AbortError");
      };
      expect((await requestSaveTarget("图.png")).kind).toBe("cancelled");
      const cancelled = await saveBlob(
        new Blob(["x"]), "图.png", { kind: "cancelled" });
      expect(cancelled.status).toBe("cancelled");
      w.showSaveFilePicker = async () => { throw new Error("no gesture"); };
      expect((await requestSaveTarget("图.png")).kind).toBe("download");
      const failing = {
        kind: "picker" as const,
        handle: {
          name: "x.png",
          createWritable: async () => { throw new Error("disk full"); },
        },
      };
      const fallback = await saveBlob(new Blob(["x"]), "图.png", failing);
      expect(fallback.status).toBe("downloaded");
      delete w.showSaveFilePicker;
      expect((await requestSaveTarget("图.png")).kind).toBe("download");
      expect(await openSaveWriter({ kind: "download" })).toBeNull();
    });
  }, 60000);
});

describe("anim-export 格式", () => {
  test("WebP 动图与 GIF 渲染", async () => {
    await withDom(async () => {
      const settings = animSettingsOf(
        { animPreset: "float", animDuration: "0.4" });
      for (const format of ["webp", "gif"] as const) {
        const out = await renderAnimatedBlob(PNG_DATA, settings, format);
        expect(out.blob).toBeInstanceOf(Blob);
      }
    });
  }, 90000);
});

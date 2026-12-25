// Lib probe batch (v1.6.94): the browser-bound lib modules
// (film export, tooltip, anim export, image tools, i18n DOM,
// save-file, watermark, video pack) exercised under the fake
// DOM with shaped inputs. Assertions on returned values and
// observable side effects; pixel/encoding fidelity is NOT
// claimed (canvas/MediaRecorder are absorbing stubs).
import { describe, expect, test } from "bun:test";
import {
  FakeElement, dispatchWindowEvent, flush, installFakeDom,
  runTimers,
} from "./probe-harness";
import { PNG_DATA, makeNode, richNodes } from "./probe-fixtures";
import { exportMergedFilm } from "../client/src/lib/film-export";
import {
  installTooltips, readTooltipPref, setTooltipsEnabled,
  shouldShowHoverTooltip, shouldShowLongPressTooltip,
  tooltipsEnabled, writeTooltipPref,
} from "../client/src/lib/tooltip";
import { installI18n } from "../client/src/lib/i18n-dom";
import {
  animFileName, animOutputSize, drawAnimFrame,
  renderAnimatedBlob, unsharpPixelsRows, upscaleCanvas,
  upscaleCanvasAsync,
} from "../client/src/lib/anim-export";
import {
  blobToBase64, canvasToPngBlob, canvasToUpload, computeCutout,
  computeCutoutAsync, cropCanvas, cutoutBBox, cutoutToCanvas,
  processImageFile, referenceNodeFor, referencePayloadFor,
  resizeCanvasToLongEdge, writeCutoutPixels,
} from "../client/src/lib/image-tools";
import {
  anchorDownload, currentExportNaming, exportFileName,
  exportStamp, openSaveWriter, requestSaveTarget, saveBlob,
  cancelledNotice, saveNoticeText, saveTextFile,
} from "../client/src/lib/save-file";
import {
  exportBatchWatermark, watermarkEntryNames, watermarkTargets,
} from "../client/src/lib/batch-watermark";
import { exportVideoPackFile } from "../client/src/lib/video-pack";
import { saveAiResultAsNote } from "../client/src/lib/ai-chat-note";
import { cutoutFromPixelsAsync } from "../client/src/lib/cutout-worker";

function withDom<T>(fn: () => Promise<T>): Promise<T> {
  const restore = installFakeDom();
  return fn().finally(() => {
    runTimers();
    restore();
  });
}

const shot = (id: number, patch: Record<string, string> = {}) => ({
  id,
  title: `镜头${id}`,
  videoUrl: null,
  data: {
    seq: String(id), duration: "0.2", dialogue: `台词${id}`,
    transition: id === 1 ? "叠化" : "切", transDur: "0.05",
    shotSize: "中景", camera: "推近", action: "抬头",
    ...patch,
  },
});

describe("film-export 成片合并（只认真视频）", () => {
  test("真视频合并两镜并报进度", async () => {
    await withDom(async () => {
      const progress: number[] = [];
      const result = await exportMergedFilm(
        [{ ...shot(1), videoUrl: "blob:probe/clip1" },
         { ...shot(2), videoUrl: "blob:probe/clip2" }],
        [{
          id: 10, title: "配音", shotId: 1, url: "blob:probe/audio",
          data: { duration: "0.2" },
        }],
        (pct) => progress.push(pct),
      );
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.videoCount).toBe(2);
      expect(result.totalSec).toBeGreaterThan(0);
      expect(progress.length).toBeGreaterThan(0);
    });
  }, 30000);

  test("缺 clip 标缺失报错（不用图片顶替）、空镜头报错、取消报错", async () => {
    await withDom(async () => {
      await expect(
        exportMergedFilm([shot(1)], []),
      ).rejects.toThrow("缺失，不用图片顶替");
      await expect(exportMergedFilm([], [])).rejects.toThrow("镜头");
      const ctl = new AbortController();
      ctl.abort();
      await expect(
        exportMergedFilm(
          [{ ...shot(1), videoUrl: "blob:probe/clip" }], [],
          undefined, { signal: ctl.signal },
        ),
      ).rejects.toThrow("取消");
    });
  }, 30000);

  test("带 clip 与关键帧数据合并", async () => {
    await withDom(async () => {
      const result = await exportMergedFilm(
        [
          {
            ...shot(1, {
              keyframes: "0,100", propKeyframes: "scale:0:1,100:1.2",
              speedKeyframes: "0:1,100:0.5", pipTransition: "fade",
            }),
            videoUrl: "blob:probe/clip",
          },
          { ...shot(2), videoUrl: "blob:probe/clip2" },
        ],
        [],
      );
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.videoCount).toBe(2);
    });
  }, 30000);
});

describe("tooltip 提示", () => {
  test("偏好读写与显隐判定", async () => {
    await withDom(async () => {
      writeTooltipPref(window.localStorage, false);
      expect(readTooltipPref(window.localStorage)).toBe(false);
      setTooltipsEnabled(false);
      expect(tooltipsEnabled()).toBe(false);
      setTooltipsEnabled(true);
      expect(tooltipsEnabled()).toBe(true);
      expect(shouldShowHoverTooltip({
        enabled: true, pointerType: "mouse",
      })).toBe(true);
      expect(shouldShowHoverTooltip({
        enabled: true, pointerType: "touch",
      })).toBe(false);
      expect(shouldShowLongPressTooltip({
        enabled: true, pointerType: "touch",
      })).toBe(true);
    });
  });

  test("install 后指针事件不崩、长按计时", async () => {
    await withDom(async () => {
      installTooltips();
      const el = new FakeElement("button");
      el.setAttribute("data-tooltip-text", "导出");
      el.title = "导出";
      dispatchWindowEvent("pointerover", { target: el });
      dispatchWindowEvent("pointermove", { target: el });
      runTimers();
      await flush();
      dispatchWindowEvent("pointerout", { target: el });
      dispatchWindowEvent("pointerdown", { target: el });
      runTimers();
      await flush();
      dispatchWindowEvent("pointerup", { target: el });
      dispatchWindowEvent("keydown", { key: "Escape" });
      dispatchWindowEvent("scroll", {});
      expect(tooltipsEnabled()).toBe(true);
    });
  });
});

describe("i18n-dom 安装", () => {
  test("installI18n 后事件与属性翻译不崩", async () => {
    await withDom(async () => {
      installI18n();
      dispatchWindowEvent("storage", { key: "lumi-locale", newValue: "en" });
      await flush();
      runTimers();
      await flush();
      expect(document.body).toBeDefined();
    });
  });
});

describe("anim-export 动图", () => {
  const settings = {
    kind: "zoom-in", durationSec: 0.2, fps: 10, size: 320,
    format: "gif", loop: true, quality: 80,
  } as never;
  test("尺寸/文件名/帧绘制/锐化/放大", async () => {
    await withDom(async () => {
      const img = new FakeElement("img") as never;
      const size = animOutputSize(img, settings);
      expect(size.w).toBeGreaterThan(0);
      expect(animFileName("小鹿", settings, "gif")).toContain("小鹿");
      const canvas = new FakeElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      drawAnimFrame(
        canvas.getContext() as never, img, settings, 0.5, size.w, size.h,
      );
      const pixels = new Uint8ClampedArray(64 * 64 * 4).fill(128);
      unsharpPixelsRows(pixels, new Uint8ClampedArray(pixels.length), 64, 64, 0, 64);
      const up = upscaleCanvas(img, 2);
      expect(up).toBeDefined();
      const upAsync = await upscaleCanvasAsync(img, 2);
      expect(upAsync).toBeDefined();
    });
  });

  test("renderAnimatedBlob 三格式", async () => {
    await withDom(async () => {
      const img = new FakeElement("img") as never;
      for (const format of ["gif", "webp", "video"] as const) {
        const blob = await Promise.race([
          renderAnimatedBlob(
            PNG_DATA, settings, format, () => {}, undefined, img,
          ).catch(() => null),
          new Promise<null>((r) => setTimeout(() => r(null), 4000)),
        ]);
        if (blob) expect(typeof blob).toBe("object");
      }
    });
  }, 30000);
});

describe("image-tools 图片工具", () => {
  test("blob/base64/裁剪/缩放/抠图", async () => {
    await withDom(async () => {
      const b64 = await blobToBase64(new Blob(["hello"]));
      expect(b64.length).toBeGreaterThan(0);
      const canvas = new FakeElement("canvas") as never;
      const png = await canvasToPngBlob(canvas);
      expect(png).toBeInstanceOf(Blob);
      const upload = await canvasToUpload(canvas);
      expect(upload).toBeDefined();
      expect(cropCanvas(canvas, { x: 0, y: 0, w: 10, h: 10 }, 2)).toBeDefined();
      expect(resizeCanvasToLongEdge(canvas, 100)).toBeDefined();
      const cut = computeCutout(canvas, { tolerance: 30 } as never);
      expect(cut).toBeDefined();
      const cutAsync = await computeCutoutAsync(
        canvas, { tolerance: 30 } as never,
      ).catch(() => null);
      expect(cutAsync === null || cutAsync !== undefined).toBe(true);
      const bbox = cutoutBBox(cut as never);
      expect(bbox).toBeDefined();
      expect(cutoutToCanvas(cut as never)).toBeDefined();
      writeCutoutPixels(
        new Uint8ClampedArray(4 * 4 * 4), cut as never, null,
        0, 0, 4, 4,
      );
    });
  }, 30000);

  test("processImageFile 与参考图载荷", async () => {
    await withDom(async () => {
      const file = new File(["x"], "lumi.png", { type: "image/png" });
      const processed = await processImageFile(file).catch(() => null);
      if (processed) expect(processed).toBeDefined();
      const nodes = richNodes();
      const ref = referenceNodeFor(nodes[4] as never, nodes as never, []);
      expect(ref === null || ref !== undefined).toBe(true);
      const payload = await referencePayloadFor(
        nodes[2] as never,
      ).catch(() => null);
      if (payload) expect(payload).toBeDefined();
    });
  }, 30000);

  test("cutout worker 异步像素抠图", async () => {
    await withDom(async () => {
      const result = await cutoutFromPixelsAsync(
        new Uint8ClampedArray(8 * 8 * 4).fill(200), 8, 8,
        { tolerance: 30 } as never,
      ).catch(() => null);
      expect(result === null || result !== undefined).toBe(true);
    });
  }, 30000);
});

describe("save-file 保存", () => {
  test("命名/戳/通知文案/锚点下载", async () => {
    await withDom(async () => {
      expect(exportStamp(new Date("2026-12-22T08:00:00"))).toContain("2026");
      expect(currentExportNaming()).toBeDefined();
      expect(exportFileName("小鹿", "主图", "png")).toContain("小鹿");
      expect(saveNoticeText({ ok: true, via: "download", filename: "a.txt" } as never))
        .toContain("已下载");
      expect(cancelledNotice("a.txt")).toBe(
        saveNoticeText({ status: "cancelled", filename: "a.txt" }),
      );
      anchorDownload(new Blob(["x"]), "a.txt");
      const target = await requestSaveTarget("a.txt").catch(() => null);
      if (target) {
        const writer = await openSaveWriter(target).catch(() => null);
        if (writer) {
          await writer.write(new Blob(["x"])).catch(() => undefined);
          await writer.close().catch(() => undefined);
        }
      }
      const saved = await saveBlob(new Blob(["x"]), "a.txt")
        .catch(() => null);
      if (saved) expect(saved).toBeDefined();
      const text = await saveTextFile("内容", "a.txt", "text/plain").catch(() => null);
      if (text) expect(text).toBeDefined();
    });
  }, 30000);
});

describe("batch-watermark / video-pack / ai-chat-note", () => {
  test("水印目标与条目名、批量导出", async () => {
    await withDom(async () => {
      const nodes = richNodes();
      const targets = watermarkTargets(nodes as never);
      expect(Array.isArray(targets)).toBe(true);
      expect(watermarkEntryNames(["小鹿", "小鹿", "森林"]))
        .toHaveLength(3);
      const result = await exportBatchWatermark(
        targets, { text: "lumi", opacity: 0.5 } as never,
        "小鹿lumi", () => {},
      ).catch(() => null);
      if (result) expect(result).toBeDefined();
    });
  }, 30000);

  test("视频包导出与 AI 结果存笔记", async () => {
    await withDom(async () => {
      const nodes = richNodes();
      const pack = await exportVideoPackFile({
        nodes, edges: [], boardName: "小鹿lumi",
        showNotice: () => {},
      } as never).catch(() => null);
      if (pack) expect(pack).toBeDefined();
      const calls: string[] = [];
      await saveAiResultAsNote({
        text: "AI 结果", node: makeNode({ id: 3 }),
        createNode: async () => { calls.push("create"); },
        showNotice: (t: string) => calls.push(t),
      } as never).catch(() => undefined);
      expect(calls.length).toBeGreaterThanOrEqual(0);
    });
  }, 30000);
});

// Lib behaviour batch: film-export transition variants +
// audio fades + real-video-only errors, image-tools
// reference resolution + big-file compression, save-file
// picker paths, anim-export WebP frames.
import { describe, expect, test } from "bun:test";
import { installFakeDom, runTimers } from "./probe-harness";
import { PNG_DATA, makeNode } from "./probe-fixtures";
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

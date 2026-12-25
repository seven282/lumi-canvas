// v1.3.9 round (review-driven): the ten >700-line files split
// under the tightened 700-line cap, plus the two queued features —
// 参考图标注 (annotation circles ride into generation + export) and
// 批量压缩 (batch re-encode ZIP with honest size reporting).
import { describe, expect, test } from "bun:test";
import { read, root } from "./source-read";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  annotationNoteLines,
  annotationRegionLabel,
  drawAnnotationMarks,
  referenceAnnotationInstruction,
  type AnnotationMarkCtx,
} from "../client/src/lib/reference-annotations";
import {
  COMPRESS_PRESETS,
  compressEntryNames,
  compressTargets,
  exportBatchCompress,
  formatBytes,
  savedPercent,
  scaledSize,
} from "../client/src/lib/batch-compress";
import {
  referenceImageSchema,
  withReferenceAnnotations,
} from "../server/src/core";


describe("工程：行数上限（v1.4.0 再收紧到 600）", () => {
  test("全部源文件 ≤600 行，目录护栏已收紧到 600", () => {
        const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
      );
    const files = [...walk("client/src"), ...walk("server/src")].filter((f) =>
      /\.(ts|tsx)$/.test(f),
    );
    expect(files.length).toBeGreaterThan(290);
    for (const f of files) {
      expect(read(f).split("\n").length - 1, f).toBeLessThanOrEqual(600);
    }
    const lint = read("scripts/lint-file-ratchets.mjs"); // #521 ratchets split out of lint.mjs
    expect(lint).toContain('["client/src/components/", 600]');
    expect(lint).toContain('["client/src/hooks/", 600]');
    expect(lint).toContain('["client/src/lib/", 600]');
    expect(lint).toContain('["server/src/", 600]');
    expect(lint).not.toContain(", 700]");
    expect(lint).not.toContain(", 800]");
  });

  test("拆出的新模块存在且原文件再导出/引用（不回填）", () => {
    // Review #350 v1.6.54: lib/core.ts split by domain and deleted.
    expect(existsSync(new URL("../client/src/lib/core.ts", import.meta.url))).toBe(false);
    expect(read("client/src/lib/ui-design.ts")).toContain(
      'from "./ui-components"',
    );
    expect(read("server/src/shared.ts")).toContain(
      'from "./shared-generation"',
    );
    // v1.7.10 dedup: re-export shim removed; consumers import the split module directly.
    expect(read("client/src/hooks/useLottieAndImport.ts")).toContain(
      'from "../components/panels/AnimLottieSections"',
    );
    expect(read("client/src/components/panels/AnimSections.tsx")).not.toContain(
      "function LottiePlayer",
    );
    expect(read("client/src/hooks/useCanvasPointer.ts")).toContain(
      'from "./useCanvasPointerAux"',
    );
    expect(read("client/src/components/chrome/CanvasWorld.tsx")).toContain(
      "CanvasEdgeLayer",
    );
  });
});

describe("参考图标注", () => {
  const marks = [
    { x: 0.05, y: 0.05, w: 0.2, h: 0.2, note: "耳朵再小一点" },
    { x: 0.4, y: 0.4, w: 0.2, h: 0.2, note: "" },
    { x: 0.75, y: 0.8, w: 0.2, h: 0.15, note: "  鞋子\n换红色  " },
  ];

  test("位置词按九宫格中心判定，越界坐标钳制", () => {
    expect(annotationRegionLabel(marks[0]!)).toBe("左上");
    expect(annotationRegionLabel(marks[1]!)).toBe("中央");
    expect(annotationRegionLabel(marks[2]!)).toBe("右下");
    expect(
      annotationRegionLabel({ x: 0.45, y: 0.02, w: 0.1, h: 0.1, note: "" }),
    ).toBe("上中");
    expect(
      annotationRegionLabel({ x: 2, y: -1, w: 0.5, h: 0.5, note: "" }),
    ).toBe("右上");
  });

  test("编号行与圈注对应，空意见也有话，空白折叠", () => {
    expect(annotationNoteLines(marks)).toEqual([
      "1. [左上] 耳朵再小一点",
      "2. [中央] 圈住处保持与参考图一致",
      "3. [右下] 鞋子 换红色",
    ]);
  });

  test("无标注时指令为空串（未标注参考图与从前一致）", () => {
    expect(referenceAnnotationInstruction("小鹿lumi", [])).toBe("");
    const text = referenceAnnotationInstruction("小鹿lumi", marks);
    expect(text).toContain("参考图「小鹿lumi」带 3 处编号圈注");
    expect(text).toContain("1. [左上] 耳朵再小一点");
    expect(text.length).toBeLessThanOrEqual(2000);
  });

  test("编号圈烧进参考图副本：每处一个椭圆+编号徽章", () => {
    const calls: string[] = [];
    const ctx: AnnotationMarkCtx = {
      strokeStyle: "",
      fillStyle: "",
      lineWidth: 0,
      font: "",
      textAlign: "",
      textBaseline: "",
      beginPath: () => calls.push("begin"),
      ellipse: (x, y, rx, ry) => calls.push(`ellipse ${x},${y},${rx},${ry}`),
      stroke: () => calls.push("stroke"),
      arc: () => calls.push("arc"),
      fill: () => calls.push("fill"),
      fillText: (t) => calls.push(`text ${t}`),
    };
    drawAnnotationMarks(ctx, 800, 600, marks);
    expect(calls.filter((c) => c.startsWith("ellipse"))).toHaveLength(3);
    expect(calls.filter((c) => c.startsWith("text"))).toEqual([
      "text 1",
      "text 2",
      "text 3",
    ]);
  });

  test("服务端：annotations 入 schema 并拼进提示词，空则不动", () => {
    const parsed = referenceImageSchema.safeParse({
      dataBase64: "a".repeat(200),
      mimeType: "image/jpeg",
      title: "小鹿lumi",
      annotations: "参考图带 1 处编号圈注",
    });
    expect(parsed.success).toBe(true);
    const legacy = referenceImageSchema.safeParse({
      dataBase64: "a".repeat(200),
      mimeType: "image/jpeg",
    });
    expect(legacy.success).toBe(true);
    if (legacy.success) expect(legacy.data.annotations).toBe("");
    expect(withReferenceAnnotations("a deer", "")).toBe("a deer");
    expect(withReferenceAnnotations("a deer", "  耳朵\n再小  ")).toBe(
      "a deer. 耳朵 再小",
    );
    expect(
      withReferenceAnnotations("p", "x".repeat(5000)).length,
    ).toBeLessThan(1300);
  });

  test("导出资产包列出参考图标注（源码接线，CI 无 react 不直引）", () => {
    const pack = read("client/src/lib/export-pack.ts");
    expect(pack).toContain("参考图标注（${marks.length} 处");
    expect(pack).toContain("annotationNoteLines(marks)");
    expect(read("client/src/lib/image-tools.ts")).toContain(
      "drawAnnotationMarks(ctx, canvas.width, canvas.height, marks)",
    );
  });
});

describe("批量压缩", () => {
  test("长边上限只缩不放，比例保持", () => {
    expect(scaledSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(scaledSize(4000, 3000, null)).toEqual({ width: 4000, height: 3000 });
    expect(scaledSize(0, 0, 1600)).toEqual({ width: 1, height: 1 });
  });

  test("ZIP 条目名编号去重带格式扩展名", () => {
    expect(compressEntryNames(["小鹿", "小鹿", ""], "jpeg")).toEqual([
      "01-小鹿.jpg",
      "02-小鹿.jpg",
      "03-图片.jpg",
    ]);
    expect(compressEntryNames(["a/b"], "webp")[0]).toEndWith(".webp");
  });

  test("体积格式化与节省百分比（变大如实报负）", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
    expect(savedPercent(1000, 250)).toBe(75);
    expect(savedPercent(1000, 1200)).toBe(-20);
    expect(savedPercent(0, 100)).toBe(0);
  });

  test("预设齐全且只挑有图卡", () => {
    expect(COMPRESS_PRESETS.map((p) => p.key)).toEqual([
      "share",
      "archive",
      "tiny",
    ]);
    const targets = compressTargets([
      { kind: "image", title: "有图", data: {}, imageUrl: "blob:x" },
      { kind: "text", title: "文字", data: {}, imageUrl: null },
    ]);
    expect(targets).toHaveLength(1);
    expect(targets[0]?.title).toBe("有图");
  });

  test("入口只有一个：多选更多菜单，App 不新增状态行", () => {
    const bar = read("client/src/components/chrome/MultiSelectBar.tsx");
    expect(bar).toContain('onBatchImageTool("compress", selectedNodes)');
    expect(bar).toContain('onBatchImageTool("watermark", selectedNodes)');
    expect(read("client/src/App.tsx")).toContain("batchImageTool");
    expect(read("client/src/lib/help-content.ts")).toContain(
      "批量压缩",
    );
  });
  test("导出主路径：重编码打包 ZIP 并报体积（DOM 假件）", async () => {
    const g = globalThis as Record<string, unknown>;
    const saved = {
      window: g.window,
      document: g.document,
      Image: g.Image,
      fetch: g.fetch,
    };
    const downloads: string[] = [];
    g.window = { setTimeout: (fn: () => void) => setTimeout(fn, 0) };
    g.document = {
      createElement: (tag: string) =>
        tag === "canvas"
          ? {
              width: 0,
              height: 0,
              getContext: () => ({ drawImage() {}, fillRect() {}, fillStyle: "" }),
              toBlob: (cb: (b: Blob) => void, mime: string) =>
                cb(new Blob([new Uint8Array(2000)], { type: mime })),
            }
          : {
              href: "",
              download: "",
              click() {
                downloads.push(this.download);
              },
              remove() {},
            },
      body: { appendChild() {} },
    };
    g.Image = class {
      naturalWidth = 4000;
      naturalHeight = 3000;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    };
    g.fetch = async (url: string) =>
      url.includes("bad")
        ? { ok: false, blob: async () => new Blob([]) }
        : {
            ok: true,
            blob: async () =>
              new Blob([new Uint8Array(10000)], { type: "image/png" }),
          };
    const urlApi = URL as unknown as Record<string, unknown>;
    const savedCreate = urlApi.createObjectURL;
    const savedRevoke = urlApi.revokeObjectURL;
    urlApi.createObjectURL = () => "blob:fake";
    urlApi.revokeObjectURL = () => {};
    try {
      const progress: string[] = [];
      const message = await exportBatchCompress(
        [
          { kind: "image", title: "小鹿", data: {}, imageUrl: "blob:ok" },
          { kind: "image", title: "坏图", data: {}, imageUrl: "blob:bad" },
          { kind: "text", title: "文字", data: {}, imageUrl: null },
        ],
        { maxEdge: 1600, format: "jpeg", quality: 82 },
        "小鹿lumi",
        (t) => progress.push(t),
      );
      expect(message).toContain("共 1 张");
      expect(message).toContain("9.8 KB → 2.0 KB");
      expect(message).toContain("省 80%");
      expect(message).toContain("1 张失败跳过");
      expect(progress[0]).toContain("正在压缩 1/2");
      expect(downloads[0]).toContain("批量压缩");
      const empty = await exportBatchCompress(
        [{ kind: "text", title: "文字", data: {}, imageUrl: null }],
        { maxEdge: null, format: "png", quality: 90 },
        "画布",
        () => {},
      );
      expect(empty).toContain("没有图片");
    } finally {
      g.window = saved.window;
      g.document = saved.document;
      g.Image = saved.Image;
      g.fetch = saved.fetch;
      urlApi.createObjectURL = savedCreate;
      urlApi.revokeObjectURL = savedRevoke;
    }
  });
});

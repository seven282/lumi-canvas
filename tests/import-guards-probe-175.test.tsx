// v1.7.5 import guards, hook behaviour: unsupported /
// renamed / oversize files are refused before any card or
// upload, valid files still land, upload failure is honest.
import { describe, expect, test } from "bun:test";
import { mountHook95 } from "./probe95-drive";
import { useImageUpload } from "../client/src/hooks/useImageUpload";
import { useAudioUpload } from "../client/src/hooks/useAudioUpload";

type Fn = (...args: never[]) => unknown;
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4,
]);
const MP3 = new Uint8Array([
  0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6,
]);

function imageProps(notices: string[], uploads: unknown[], fail = false) {
  return {
    activeBoardId: 1,
    centerWorld: () => ({ x: 0, y: 0 }),
    fileInputRef: { current: null },
    findFreeSpot: () => ({ x: 0, y: 0 }),
    invalidateBoard: () => {},
    patchBoard: () => true,
    markFreshNode: () => {},
    revealSpot: () => {},
    setSelectedId: () => {},
    showNotice: (m: string) => { notices.push(m); },
    uploadImage: {
      mutateAsync: async (args: unknown) => {
        uploads.push(args);
        if (fail) throw new Error("upload down");
        return { imageUrl: "blob:x", thumbUrl: null, imageBlobKey: "k", thumbBlobKey: null, updatedAt: "" };
      },
    },
    uploadSpotRef: { current: null },
    uploadTargetRef: { current: 7 },
  };
}

describe("import guard hooks v1.7.5", () => {
  test("image: svg and renamed html refused pre-upload, png lands", async () => {
    const notices: string[] = [];
    const uploads: unknown[] = [];
    const h = await mountHook95(useImageUpload as Fn, imageProps(notices, uploads));
    try {
      const v = h.value() as { onFileChosen: (f: File) => Promise<boolean> };
      const svg = new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" });
      expect(await v.onFileChosen(svg)).toBe(false);
      const fake = new File(["<html>hi</html>"], "fake.png", { type: "image/png" });
      expect(await v.onFileChosen(fake)).toBe(false);
      expect(uploads.length).toBe(0);
      expect(notices.join(" ")).toContain("只支持 PNG");
      expect(notices.join(" ")).toContain("格式和扩展名对不上");
      const ok = new File([PNG], "ok.png", { type: "image/png" });
      expect(await v.onFileChosen(ok)).toBe(true);
      expect(uploads.length).toBe(1);
    } finally { h.dispose(); }
  }, 60000);

  test("image: upload failure returns false (batch counts honestly)", async () => {
    const notices: string[] = [];
    const uploads: unknown[] = [];
    const h = await mountHook95(
      useImageUpload as Fn, imageProps(notices, uploads, true));
    try {
      const v = h.value() as { onFileChosen: (f: File) => Promise<boolean> };
      const ok = new File([PNG], "ok.png", { type: "image/png" });
      expect(await v.onFileChosen(ok)).toBe(false);
      expect(uploads.length).toBe(1);
    } finally { h.dispose(); }
  }, 60000);

  test("audio: amr and renamed file refused pre-card, mp3 lands", async () => {
    const notices: string[] = [];
    const h = await mountHook95(useAudioUpload as Fn, {
      activeBoardId: 1,
      audioInputRef: { current: null },
      audioTargetRef: { current: 9 },
      centerWorld: () => ({ x: 0, y: 0 }),
      findFreeSpot: () => ({ x: 0, y: 0 }),
      invalidateBoard: () => {},
      patchBoard: () => true,
      markFreshNode: () => {},
      revealSpot: () => {},
      setSelectedId: () => {},
      showNotice: (m: string) => { notices.push(m); },
    });
    try {
      const v = h.value() as { onAudioChosen: (f: File) => Promise<boolean> };
      const amr = new File([MP3], "voice.amr", { type: "audio/amr" });
      expect(await v.onAudioChosen(amr)).toBe(false);
      const fake = new File(["not audio at all"], "fake.mp3", { type: "audio/mpeg" });
      expect(await v.onAudioChosen(fake)).toBe(false);
      expect(notices.join(" ")).toContain("请选择音频文件");
      expect(notices.join(" ")).toContain("不是有效的音频");
      const ok = new File([MP3], "ok.mp3", { type: "audio/mpeg" });
      expect(await v.onAudioChosen(ok)).toBe(true);
    } finally { h.dispose(); }
  }, 60000);
});

import { useLottieAndImport } from "../client/src/hooks/useLottieAndImport";
import { useImportFile } from "../client/src/hooks/useImportFile";

const LOTTIE = JSON.stringify({
  v: "5.7.4", fr: 30, ip: 0, op: 60, w: 200, h: 200, nm: "probe",
  layers: [{ ty: 4, nm: "l", ks: {}, shapes: [] }],
});

function lottieProps(notices: string[], extra: Record<string, unknown> = {}) {
  return {
    activeBoardId: 1,
    audioTargetRef: { current: null },
    centerWorld: () => ({ x: 0, y: 0 }),
    findFreeSpot: () => ({ x: 0, y: 0 }),
    importingRef: { current: false },
    invalidateBoard: () => {},
    patchBoard: () => true,
    logClient: () => {},
    lottieInputRef: { current: null },
    lottieTargetRef: { current: 11 },
    markFreshNode: () => {},
    onAudioChosen: async () => true,
    onFileChosen: async () => true,
    readOnly: false,
    revealSpot: () => {},
    setSelectedId: () => {},
    showNotice: (m: string) => { notices.push(m); },
    uploadTargetRef: { current: null },
    ...extra,
  };
}

describe("import guard hooks v1.7.6 coverage", () => {
  test("image/audio create-card paths land through the guard", async () => {
    const notices: string[] = [];
    const uploads: unknown[] = [];
    const img = await mountHook95(useImageUpload as Fn, {
      ...imageProps(notices, uploads),
      uploadTargetRef: { current: null },
    });
    try {
      const v = img.value() as { onFileChosen: (f: File) => Promise<boolean> };
      expect(await v.onFileChosen(
        new File([PNG], "new.png", { type: "image/png" }))).toBe(true);
      expect(uploads.length).toBe(1);
    } finally { img.dispose(); }
    const aud = await mountHook95(useAudioUpload as Fn, {
      activeBoardId: 1,
      audioInputRef: { current: null },
      audioTargetRef: { current: null },
      centerWorld: () => ({ x: 0, y: 0 }),
      findFreeSpot: () => ({ x: 0, y: 0 }),
      invalidateBoard: () => {},
      patchBoard: () => true,
      markFreshNode: () => {},
      revealSpot: () => {},
      setSelectedId: () => {},
      showNotice: (m: string) => { notices.push(m); },
    });
    try {
      const v = aud.value() as { onAudioChosen: (f: File) => Promise<boolean> };
      expect(await v.onAudioChosen(
        new File([MP3], "new.mp3", { type: "audio/mpeg" }))).toBe(true);
      const big = new File(
        [new Uint8Array(21 * 1024 * 1024)], "big.mp3", { type: "audio/mpeg" });
      expect(await v.onAudioChosen(big)).toBe(false);
      expect(notices.join(" ")).toContain("20MB");
    } finally { aud.dispose(); }
  }, 60000);

  test("lottie: dotlottie/oversize/invalid refused, valid lands", async () => {
    const notices: string[] = [];
    const h = await mountHook95(useLottieAndImport as Fn, lottieProps(notices));
    try {
      const v = h.value() as {
        onLottieChosen: (f: File) => Promise<boolean>;
        importFiles: (f: File[]) => Promise<void>;
      };
      expect(await v.onLottieChosen(
        new File(["x"], "a.lottie", { type: "application/json" }))).toBe(false);
      expect(await v.onLottieChosen(
        new File(["x"], "a.txt", { type: "text/plain" }))).toBe(false);
      expect(await v.onLottieChosen(new File(
        [new Uint8Array(9 * 1024 * 1024)], "big.json",
        { type: "application/json" }))).toBe(false);
      expect(await v.onLottieChosen(
        new File(["{\"nope\":1}"], "bad.json", { type: "application/json" })))
        .toBe(false);
      expect(await v.onLottieChosen(
        new File([LOTTIE], "ok.json", { type: "application/json" }))).toBe(true);
      expect(notices.join(" ")).toContain("8MB");
      // Batch: unsupported counted as skipped, supported imported.
      await v.importFiles([
        new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }),
        new File([PNG], "ok.png", { type: "image/png" }),
        new File(["x"], "a.lottie", { type: "" }),
      ]);
      expect(notices.join(" ")).toContain("跳过 1 个不支持的文件");
      await v.importFiles([new File(["x"], "a.zip", { type: "application/zip" })]);
      expect(notices.join(" ")).toContain("没有可导入的文件");
    } finally { h.dispose(); }
    const ro: string[] = [];
    const h2 = await mountHook95(
      useLottieAndImport as Fn, lottieProps(ro, { readOnly: true }));
    try {
      const v = h2.value() as { importFiles: (f: File[]) => Promise<void> };
      await v.importFiles([new File([PNG], "ok.png", { type: "image/png" })]);
      expect(ro.join(" ")).toContain("只读模式不能导入");
    } finally { h2.dispose(); }
  }, 60000);

  test("project import: invalid refused before board, valid lands", async () => {
    const notices: string[] = [];
    let boardId: number | null = null;
    const h = await mountHook95(useImportFile as Fn, {
      exportBusy: null,
      invalidateWorkspace: () => {},
      setExportBusy: () => {},
      setBoardId: (id: number | null) => { boardId = id; },
      setSelectedId: () => {},
      setSelectedEdgeId: () => {},
      setConnectFromId: () => {},
      showNotice: (m: string) => { notices.push(m); },
    });
    try {
      const v = h.value() as unknown as (f: File) => Promise<void>;
      await v(new File(["x"], "a.lottie", { type: "" }));
      await v(new File(["not json"], "a.json", { type: "application/json" }));
      await v(new File(["{\"format\":\"other\",\"nodes\":[]}"],
        "a.json", { type: "application/json" }));
      await v(new File([new Uint8Array(21 * 1024 * 1024)],
        "big.json", { type: "application/json" }));
      expect(boardId).toBeNull();
      const project = JSON.stringify({
        format: "infinite-canvas-project",
        board: { name: "探针项目" },
        nodes: [{
          id: 1, kind: "text", title: "卡", x: 0, y: 0, w: 272, h: 320,
          z: 1, color: "orange", data: { text: "hi" },
        }, { id: "bad", kind: "text" }],
        edges: [{ fromId: 1, toId: 99, label: "" }],
      });
      await v(new File([project], "p.json", { type: "application/json" }));
      expect(notices.join(" ")).toContain("已导入项目");
      expect(notices.join(" ")).toContain("上限 20MB");
    } finally { h.dispose(); }
  }, 60000);
});

describe("import guard hooks v1.7.6 margin", () => {
  test("lottie create-card path and batch overflow/importing gates", async () => {
    const notices: string[] = [];
    const h = await mountHook95(useLottieAndImport as Fn, lottieProps(notices, {
      lottieTargetRef: { current: null },
    }));
    try {
      const v = h.value() as {
        onLottieChosen: (f: File) => Promise<boolean>;
        importFiles: (f: File[]) => Promise<void>;
      };
      expect(await v.onLottieChosen(
        new File([LOTTIE], "new.json", { type: "application/json" }))).toBe(true);
      const many = Array.from({ length: 65 }, (_, i) =>
        new File([PNG], `p${i}.png`, { type: "image/png" }));
      await v.importFiles(many);
      expect(notices.join(" ")).toContain("超过单批上限");
    } finally { h.dispose(); }
    const busy: string[] = [];
    const h2 = await mountHook95(useLottieAndImport as Fn, lottieProps(busy, {
      importingRef: { current: true },
    }));
    try {
      const v = h2.value() as { importFiles: (f: File[]) => Promise<void> };
      await v.importFiles([new File([PNG], "ok.png", { type: "image/png" })]);
      expect(busy.join(" ")).toContain("正在导入上一批");
    } finally { h2.dispose(); }
  }, 60000);

  test("project import: canvas, zip guards and node cap", async () => {
    const notices: string[] = [];
    const h = await mountHook95(useImportFile as Fn, {
      exportBusy: null,
      invalidateWorkspace: () => {},
      setExportBusy: () => {},
      setBoardId: () => {},
      setSelectedId: () => {},
      setSelectedEdgeId: () => {},
      setConnectFromId: () => {},
      showNotice: (m: string) => { notices.push(m); },
    });
    try {
      const v = h.value() as unknown as (f: File) => Promise<void>;
      const canvas = JSON.stringify({
        nodes: [{ id: "a", type: "text", text: "hi", x: 0, y: 0, width: 200, height: 100 }],
        edges: [],
      });
      await v(new File([canvas], "board.canvas", { type: "" }));
      await v(new File(["not a zip"], "pack.zip", { type: "application/zip" }));
      const overCap = JSON.stringify({
        format: "infinite-canvas-project",
        nodes: Array.from({ length: 5001 }, (_, i) => ({
          id: i + 1, kind: "text", title: "t", x: 0, y: 0, w: 272, h: 320,
          z: 1, color: "orange", data: {},
        })),
        edges: [],
      });
      await v(new File([overCap], "big.json", { type: "application/json" }));
      await v(new File(["{\"format\":\"infinite-canvas-project\",\"nodes\":[]}"],
        "empty.json", { type: "application/json" }));
      const joined = notices.join(" ");
      expect(joined).toContain("已导入 JSON Canvas");
      expect(joined).toContain("超出导入上限");
      expect(joined).toContain("没有可导入的卡片");
    } finally { h.dispose(); }
  }, 60000);
});

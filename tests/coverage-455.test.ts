// Coverage round 455-458/461 + 472/473/475/476 regressions: behaviour tests
// for previously 0% pure-logic packs (prompt/comfy/export), fake-ctx canvas
// painters, server generation composition + vendor parsers + ai-ui branches.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import type { CanvasEdge, CanvasNode } from "../client/src/lib/types";
import { adapterPack, characterPack, editShotsOf, frameTitlesOf, shotVideoPrompt } from "../client/src/lib/prompt-pack";
import { buildComfyWorkflow, numVal, oneOf } from "../client/src/lib/comfy-workflow";
import { buildCsv, buildMarkdownPack, buildProjectData, buildPromptsText, buildShotPromptPack, buildStoryboardCsv } from "../client/src/lib/export-pack";
import { drawOverlaysOnCanvas } from "../client/src/lib/overlay-canvas";
import { paintBrushStrokes } from "../client/src/lib/brush-paint";
import { imageExt, roundRectPath, truncateToWidth, wrapToLines } from "../client/src/lib/image-canvas";
import { collectDroppedFiles } from "../client/src/lib/drop-files";
import { isBigBoard, nextViewportSeed, shouldFetchViewport, sliceToBoardData, type ViewportSlice } from "../client/src/lib/viewport-merge";
import { historyBudgetFor, snapshotBytes, trimHistoryStacks } from "../client/src/hooks/useHistory";
import { offlineCacheCapFor } from "../client/src/lib/offline-cache";
import { composeGeneration, referenceDescCache, referencePromptSuffix } from "../server/src/shared-generation";
import { customVideo, hailuo, kling, seedance, veo, vidu, wanxiang } from "../server/src/video-byok-vendors";
import { aiUiActions } from "../server/src/actions/ai-ui";

function node(patch: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "note", title: "卡", x: 0, y: 0, w: 240, h: 200,
    z: 1, color: "orange", data: {}, imageUrl: null, thumbUrl: null,
    imageBlobKey: null, thumbBlobKey: null,
    updatedAt: "2026-12-21T00:00:00.000Z", ...patch,
  } as CanvasNode;
}
const edge = (id: number, fromId: number, toId: number): CanvasEdge =>
  ({ id, fromId, toId, label: "" }) as CanvasEdge;

const character = node({ id: 2, kind: "character", title: "小鹿", data: {
  role: "主角", prompt: "奶油色毛绒小鹿", negative: "长手臂", appearance: "圆脸",
  outfit: "无围巾", vibe: "治愈", style: "3D plush", consistency: "头身比2:1", locked: "1",
} });
const shot = node({ id: 3, kind: "shot", title: "镜头1", data: {
  prompt: "挥爪", scene: "草地", action: "打招呼", dialogue: "你好", duration: "5秒",
  shotSize: "中景", angle: "平视", camera: "缓推", lens: "35mm", lighting: "晨光",
  beats: "抬爪", sound: "鸟鸣", transition: "切", negative: "模糊",
  firstFrameId: "4", lastFrameId: "99", seq: "1",
} });
const frame = node({ id: 4, kind: "image", title: "首帧图" });
const promptCard = node({ id: 5, kind: "prompt", title: "提示", data: { prompt: "暖色调" } });
const audio = node({ id: 6, kind: "audio", title: "旁白", data: { durationSec: "5", note: "轻快", transcript: "你好呀" } });
const subject = node({ id: 7, kind: "subject", title: "主体鹿", data: { prompt: "小鹿主体", refIds: "4,404" } });
const ipadapter = node({ id: 8, kind: "ipadapter", title: "适配", data: {
  preset: "PLUS", weight: "9", weightType: "linear", imageName: "ref.png", note: "备注",
} });
const instant = node({ id: 9, kind: "instantid", title: "脸", data: { provider: "BAD", ipWeight: "x" } });
const board = [character, shot, frame, promptCard, audio, subject, ipadapter, instant];
const edges = [edge(1, 3, 2), edge(2, 3, 6), edge(3, 8, 2)];
const linkedChars = (id: number) => (id === 3 ? [character] : []);
const linkedPrompts = (id: number) => (id === 3 ? [promptCard] : []);

describe("prompt-pack", () => {
  test("adapterPack both kinds, defaults and notes", () => {
    expect(adapterPack(ipadapter)).toContain("IP-Adapter：适配");
    expect(adapterPack(ipadapter)).toContain("参考图：ref.png");
    expect(adapterPack(node({ kind: "instantid", title: "" }))).toContain("InstantID：未命名");
    expect(adapterPack(instant)).toContain("provider：BAD");
  });
  test("characterPack title/no-title/locked/empty", () => {
    const pack = characterPack("小鹿", character.data);
    expect(pack).toContain("小鹿（主角）");
    expect(pack).toContain("已锁定");
    expect(characterPack("小鹿", character.data, false)).toContain("定位：主角");
    expect(characterPack("", {})).toBe("未命名");
    expect(characterPack("x", {}, false)).toBe("");
  });
  test("shotVideoPrompt generic, scene-only and model paths", () => {
    const generic = shotVideoPrompt(shot, [character], [promptCard], { first: "首帧图" });
    expect(generic).toContain("挥爪");
    expect(generic).toContain("一致性规则（小鹿）");
    expect(generic).toContain("首帧参考：「首帧图」");
    const sceneOnly = shotVideoPrompt(
      node({ kind: "shot", data: { scene: "森林", action: "跑", dialogue: "走" } }), []);
    expect(sceneOnly).toContain("场景：森林");
    expect(sceneOnly).toContain("台词：「走」");
    const model = shotVideoPrompt(
      node({ kind: "shot", data: { ...shot.data, model: "kling" } }), [character]);
    expect(model.length).toBeGreaterThan(0);
  });
  test("frameTitlesOf + editShotsOf", () => {
    expect(frameTitlesOf(shot, board)).toEqual({ first: "首帧图", last: undefined });
    expect(frameTitlesOf(node({ data: { firstFrameId: "x", lastFrameId: "-1" } }), board))
      .toEqual({ first: undefined, last: undefined });
    const rows = editShotsOf(board, edges, linkedChars);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.subjects).toEqual(["小鹿"]);
    expect(rows[0]?.durationSec).toBe(5);
    expect(rows[0]?.audios[0]?.title).toBe("旁白");
    expect(editShotsOf([], [], linkedChars)).toEqual([]);
  });
});

describe("comfy-workflow", () => {
  test("numVal/oneOf clamp and fall back", () => {
    expect(numVal(" 2.5 ", 0, 0, 2)).toBe(2);
    expect(numVal("x", 7, 0, 9)).toBe(7);
    expect(numVal(undefined, 7, 0, 9)).toBe(7);
    expect(numVal("-3", 0, 0, 9)).toBe(0);
    expect(oneOf("CPU", ["CPU", "CUDA"], "CUDA")).toBe("CPU");
    expect(oneOf("bad", ["CPU"], "CUDA")).toBe("CUDA");
    expect(oneOf(undefined, ["CPU"], "CUDA")).toBe("CUDA");
  });
  test("workflow structure: nodes, links resolve, adapters chained", () => {
    const wf = buildComfyWorkflow("小鹿项目", board, edges) as {
      nodes: { id: number; type: string; inputs: { link: number | null }[];
        outputs: { links: number[] | null }[] }[];
      links: [number, number, number, number, number, string][];
    };
    expect(wf.nodes.length).toBeGreaterThan(5);
    const ids = new Set(wf.nodes.map((n) => n.id));
    for (const [, from, , to] of wf.links) {
      expect(ids.has(from)).toBe(true);
      expect(ids.has(to)).toBe(true);
    }
    const types = wf.nodes.map((n) => n.type);
    expect(types.some((t) => t.includes("IPAdapter"))).toBe(true);
    expect(types.some((t) => t.includes("InstantID"))).toBe(true);
  });
  test("empty board still yields a runnable skeleton", () => {
    const wf = buildComfyWorkflow("", [], []) as { nodes: unknown[]; links: unknown[] };
    expect(wf.nodes.length).toBeGreaterThan(0);
    expect(Array.isArray(wf.links)).toBe(true);
  });
});

describe("export-pack", () => {
  test("markdown/prompts/project/csv packs carry card content", () => {
    const md = buildMarkdownPack("项目", board, linkedChars, new Map([[2, "deer.png"]]), edges);
    expect(md).toContain("# 项目 · 人物资产包");
    expect(md).toContain("小鹿");
    expect(md).toContain("deer.png");
    expect(buildMarkdownPack("空", [], linkedChars)).toContain("# 空");
    const prompts = buildPromptsText("项目", board, linkedChars);
    expect(prompts).toContain("提示词汇总");
    expect(prompts).toContain("小鹿主体");
    const data = buildProjectData("项目", board, edges, new Map([[4, "f.png"]]));
    expect(data.format).toBe("infinite-canvas-project");
    expect(JSON.stringify(data)).toContain("f.png");
    const csv = buildCsv(board, linkedChars);
    expect(csv.split("\n").length).toBeGreaterThan(board.length);
    expect(csv).toContain("小鹿");
    const sb = buildStoryboardCsv(board, linkedChars, linkedPrompts, edges);
    expect(sb).toContain("镜号");
    expect(sb).toContain("镜头1");
    const pack = buildShotPromptPack("项目", board, linkedChars, linkedPrompts, edges);
    expect(pack).toContain("镜头1");
    expect(buildShotPromptPack("空", [], linkedChars, linkedPrompts)).toContain("空");
  });
});

function fakeCtx() {
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, prop) => {
      if (prop === "measureText") return (s: string) => ({ width: s.length * 10 });
      return (..._a: unknown[]) => { calls.push(String(prop)); };
    },
    set: () => true,
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("canvas painters (fake ctx)", () => {
  test("drawOverlaysOnCanvas shapes, text, hidden skipped", () => {
    const layers = JSON.stringify([
      { id: "a", type: "shape", shapeType: "ellipse", fill: "#f00", strokeColor: "#00f", strokeWidth: 2, shadow: 6 },
      { id: "b", type: "shape", shapeType: "arrow", fill: "#0f0", strokeColor: "#000", strokeWidth: 2 },
      { id: "c", type: "shape", shapeType: "triangle", fill: "#ff0" },
      { id: "d", type: "shape", shapeType: "diamond", fill: "#0ff" },
      { id: "e", type: "shape", shapeType: "rect", fill: "#f0f" },
      { id: "f", type: "text", text: "小鹿\n你好", bg: "#ffffff", textStroke: true },
      { id: "g", type: "text", text: "弯曲字", curve: 0.5, strokeTextWidth: 2 },
      { id: "h", type: "text", text: "隐藏", hidden: true },
      { id: "i", type: "text", text: "   " },
    ]);
    const { ctx, calls } = fakeCtx();
    drawOverlaysOnCanvas(ctx, node({ kind: "image", data: { layers } }), 0, 0, 400, 300);
    expect(calls).toContain("ellipse");
    expect(calls).toContain("fillText");
    expect(calls.filter((c) => c === "save").length).toBeGreaterThan(5);
    const empty = fakeCtx();
    drawOverlaysOnCanvas(empty.ctx, node({ kind: "image", data: {} }), 0, 0, 100, 100);
    expect(empty.calls).not.toContain("fillText");
  });
  test("paintBrushStrokes paint/erase/mask/single-point", () => {
    const { ctx, calls } = fakeCtx();
    paintBrushStrokes(ctx, 200, 100, [
      { color: "#f00", size: 0.05, erase: false, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
      { color: "#00f", size: 0.02, erase: true, points: [{ x: 0.5, y: 0.5 }] },
    ]);
    expect(calls).toContain("stroke");
    expect(calls).toContain("arc");
    paintBrushStrokes(ctx, 200, 100, [
      { color: "#f00", size: 0.05, erase: true, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
    ], true);
    paintBrushStrokes(ctx, 200, 100, []);
  });
  test("image-canvas helpers", () => {
    expect(imageExt("image/png", "x")).toBe("png");
    expect(imageExt("image/jpeg", "x")).toBe("jpg");
    expect(imageExt("", "a.webp?v=1")).toBe("webp");
    const { ctx, calls } = fakeCtx();
    roundRectPath(ctx, 0, 0, 100, 50, 10);
    expect(calls.length).toBeGreaterThan(0);
    expect(truncateToWidth(ctx, "abcdef", 35)).toContain("…");
    expect(truncateToWidth(ctx, "ab", 100)).toBe("ab");
    expect(wrapToLines(ctx, "abcdefghij klmnop", 35, 3).length).toBeGreaterThan(1);
    expect(wrapToLines(ctx, "  ", 35, 3)).toEqual([]);
  });
  test("collectDroppedFiles flat + folder walk, hidden skipped", async () => {
    const f1 = new File(["x"], "a.png");
    const flat = { items: [], files: [f1] } as unknown as DataTransfer;
    expect(await collectDroppedFiles(flat)).toEqual([f1]);
    const fileEntry = (name: string) => ({
      isFile: true, isDirectory: false,
      file: (ok: (f: File) => void) => ok(new File(["x"], name)),
    });
    let read = 0;
    const dirEntry = {
      isFile: false, isDirectory: true,
      createReader: () => ({
        readEntries: (ok: (e: unknown[]) => void) => {
          read += 1;
          ok(read === 1 ? [fileEntry("b.png"), fileEntry(".hidden")] : []);
        },
      }),
    };
    const dt = {
      items: [{ kind: "file", webkitGetAsEntry: () => dirEntry }, { kind: "string" }],
      files: [],
    } as unknown as DataTransfer;
    const got = await collectDroppedFiles(dt);
    expect(got.map((f) => f.name)).toEqual(["b.png"]);
  });
});

describe("472/473/475/476 regressions", () => {
  test("big-board threshold + slice marked truncated", () => {
    expect(isBigBoard(400)).toBe(false);
    expect(isBigBoard(401)).toBe(true);
    expect(isBigBoard(null)).toBe(false);
    const slice = { nodes: [character], edges: [], rev: 3, totalInRect: 900,
      totalNodes: 900, totalEdges: 10 } as unknown as ViewportSlice;
    const data = sliceToBoardData(slice);
    expect(data.truncated).toBe(true);
    expect(data.rev).toBe(3);
  });
  test("473 seed: whole board no duplicate fetch, pan-out after rev move fetches", () => {
    const visible = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    const gate = (last: ReturnType<typeof nextViewportSeed>, rect = visible) =>
      shouldFetchViewport({ boardId: 1, lastBoardId: last.boardId, lastRect: last.rect,
        visibleRect: rect, panning: false, mutating: 0, online: true,
        boardLoaded: true, queuedEdits: 0, hasOverrides: false });
    let last = nextViewportSeed({ boardId: null, rect: null, seededRev: null },
      { boardId: 1, boardRev: 5, wholeBoard: true, expandedRect: visible });
    expect(gate(last)).toBe(false);
    // Fit/pan within the whole loaded board still no fetch.
    expect(gate(last, { minX: 5000, minY: 0, maxX: 6000, maxY: 100 })).toBe(false);
    // Rev moves (edit/refetch): seed shrinks, pan-out fetches again.
    last = nextViewportSeed(last,
      { boardId: 1, boardRev: 6, wholeBoard: true, expandedRect: visible });
    expect(gate(last)).toBe(false);
    expect(gate(last, { minX: 500, minY: 0, maxX: 600, maxY: 100 })).toBe(true);
    // Truncated board never seeds.
    const unseeded = nextViewportSeed({ boardId: null, rect: null, seededRev: null },
      { boardId: 1, boardRev: 5, wholeBoard: false, expandedRect: visible });
    expect(gate(unseeded)).toBe(true);
  });
  test("475 shared history budget, low-memory tier", () => {
    expect(historyBudgetFor(false)).toBe(24_000_000);
    expect(historyBudgetFor(true)).toBe(10_000_000);
    expect(historyBudgetFor(false, 4)).toBe(10_000_000);
    expect(historyBudgetFor(false, 8)).toBe(24_000_000);
    const snap = (title: string) => ({ nodes: [node({ title, data: { text: "x".repeat(500) } })], edges: [] });
    const a = snap("a"); const b = snap("b"); const c = snap("c");
    const budget = snapshotBytes(a) + snapshotBytes(b);
    const [past, future] = trimHistoryStacks([a, b], [c], budget);
    expect(past.length + future.length).toBe(2);
    expect(past).toEqual([b]); // oldest past shed first
    expect(trimHistoryStacks([], [c], 1)).toEqual([[], [c]]); // lone step kept
    expect(trimHistoryStacks([a], [], budget)).toEqual([[a], []]);
  });
  test("476 offline cache cap by pointer", () => {
    expect(offlineCacheCapFor(true)).toBe(1_000_000);
    expect(offlineCacheCapFor(false)).toBe(2_500_000);
  });
});

describe("shared-generation compose + reference suffix", () => {
  const row = (patch: Record<string, unknown>) => ({
    id: 1, boardId: 1, kind: "character", title: "小鹿", x: 0, y: 0, w: 1, h: 1,
    z: 1, color: "orange", data: "{}", imageBlobKey: null, thumbBlobKey: null,
    createdAt: "", updatedAt: "", ...patch,
  });
  const ctxWith = (nodes: unknown[], edgesRows: unknown[], inference?: unknown) => ({
    db: () => {
      const queues = [nodes, edgesRows];
      return { select: () => ({ from: () => ({ where: async () => queues.shift() ?? [] }) }) };
    },
    inference,
  }) as never;
  test("character/subject, shot, image/prompt and error kinds", async () => {
    const char = row({ data: JSON.stringify({ prompt: "毛绒小鹿", locked: "1", consistency: "2:1", negative: "长臂" }) });
    const out = await composeGeneration(ctxWith([char], []), char as never, "挥爪", undefined);
    expect(out.prompt).toContain("毛绒小鹿");
    expect(out.orientation).toBe("portrait");
    expect(out.resultTitle).toContain("挥爪");
    const empty = row({ data: "{}" });
    await expect(composeGeneration(ctxWith([empty], []), empty as never, "", undefined))
      .rejects.toThrow("先在人物卡");
    const shotRow = row({ id: 3, kind: "shot", title: "镜", data: JSON.stringify({ scene: "草地", firstFrameId: "4" }) });
    const linked = [shotRow, char, row({ id: 4, kind: "image", title: "首帧" }),
      row({ id: 6, kind: "audio", title: "旁白", data: JSON.stringify({ durationSec: "5" }) }),
      row({ id: 5, kind: "prompt", title: "提", data: JSON.stringify({ prompt: "暖色" }) })];
    const shotOut = await composeGeneration(
      ctxWith(linked, [{ fromId: 3, toId: 1 }, { fromId: 6, toId: 3 }, { fromId: 3, toId: 5 }]),
      shotRow as never, "", "square");
    expect(shotOut.orientation).toBe("square");
    expect(shotOut.prompt).toContain("草地");
    expect(shotOut.prompt).toContain("首帧");
    const bareShot = row({ kind: "shot", data: "{}" });
    await expect(composeGeneration(ctxWith([bareShot], []), bareShot as never, "", undefined))
      .rejects.toThrow("先在镜头卡");
    const img = row({ kind: "image", title: "参考图", data: "{}" });
    await expect(composeGeneration(ctxWith([img], []), img as never, "", undefined))
      .rejects.toThrow("先在侧边栏");
    const imgOut = await composeGeneration(ctxWith([img], []), img as never, "换背景", undefined);
    expect(imgOut.resultTitle).toBe("换背景");
    const note = row({ kind: "note" });
    await expect(composeGeneration(ctxWith([note], []), note as never, "x", undefined))
      .rejects.toThrow("不能直接生成");
  });
  test("referencePromptSuffix none/cache/inference/failure", async () => {
    expect(await referencePromptSuffix(ctxWith([], []), undefined, "p"))
      .toEqual({ prompt: "p", referenceUsed: false, referenceDesc: "" });
    const ref = { dataBase64: "QUJD".repeat(40), mimeType: "image/png" as const, title: "小鹿" };
    const ok = ctxWith([], [], { complete: async () => "  cream plush deer, round face  " });
    const first = await referencePromptSuffix(ok, ref, "base");
    expect(first.referenceUsed).toBe(true);
    expect(first.referenceDesc).toContain("cream plush");
    const cached = await referencePromptSuffix(ctxWith([], []), ref, "base2");
    expect(cached.referenceUsed).toBe(true);
    referenceDescCache.clear();
    const bad = ctxWith([], [], { complete: async () => { throw new Error("down"); } });
    const failed = await referencePromptSuffix(bad,
      { ...ref, dataBase64: "REVG".repeat(40), annotations: "圈1是耳朵" }, "base");
    expect(failed.referenceDesc).toBe("");
    expect(failed.prompt).toContain("耳朵");
  });
});

describe("video vendor parsers + bare creates", () => {
  const cfg = { baseUrl: "https://v.example.com/", model: " m ", apiKey: " key " };
  const input = { prompt: "p", negative: "n", durationSec: 7,
    firstFrame: { base64: "QQ==", mime: "image/png" }, refs: [], subjectText: "鹿" };
  test("every adapter creates + polls a request without refs/last frame", async () => {
    for (const a of [kling, seedance, vidu, wanxiang, hailuo, veo, customVideo]) {
      const req = await a.create(cfg as never, input as never);
      expect(req.url).toContain("https://v.example.com");
      const poll = await a.poll(cfg as never, "task/1", false);
      expect(poll.method).toBe("GET");
    }
    await expect(veo.poll(cfg as never, "../etc", false)).rejects.toThrow();
    expect(veo.downloadHeaders?.(cfg as never)).toEqual({ "x-goog-api-key": "key" });
    const fileReq = await hailuo.resolveFile?.(cfg as never, "f1");
    expect(fileReq?.url).toContain("file_id=f1");
  });
  test("parseCreate/parsePoll success, failure, running, garbage", () => {
    expect(kling.parseCreate({ data: { task_id: "k1" } })).toBe("k1");
    expect(kling.parsePoll({ data: { task_status: "succeed", task_result: { videos: [{ url: "u" }] } } }))
      .toEqual({ status: "succeeded", videoUrl: "u" });
    expect(kling.parsePoll({ data: { task_status: "succeed" } }).status).toBe("failed");
    expect(kling.parsePoll({ data: { task_status: "failed", task_status_msg: "bad" } }))
      .toEqual({ status: "failed", error: "bad" });
    expect(kling.parsePoll(null)).toEqual({ status: "running" });
    expect(seedance.parseCreate({ id: "s1" })).toBe("s1");
    expect(seedance.parsePoll({ status: "succeeded", content: { video_url: "u" } }).status).toBe("succeeded");
    expect(seedance.parsePoll({ status: "cancelled", error: { message: "c" } }))
      .toEqual({ status: "failed", error: "c" });
    expect(seedance.parsePoll({ status: "queued" })).toEqual({ status: "running" });
    expect(vidu.parseCreate({ id: "v1" })).toBe("v1");
    expect(vidu.parsePoll({ state: "success", creations: [{ url: "u" }] }).status).toBe("succeeded");
    expect(vidu.parsePoll({ state: "fail", err_code: "E1" })).toEqual({ status: "failed", error: "E1" });
    expect(wanxiang.parseCreate({ output: { task_id: "w1" } })).toBe("w1");
    expect(wanxiang.parsePoll({ output: { task_status: "SUCCEEDED", video_url: "u" } }).status).toBe("succeeded");
    expect(wanxiang.parsePoll({ output: { task_status: "UNKNOWN" } }).status).toBe("failed");
    expect(wanxiang.parsePoll({ output: { task_status: "RUNNING" } })).toEqual({ status: "running" });
    expect(hailuo.parseCreate({ task_id: "h1", base_resp: { status_code: 0 } })).toBe("h1");
    expect(() => hailuo.parseCreate({ base_resp: { status_code: 100, status_msg: "no" } })).toThrow("no");
    expect(hailuo.parsePoll({ status: "Success", file_id: 42 }))
      .toEqual({ status: "succeeded-file", fileId: "42" });
    expect(hailuo.parsePoll({ status: "Success" }).status).toBe("failed");
    expect(hailuo.parsePoll({ status: "Fail" }).status).toBe("failed");
    expect(hailuo.parseFile?.({ file: { download_url: "u" } })).toBe("u");
    expect(veo.parseCreate({ name: "operations/1" })).toBe("operations/1");
    expect(veo.parsePoll({ done: false })).toEqual({ status: "running" });
    expect(veo.parsePoll({ done: true, error: { message: "e" } }))
      .toEqual({ status: "failed", error: "e" });
    expect(veo.parsePoll({ done: true, response: { generateVideoResponse:
      { generatedSamples: [{ video: { uri: "u" } }] } } }).status).toBe("succeeded");
    expect(veo.parsePoll({ done: true })).toEqual({ status: "failed", error: "video:no-video-url" });
    expect(customVideo.parseCreate({ task_id: "c1" })).toBe("c1");
    expect(customVideo.parsePoll({ status: "COMPLETED", data: [{ url: "u" }] }).status).toBe("succeeded");
    expect(customVideo.parsePoll({ status: "error" }).status).toBe("failed");
    expect(customVideo.parsePoll({})).toEqual({ status: "running" });
    expect(() => kling.parseCreate({})).toThrow();
  });
});

describe("ai-ui actions branches", () => {
  function makeCtx(plan: unknown) {
    const sqlite = new Database(":memory:");
    applyMigrations(sqlite);
    const db = drizzle(sqlite);
    const sent: string[] = [];
    const ctx = {
      db: () => db, viewer: { source: "cloudflare", isOwner: true },
      blobs: { put: async () => {}, getUrl: async (k: string) => `blob://${k}`,
        delete: async () => {}, list: async () => [] },
      inference: { complete: async () => plan },
      agent: { spawnTask: async (msg: string) => { sent.push(msg); return { ok: true }; } },
      invalidateQueries: () => {},
    };
    return { ctx, sqlite, sent };
  }
  type AnyAction = { request: { parse: (a: unknown) => never };
    handler: (c: never, a: never) => Promise<never> };
  const call = (action: unknown, ctx: unknown, args: unknown) => {
    const a = action as AnyAction;
    return a.handler(ctx as never, a.request.parse(args));
  };
  const el = (type: string, text: string, y: number, h: number) => ({
    type, name: text, text, x: 16, y, w: 358, h, fill: "", color: "",
    fontSize: 17, weight: 400, align: "left", items: [], rows: [], data: [],
    chartKind: "bar", checked: false, icon: "",
  });
  const plan = { name: "健康首页", primary: "#34c759", elements: [
    el("text", "今天", 60, 40), el("card", "步数", 120, 100), el("button", "开始", 240, 50),
  ] };
  test("generate/revise/critique ui design + kind guards", async () => {
    const { ctx, sqlite } = makeCtx(plan);
    sqlite.exec("INSERT INTO boards (id,name,created_at,updated_at) VALUES (1,'项目',1000,1000)");
    const gen = await call(aiUiActions.generateUiDesign, ctx,
      { instruction: "做健康首页", preset: "phone", theme: "ios-light" }) as { elementCount: number };
    expect(gen.elementCount).toBeGreaterThan(0);
    sqlite.exec(`INSERT INTO nodes (id,board_id,kind,title,x,y,w,h,z,color,data,created_at,updated_at)
      VALUES (1,1,'ui','稿',0,0,390,844,1,'orange','{"uiDesign":"{}"}',1000,1000),
             (2,1,'note','便签',0,0,100,100,1,'orange','{}',1000,1000)`);
    const revised = await call(aiUiActions.reviseUiDesign, ctx,
      { nodeId: 1, instruction: "标题放大" }) as { designJson: string };
    expect(revised.designJson.length).toBeGreaterThan(0);
    await expect(call(aiUiActions.reviseUiDesign, ctx, { nodeId: 2, instruction: "改大" }))
      .rejects.toThrow("不是 UI 设计卡");
    const crit = makeCtx({ summary: "不错", findings: [
      { severity: "low", title: "间距", detail: "改 16" }] });
    crit.sqlite.exec(`INSERT INTO boards (id,name,created_at,updated_at) VALUES (1,'项目',1000,1000);
      INSERT INTO nodes (id,board_id,kind,title,x,y,w,h,z,color,data,created_at,updated_at)
      VALUES (1,1,'ui','稿',0,0,390,844,1,'orange','{}',1000,1000),
             (2,1,'note','便签',0,0,100,100,1,'orange','{}',1000,1000)`);
    const out = await call(aiUiActions.critiqueUiDesign, crit.ctx, { nodeId: 1 }) as { summary: string };
    expect(out.summary).toBe("不错");
    await expect(call(aiUiActions.critiqueUiDesign, crit.ctx, { nodeId: 2 }))
      .rejects.toThrow("不是 UI 设计卡");
  });
  test("sendToChat text, image, context and guard branches", async () => {
    const { ctx, sqlite, sent } = makeCtx(plan);
    sqlite.exec(`INSERT INTO boards (id,name,created_at,updated_at) VALUES (1,'项目',1000,1000);
      INSERT INTO nodes (id,board_id,kind,title,x,y,w,h,z,color,data,image_blob_key,created_at,updated_at)
      VALUES (1,1,'image','小鹿图',0,0,200,200,1,'orange','{"prompt":"小鹿"}','blob1',1000,1000),
             (2,1,'note','便签',0,0,100,100,1,'orange','{"text":"备注"}',NULL,1000,1000),
             (3,1,'audio','音频',0,0,100,100,1,'orange','{}','blob2',1000,1000)`);
    const text = await call(aiUiActions.sendToChat, ctx,
      { boardId: 1, nodeIds: [], contextNodeId: 2, instruction: "看看这张" }) as { count: number };
    expect(text.count).toBe(0);
    expect(sent[0]).toContain("便签");
    const img = await call(aiUiActions.sendToChat, ctx,
      { boardId: 1, nodeIds: [1], instruction: "换表情" }) as { count: number; titles: string[] };
    expect(img.count).toBe(1);
    expect(img.titles).toEqual(["小鹿图"]);
    await expect(call(aiUiActions.sendToChat, ctx,
      { boardId: 1, nodeIds: [3], instruction: "" })).rejects.toThrow("还没有图片");
    await expect(call(aiUiActions.sendToChat, ctx,
      { boardId: 1, nodeIds: [], instruction: "" })).rejects.toThrow("先写一句");
    const fell = await call(aiUiActions.sendToChat, ctx,
      { boardId: 1, nodeIds: [1], instruction: "改", modelId: 9 }) as { fellBackReason: string };
    expect(fell.fellBackReason).toBe("shape");
  });
});


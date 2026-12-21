// Review17 regressions: owner-only sendToChat, clone blob
// authorization, applyGeneration board check, import locked
// prompt, template internal refs, per-board retention,
// getWorkspace auto-create, zip audio/Lottie backfill.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { callAction } from "./action-call";
import { Actions } from "../server/src/actions";
import { pruneRetention } from "../server/src/board-retention";
import { backfillZipAssets } from "../client/src/lib/zip-import";
import { CARD_LAYER_ACTIONS } from "../client/src/lib/card-actions";

function makeCtx(viewer?: unknown) {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const rawDb = drizzle(sqlite);
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
          const runAll = sqlite.transaction(
            (stmts: { all: () => unknown }[]) => stmts.map((s) => s.all()),
          );
          return runAll(statements as { all: () => unknown }[]);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const blobs = new Map<string, Uint8Array>();
  const spawned: string[] = [];
  return {
    sqlite, spawned,
    db: () => db,
    viewer,
    agent: {
      spawnTask: async (msg: string) => { spawned.push(msg); return { ok: true }; },
    },
    blobs: {
      put: async (key: string, bytes: Uint8Array) => { blobs.set(key, bytes); },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => { blobs.delete(key); },
    },
    invalidateQueries: () => {},
  };
}
type Ctx = ReturnType<typeof makeCtx>;
const call = callAction;
const peer = (role: string) => ({ source: "peer", role, isOwner: false });

async function board(ctx: Ctx, name = "B") {
  const { id } = await call(Actions.createBoard, ctx, { name });
  return id as number;
}
async function node(ctx: Ctx, boardId: number, kind = "note", title = "卡", data = {}) {
  const { node: n } = await call(Actions.createNode, ctx, {
    boardId, kind, title, x: 0, y: 0, w: 260, h: 200, color: "orange", data,
  });
  return n;
}

describe("review17", () => {
  test("#549 sendToChat owner-only for use/edit/view", async () => {
    const owner = makeCtx();
    const boardId = await board(owner);
    for (const role of ["use", "edit", "view"]) {
      const ctx = { ...owner, viewer: peer(role) };
      await expect(call(Actions.sendToChat, ctx, { boardId, instruction: "hi" }))
        .rejects.toThrow();
    }
    expect(owner.spawned.length).toBe(0);
    const ok = await call(Actions.sendToChat, owner, { boardId, instruction: "hi" });
    expect(ok.ok).toBe(true);
    expect(owner.spawned.length).toBe(1);
  });

  test("#580 getWorkspace non-owner on empty workspace creates nothing", async () => {
    const ctx = makeCtx(peer("use"));
    const ws = await call(Actions.getWorkspace, ctx, {});
    expect(ws.total).toBe(0);
    expect(ws.boards.length).toBe(0);
    const owner = makeCtx();
    // same DB: owner first open auto-creates exactly one
    const ws2 = await call(Actions.getWorkspace, { ...owner, db: ctx.db, sqlite: ctx.sqlite }, {});
    expect(ws2.total).toBe(1);
  });

  test("#579 listBoardGenerations readable by view role", async () => {
    const owner = makeCtx();
    const boardId = await board(owner);
    const ctx = { ...owner, viewer: peer("view") };
    const r = await call(Actions.listBoardGenerations, ctx, { boardId });
    expect(r.total).toBe(0);
  });

  test("#554 cloneNodes drops foreign blob keys, keeps own", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A");
    const b = await board(ctx, "B");
    const src = await node(ctx, a, "image", "图");
    ctx.sqlite.exec(
      `UPDATE nodes SET image_blob_key='nodes/${src.id}/own.png' WHERE id=${src.id}`);
    const full = {
      sourceId: src.id, id: src.id, kind: "image", title: "图",
      x: 0, y: 0, w: 260, h: 200, z: 1, color: "orange", data: {},
      imageBlobKey: `nodes/${src.id}/own.png`, thumbBlobKey: null,
    };
    const own = await call(Actions.cloneNodes, ctx, {
      boardId: a, nodes: [full], edges: [], dx: 10, dy: 10,
    });
    expect(own.nodes[0]?.imageBlobKey).toBe(`nodes/${src.id}/own.png`);
    const foreign = await call(Actions.cloneNodes, ctx, {
      boardId: b, nodes: [full], edges: [], dx: 10, dy: 10,
    });
    expect(foreign.nodes[0]?.imageBlobKey).toBeNull();
  });

  test("#556 applyGeneration rejects cross-board and detached", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A");
    const b = await board(ctx, "B");
    const target = await node(ctx, b, "image", "目标");
    ctx.sqlite.exec(
      `INSERT INTO generations (board_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (${a}, 'x', 'p', 'square', 'gen/a.png', 1)`);
    const genId = (ctx.sqlite.query("SELECT id FROM generations").get() as { id: number }).id;
    await expect(call(Actions.applyGeneration, ctx, { generationId: genId, nodeId: target.id }))
      .rejects.toThrow();
    ctx.sqlite.exec(`UPDATE generations SET board_id=NULL, detached_board_id=${a}`);
    const targetA = await node(ctx, a, "image", "目标A");
    await expect(call(Actions.applyGeneration, ctx, { generationId: genId, nodeId: targetA.id }))
      .rejects.toThrow();
  });

  test("#555 importCards cannot rewrite locked prompt", async () => {
    const ctx = makeCtx();
    const boardId = await board(ctx);
    await node(ctx, boardId, "character", "小鹿", { locked: "1", prompt: "原提示词" });
    await expect(call(Actions.importCards, ctx, {
      boardId,
      cards: [{
        importKey: "k1", kind: "character", title: "小鹿", w: 260, h: 200,
        color: "orange", data: { locked: "1", prompt: "被改掉" },
        matchTitle: "小鹿",
      }],
    })).rejects.toThrow();
    const row = ctx.sqlite.query("SELECT data FROM nodes").get() as { data: string };
    expect(JSON.parse(row.data).prompt).toBe("原提示词");
  });

  test("#565 saveTemplate rejects subject, strips board-local refs", async () => {
    const ctx = makeCtx();
    const boardId = await board(ctx);
    const subj = await node(ctx, boardId, "subject", "主体");
    await expect(call(Actions.saveTemplate, ctx, { nodeId: subj.id }))
      .rejects.toThrow();
    const shot = await node(ctx, boardId, "shot", "镜头", {
      refIds: "1,2", firstFrameId: "3", coverNodeId: "4", prompt: "p",
    });
    const { id } = await call(Actions.saveTemplate, ctx, { nodeId: shot.id });
    const tpl = ctx.sqlite.query(
      `SELECT data FROM card_templates WHERE id=${id}`).get() as { data: string };
    const data = JSON.parse(tpl.data);
    expect(data.refIds).toBeUndefined();
    expect(data.firstFrameId).toBeUndefined();
    expect(data.coverNodeId).toBeUndefined();
    expect(data.prompt).toBe("p");
  });

  test("#567 retention prunes per board, whole-board trash exempt", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A");
    const b = await board(ctx, "B");
    const ins = ctx.sqlite.prepare(
      "INSERT INTO trash_items (board_id, kind, title, payload, created_at) VALUES (?, ?, ?, '{}', ?)");
    for (let i = 0; i < 205; i++) ins.run(a, "nodes", `a${i}`, i);
    ins.run(b, "nodes", "b0", 1);
    ins.run(a, "board", "whole", 0);
    const r = await pruneRetention(ctx as never, "trashItems");
    expect(r.count).toBe(5);
    const left = (sql: string) =>
      (ctx.sqlite.query(sql).get() as { n: number }).n;
    expect(left(`SELECT count(*) n FROM trash_items WHERE board_id=${a} AND kind='nodes'`)).toBe(200);
    expect(left(`SELECT count(*) n FROM trash_items WHERE board_id=${b}`)).toBe(1);
    expect(left("SELECT count(*) n FROM trash_items WHERE kind='board'")).toBe(1);
  });

  test("#566 zip backfill dispatches audio/lottie, counts failures", async () => {
    const entries = new Map<string, Uint8Array>([
      ["audio/voice.mp3", new Uint8Array([1])],
      ["lottie/anim.json", new Uint8Array([2])],
      ["images/pic.png", new Uint8Array([3])],
      ["images/mystery.xyz", new Uint8Array([4])],
    ]);
    const seen: string[] = [];
    const r = await backfillZipAssets(entries, [
      { id: 1, kind: "audio", imageFile: "audio/voice.mp3", videoFile: "" },
      { id: 2, kind: "lottie", imageFile: "lottie/anim.json", videoFile: "" },
      { id: 3, kind: "image", imageFile: "images/pic.png", videoFile: "" },
      { id: 4, kind: "image", imageFile: "images/mystery.xyz", videoFile: "" },
      { id: 5, kind: "image", imageFile: "images/gone.png", videoFile: "" },
    ], [1, 2, 3, 4, 5].map((i) => ({ from: i, to: i * 10 })),
      async (id) => { seen.push(`img${id}`); },
      async () => {},
      async (id, _b, mime) => { seen.push(`audio${id}:${mime}`); },
      async (id) => { seen.push(`lottie${id}`); });
    expect(r.done).toBe(3);
    expect(r.failed).toBe(2);
    expect(seen).toContain("audio10:audio/mpeg");
    expect(seen).toContain("lottie20");
    expect(seen).toContain("img30");
  });

  test("#571 shared layer actions are the single definition", () => {
    expect(CARD_LAYER_ACTIONS.map((a) => a.mode))
      .toEqual(["top", "up", "down", "bottom"]);
  });
});

describe("review17 entry convergence + glossary", () => {
  test("#570 getGlossary serves packed dictionary, view role allowed", async () => {
    const owner = makeCtx();
    const r = await call(Actions.getGlossary, owner, {});
    expect(r.packed.length).toBe(6);
    expect(r.packed.join("")).toContain("画布=Canvas");
    const view = { ...owner, viewer: peer("view") };
    const r2 = await call(Actions.getGlossary, view, {});
    expect(r2.packed.length).toBe(6);
  });

  test("#557/#559/#561 context menu: no export/lock duplicate, multi defers to bar", async () => {
    const src = await Bun.file("client/src/components/chrome/ContextMenu.tsx").text();
    expect(src).not.toContain("导出 PNG（原图");
    expect(src).not.toContain("导出这一组（ZIP）");
    expect(src).not.toContain("锁定卡片");
    expect(src).toContain("取消多选（批量操作在多选栏）");
    const bar = await Bun.file("client/src/components/chrome/MultiSelectBatchGroups.tsx").text();
    expect(bar).toContain("截止日期（批量）");
  });

  test("#569 invalidateBoard is targeted to the board key", async () => {
    const src = await Bun.file("client/src/hooks/useReliability.ts").text();
    const fn = src.slice(src.indexOf("const invalidateBoard"), src.indexOf("const invalidateWorkspace"));
    expect(fn).toContain('queryKey: ["board", activeBoardId]');
    expect(fn).not.toContain('"workspace"');
  });

  test("#572 playback clock emits at 20fps buckets", async () => {
    const src = await Bun.file("client/src/hooks/usePlayback.ts").text();
    expect(src).toContain("Math.floor(next * 20)");
  });
});

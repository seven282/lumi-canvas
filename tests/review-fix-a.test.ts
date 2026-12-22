// Code-review fixes 1/3/4/5/6/7: real handlers against real
// in-memory SQLite from the shipped migrations. batch() here
// returns per-statement results like the Space runtime, so CAS
// returning checks are actually exercised.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { BLOB_TOMBSTONE_GRACE_MS, sweepBlobTombstones } from "../server/src/shared-blobs";
import {
  expectedUpdatedAtSchema,
  remapDataRefs,
} from "../server/src/core";

const root = join(import.meta.dir, "..");

// Typed direct handler call (review18: no any): response type
// flows from the action definition.
const call = async <R>(
  action: { handler: (ctx: never, args: never) => Promise<R> },
  ctx: unknown, args: unknown,
): Promise<R> => action.handler(ctx as never, args as never);

function makeCtx(hooks: {
  onGenerate?: () => void | Promise<void>;
  inferencePlan?: unknown;
  beforeBatch?: () => boolean | void;
} = {}) {
  const sqlite = new Database(":memory:");
  const migrations = readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    const sql = read(`drizzle/${file}`);
    for (const stmt of sql.split("--> statement-breakpoint")) {
      if (stmt.trim()) sqlite.exec(stmt.trim());
    }
  }
  const rawDb = drizzle(sqlite);
  let batchHook = hooks.beforeBatch;
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
          // Fix 267: createNode etc. now batch too, so the hook
          // is only consumed once it reports itself armed
          // (returns non-false); setup batches pass through.
          if (batchHook && batchHook() !== false) batchHook = undefined;
          // Atomic batch double (review 136): one sqlite
          // transaction, per-statement returning() results —
          // matching production db.batch so CAS zero-row checks
          // and whole-batch rollback are actually exercised.
          const runAll = sqlite.transaction((stmts: { all: () => unknown }[]) =>
            stmts.map((stmt) => stmt.all()));
          return runAll(statements as { all: () => unknown }[]);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const blobs = new Map<string, Uint8Array>();
  const deletedBlobs: string[] = [];
  let genSeq = 0;
  const ctx = {
    db: () => db,
    sqlite,
    blobs: {
      put: async (key: string, bytes: Uint8Array) => void blobs.set(key, bytes),
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => {
        deletedBlobs.push(key);
        blobs.delete(key);
      },
    },
    deletedBlobs,
    tool: {
      generate_media: async () => {
        await hooks.onGenerate?.();
        genSeq += 1;
        const blobKey = `gen/${genSeq}.png`;
        blobs.set(blobKey, new Uint8Array([1]));
        return { blobKey, url: `blob://${blobKey}` };
      },
    },
    inference: { complete: async () => hooks.inferencePlan },
    agent: { spawnTask: async () => ({ ok: true }) },
    invalidateQueries: () => {},
  };
  return ctx;
}

async function boardWithCards(ctx: ReturnType<typeof makeCtx>, name = "甲") {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name });
  const mk = (title: string, kind = "note", data: Record<string, string> = {}) =>
    call(Actions.createNode, ctx, {
      boardId, kind, title, x: 0, y: 0, w: 240, h: 200,
      color: "orange", data,
    });
  return { boardId, mk };
}
const rows = (ctx: ReturnType<typeof makeCtx>, sql: string) =>
  ctx.sqlite.query(sql).all() as Record<string, unknown>[];

describe("fix 1: batchUpdateNodes optimistic lock", () => {
  test("schema rejects garbage timestamps, accepts ISO", () => {
    expect(expectedUpdatedAtSchema.safeParse("not-a-date").success).toBe(false);
    expect(expectedUpdatedAtSchema.safeParse("2026-13-99T99:99:99Z").success).toBe(false);
    expect(
      expectedUpdatedAtSchema.safeParse(new Date().toISOString()).success,
    ).toBe(true);
    expect(expectedUpdatedAtSchema.safeParse(undefined).success).toBe(true);
  });

  test("invalid timestamp and stale guard throw; duplicate ids dedupe", async () => {
    const ctx = makeCtx();
    const { mk } = await boardWithCards(ctx);
    const a = await mk("卡A");
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [{ id: a.node.id, title: "x", expectedUpdatedAt: "garbage" }],
      }),
    ).rejects.toThrow();
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [{
          id: a.node.id, title: "x",
          expectedUpdatedAt: new Date(Date.now() - 60_000).toISOString(),
        }],
      }),
    ).rejects.toThrow();
    const board = await call(Actions.getBoard, ctx, { boardId: a.node.boardId });
    const stamp = board.nodes[0]!.updatedAt;
    await call(Actions.batchUpdateNodes, ctx, {
      updates: [
        { id: a.node.id, title: "第一版", expectedUpdatedAt: stamp },
        { id: a.node.id, title: "第二版", expectedUpdatedAt: stamp },
      ],
    });
    const after = await call(Actions.getBoard, ctx, { boardId: a.node.boardId });
    expect(after.nodes[0]!.title).toBe("第二版");
  });

  test("race between pre-check and batch: guarded 0 rows throws, no success log", async () => {
    let nodeId = 0;
    const ctx = makeCtx({
      beforeBatch: () => {
        if (!nodeId) return false;
        ctx.sqlite.exec(
          `UPDATE nodes SET updated_at = updated_at + 5000 WHERE id = ${nodeId}`,
        );
      },
    });
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("竞态卡");
    nodeId = a.node.id;
    const board = await call(Actions.getBoard, ctx, { boardId });
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [{
          id: a.node.id, title: "旧版本标题",
          expectedUpdatedAt: board.nodes[0]!.updatedAt,
        }],
      }),
    ).rejects.toThrow(/其他设备/);
    const logs = rows(ctx, "SELECT action FROM activity_log");
    expect(logs.some((l) => l.action === "批量编辑")).toBe(false);
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes[0]!.title).toBe("竞态卡");
  });
});

describe("fix 3: server-produced data clamped, tolerant restore", () => {
  test("duplicate title/coords clamp; clone offset clamps", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("长".repeat(78));
    const dup1 = await call(Actions.duplicateNode, ctx, { id: a.node.id });
    const dup2 = await call(Actions.duplicateNode, ctx, { id: dup1.node.id });
    expect(dup2.node.title.length).toBeLessThanOrEqual(80);
    const cloned = await call(Actions.cloneNodes, ctx, {
      boardId,
      nodes: [{
        id: a.node.id, sourceId: a.node.id, kind: "note", title: "边",
        x: 99_999, y: -99_999, w: 240, h: 200, z: 1, color: "orange",
        data: {}, imageBlobKey: null, thumbBlobKey: null,
      }],
      edges: [], dx: 10_000, dy: -10_000,
    });
    expect(cloned.nodes[0]!.x).toBe(100_000);
    expect(cloned.nodes[0]!.y).toBe(-100_000);
  });

  test("trash restore repairs out-of-bounds payload; purge extracts blobs loosely", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithCards(ctx);
    const payload = JSON.stringify({
      nodes: [{
        id: 9001, kind: "image", title: "题".repeat(200),
        x: 999_999, y: 0, w: 99_999, h: 1, z: 1, color: "orange",
        data: { prompt: "p".repeat(9000) },
        imageBlobKey: "img/keep.png", thumbBlobKey: null,
      }],
      edges: [],
    });
    ctx.sqlite.exec(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (${boardId}, '甲', 'nodes', '旧卡', '${payload.replaceAll("'", "''")}', 1, ${Date.now()})`,
    );
    const trash = await call(Actions.listTrash, ctx, {});
    const restored = await call(Actions.restoreTrash, ctx, { id: trash.items[0]!.id });
    const board = await call(Actions.getBoard, ctx, { boardId: restored.boardId });
    expect(board.nodes).toHaveLength(1);
    expect(board.nodes[0]!.title.length).toBeLessThanOrEqual(80);
    expect(board.nodes[0]!.x).toBe(100_000);
    expect(board.nodes[0]!.data.prompt!.length).toBeLessThanOrEqual(4000);

    // Corrupt-by-strict-schema payload still purges its blob.
    const badPayload = JSON.stringify({
      nodes: [{ id: "oops", title: "x".repeat(500), imageBlobKey: "img/leak.png" }],
    });
    ctx.sqlite.exec(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (${boardId}, '甲', 'nodes', '坏卡', '${badPayload}', 1, ${Date.now()})`,
    );
    const trash2 = await call(Actions.listTrash, ctx, {});
    await call(Actions.purgeTrash, ctx, { id: trash2.items[0]!.id });
    // #434: purge tombstones; sweep after grace really deletes.
    expect(ctx.deletedBlobs).not.toContain("img/leak.png");
    await sweepBlobTombstones(ctx as never, Date.now() + BLOB_TOMBSTONE_GRACE_MS + 1);
    expect(ctx.deletedBlobs).toContain("img/leak.png");
  });

  test("placeGeneration clamps long stored prompt", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const src = await mk("源");
    ctx.sqlite.exec(
      `INSERT INTO generations (board_id, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (${boardId}, ${src.node.id}, NULL, '', '${"p".repeat(9000)}', 'square', 'gen/x.png', ${Date.now()})`,
    );
    const genId = Number(rows(ctx, "SELECT id FROM generations")[0]?.id);
    const placed = await call(Actions.placeGeneration, ctx, {
      generationId: genId, x: 0, y: 0,
    });
    expect(placed.node.data.prompt!.length).toBeLessThanOrEqual(4000);
  });
});

describe("fix 4: remapDataRefs on re-id paths", () => {
  test("unit: remap, keep, strip", () => {
    const out = remapDataRefs(
      {
        refIds: "1,2,3", firstFrameId: "1", coverNodeId: "9",
        slotFront: "3", generatedFrom: "2", prompt: "keep",
      },
      new Map([[1, 101], [2, 102]]),
      new Set([3]),
    );
    expect(out.refIds).toBe("101,102,3");
    expect(out.firstFrameId).toBe("101");
    expect(out.coverNodeId).toBeUndefined();
    expect(out.slotFront).toBe("3");
    expect(out.generatedFrom).toBe("102");
    expect(out.prompt).toBe("keep");
  });

  test("clone + import remap refs and reject duplicate source ids", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const img = await mk("辅助图", "image");
    const subject = await mk("主体", "subject", { refIds: String(img.node.id) });
    const shot = await mk("镜头", "shot", { firstFrameId: String(img.node.id) });
    const full = (n: { node: Record<string, unknown> }) => ({
      id: n.node.id, sourceId: n.node.id, kind: n.node.kind,
      title: n.node.title, x: 0, y: 0, w: 240, h: 200, z: 1,
      color: "orange", data: n.node.data,
      imageBlobKey: null, thumbBlobKey: null,
    });
    const cloned = await call(Actions.cloneNodes, ctx, {
      boardId, nodes: [full(img), full(subject), full(shot)],
      edges: [], dx: 36, dy: 36,
    });
    const byTitle = new Map<string, { id: number; data: Record<string, string> }>(cloned.nodes.map((n: { title: string; id: number; data: Record<string, string> }) => [n.title, n]));
    expect(byTitle.get("主体")?.data.refIds).toBe(String(byTitle.get("辅助图")?.id));
    expect(byTitle.get("镜头")?.data.firstFrameId).toBe(String(byTitle.get("辅助图")?.id));
    await expect(
      call(Actions.cloneNodes, ctx, {
        boardId, nodes: [full(img), full(img)], edges: [], dx: 0, dy: 0,
      }),
    ).rejects.toThrow(/重复/);

    const imported = await call(Actions.importBoard, ctx, {
      name: "导入",
      nodes: [
        { id: 11, kind: "image", title: "图", x: 0, y: 0, w: 240, h: 200, z: 1, color: "orange", data: {} },
        { id: 12, kind: "subject", title: "主体", x: 0, y: 0, w: 240, h: 200, z: 2, color: "orange", data: { refIds: "11,999" } },
      ],
      edges: [],
    });
    const board = await call(Actions.getBoard, ctx, { boardId: imported.id });
    const imgNew = board.nodes.find((n: { title: string }) => n.title === "图")!;
    const subNew = board.nodes.find((n: { title: string }) => n.title === "主体")!;
    expect(subNew.data.refIds).toBe(String(imgNew.id));
    await expect(
      call(Actions.importBoard, ctx, {
        name: "重复导入",
        nodes: [
          { id: 11, kind: "note", title: "a", x: 0, y: 0, w: 240, h: 200, z: 1, color: "orange", data: {} },
          { id: 11, kind: "note", title: "b", x: 0, y: 0, w: 240, h: 200, z: 2, color: "orange", data: {} },
        ],
        edges: [],
      }),
    ).rejects.toThrow(/重复/);
  });

  test("trash restore remaps refs, keeps refs to surviving cards", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const keep = await mk("留守图", "image");
    const img = await mk("辅助图", "image");
    const subject = await mk("主体", "subject", {
      refIds: `${img.node.id},${keep.node.id}`,
    });
    await call(Actions.deleteNodes, ctx, {
      ids: [img.node.id, subject.node.id], boardId,
    });
    const trash = await call(Actions.listTrash, ctx, {});
    await call(Actions.restoreTrash, ctx, { id: trash.items[0]!.id });
    const board = await call(Actions.getBoard, ctx, { boardId });
    const sub = board.nodes.find((n: { title: string }) => n.title === "主体")!;
    const imgNew = board.nodes.find((n: { title: string }) => n.title === "辅助图")!;
    expect(sub.data.refIds).toBe(`${imgNew.id},${keep.node.id}`);
  });
});

describe("fix 5: deleteNodes same-board", () => {
  test("boardId mismatch rejects; unscoped groups per board, real count", async () => {
    const ctx = makeCtx();
    const one = await boardWithCards(ctx, "甲");
    const two = await boardWithCards(ctx, "乙");
    const a = await one.mk("甲卡");
    const b = await two.mk("乙卡");
    const b2 = await two.mk("乙卡2");
    await call(Actions.createEdge, ctx, {
      boardId: two.boardId, fromId: b.node.id, toId: b2.node.id,
    });
    await expect(
      call(Actions.deleteNodes, ctx, {
        ids: [a.node.id, b.node.id], boardId: one.boardId,
      }),
    ).rejects.toThrow();
    expect(rows(ctx, "SELECT id FROM nodes")).toHaveLength(3);

    const res = await call(Actions.deleteNodes, ctx, {
      ids: [a.node.id, a.node.id, b.node.id, 999_999],
    });
    expect(res.deleted).toBe(2);
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.items).toHaveLength(2);
    const boardTwo = await call(Actions.getBoard, ctx, { boardId: two.boardId });
    expect(boardTwo.nodes).toHaveLength(1);
    expect(boardTwo.edges).toHaveLength(0);
  });
});

describe("fix 6: assertBoardExists on boardId writes", () => {
  test("bogus boardId writes reject and land no orphans", async () => {
    const ctx = makeCtx();
    const bogus = 424_242;
    await expect(call(Actions.createNode, ctx, {
      boardId: bogus, kind: "note", title: "孤儿", x: 0, y: 0,
      w: 240, h: 200, color: "orange", data: {},
    })).rejects.toThrow();
    await expect(call(Actions.createBookmark, ctx, {
      boardId: bogus, name: "视角", x: 0, y: 0, k: 1,
    })).rejects.toThrow();
    await expect(call(Actions.createSnapshot, ctx, {
      boardId: bogus, name: "", kind: "manual", minIntervalMinutes: 0,
    })).rejects.toThrow();
    await expect(call(Actions.cloneNodes, ctx, {
      boardId: bogus,
      nodes: [{
        id: 1, sourceId: 1, kind: "note", title: "x", x: 0, y: 0,
        w: 240, h: 200, z: 1, color: "orange", data: {},
        imageBlobKey: null, thumbBlobKey: null,
      }],
      edges: [], dx: 0, dy: 0,
    })).rejects.toThrow();
    await expect(call(Actions.replaceBoardState, ctx, {
      boardId: bogus, nodes: [], edges: [], expectedRev: 0,
    })).rejects.toThrow();
    expect(rows(ctx, "SELECT id FROM nodes")).toHaveLength(0);
    expect(rows(ctx, "SELECT id FROM view_bookmarks")).toHaveLength(0);
    expect(rows(ctx, "SELECT id FROM snapshots")).toHaveLength(0);
  });
});

describe("fix 7: generation CAS / atomicity / blob cleanup", () => {
  test("generateImage preserves edits made during generation", async () => {
    let nodeId = 0;
    const ctx = makeCtx({
      onGenerate: () => {
        ctx.sqlite.exec(
          `UPDATE nodes SET data = '{"prompt":"生成期间的编辑"}', updated_at = updated_at + 1000 WHERE id = ${nodeId}`,
        );
      },
    });
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("人物", "character", { prompt: "旧" });
    nodeId = a.node.id;
    await call(Actions.generateImage, ctx, {
      nodeId: a.node.id, prompt: "a deer", orientation: "portrait", seed: "42",
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes[0]!.data.prompt).toBe("生成期间的编辑");
    expect(board.nodes[0]!.data.genSeed).toBe("42");
    expect(board.nodes[0]!.imageBlobKey).toBeTruthy();
    expect(rows(ctx, "SELECT id FROM generations")).toHaveLength(1);
  });

  test("generateImage/generateFromCard clean blob when source deleted mid-flight", async () => {
    let nodeId = 0;
    const ctx = makeCtx({
      onGenerate: () => {
        ctx.sqlite.exec(`DELETE FROM nodes WHERE id = ${nodeId}`);
      },
    });
    const { mk } = await boardWithCards(ctx);
    const a = await mk("人物", "character", { prompt: "deer" });
    nodeId = a.node.id;
    await expect(call(Actions.generateImage, ctx, {
      nodeId: a.node.id, prompt: "a deer", orientation: "portrait",
    })).rejects.toThrow(/删除/);
    expect(ctx.deletedBlobs).toHaveLength(1);
    expect(rows(ctx, "SELECT id FROM generations")).toHaveLength(0);

    const b = await mk("镜头", "shot", { scene: "森林" });
    nodeId = b.node.id;
    await expect(call(Actions.generateFromCard, ctx, {
      sourceNodeId: b.node.id, instruction: "",
    })).rejects.toThrow(/删除/);
    expect(ctx.deletedBlobs).toHaveLength(2);
    expect(rows(ctx, "SELECT id FROM edges")).toHaveLength(0);
    expect(rows(ctx, "SELECT id FROM generations")).toHaveLength(0);
  });

  test("generateFromCard lands card+edge+history together", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("人物", "character", { prompt: "a deer" });
    const res = await call(Actions.generateFromCard, ctx, {
      sourceNodeId: a.node.id, instruction: "挥手",
    });
    expect(res.generationId).toBeGreaterThan(0);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(2);
    expect(board.edges).toHaveLength(1);
    expect(rows(ctx, "SELECT id FROM generations")).toHaveLength(1);
  });

  test("createProjectFromStory clamps AI fields and batches", async () => {
    const long = "长".repeat(9000);
    const ctx = makeCtx({
      inferencePlan: {
        name: long,
        characters: [{
          name: long, role: long, appearance: long, outfit: long,
          vibe: long, style: long, prompt: long, negative: long,
        }],
        shots: [{
          title: long, scene: long, action: long, camera: long,
          dialogue: long, sound: long, duration: long, shotSize: long,
          angle: long, lighting: long, beats: long, characters: [long],
        }],
      },
    });
    const res = await call(Actions.createProjectFromStory, ctx, {
      story: "小鹿的故事梗概足够长", name: "",
    });
    expect(res.nodeCount).toBe(3);
    const board = await call(Actions.getBoard, ctx, { boardId: res.id });
    expect(board.nodes).toHaveLength(3);
    expect(board.edges).toHaveLength(1);
    for (const n of board.nodes) {
      expect(n.title.length).toBeLessThanOrEqual(80);
      for (const v of Object.values(n.data) as string[]) {
        expect(v.length).toBeLessThanOrEqual(4000);
      }
    }
  });
});

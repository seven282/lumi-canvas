// Fixes 264/265/266/275 (server security/data, subtask A):
// Lottie deep-nesting sanitisation, default-deny viewer guard,
// retention prune blob/detached cleanup + orphan sweep, and
// atomic capacity guards. Real handlers + real in-memory
// SQLite from the shipped migrations (integration harness).
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { Actions } from "../server/src/actions";
import { sanitizeLottie } from "../server/src/media-sniff";
import { sanitizeLottie as clientSanitize } from "../client/src/lib/lottie";
import {
  pruneRetention, sweepOrphanBlobs, MAX_BOARDS,
  MAX_BOOKMARKS_PER_BOARD,
} from "../server/src/board-guard";
import {
  BLOB_TOMBSTONE_GRACE_MS, deleteBlobIfUnreferenced,
  sweepBlobTombstones,
} from "../server/src/shared-blobs";

// Review #434: reclaim tombstones first; the blob is really
// deleted by the sweep after the grace + reference re-check.
const expireTombstones = async (ctx: unknown) =>
  sweepBlobTombstones(ctx as never, Date.now() + BLOB_TOMBSTONE_GRACE_MS + 1);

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
            (stmts: { all: () => unknown }[]) =>
              stmts.map((stmt) => stmt.all()));
          return runAll(statements as { all: () => unknown }[]);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const blobs = new Map<string, { bytes: Uint8Array; createdAtMs: number }>();
  const ctx = {
    db: () => db,
    viewer,
    blobs: {
      put: async (key: string, bytes: Uint8Array) => {
        blobs.set(key, { bytes, createdAtMs: Date.now() });
      },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => { blobs.delete(key); },
      list: async () => [...blobs.entries()].map(([key, v]) => ({
        key, createdAtMs: v.createdAtMs, updatedAtMs: v.createdAtMs,
        contentType: "image/png", size: v.bytes.length,
        sizeBytes: v.bytes.length, etag: "", visibility: "private",
        public: false,
      })),
    },
    invalidateQueries: () => {},
  };
  return { ctx, sqlite, blobs };
}

type AnyAction = {
  request: { parse: (args: unknown) => never };
  handler: (ctx: never, args: never) => Promise<never>;
};
const call = async (action: unknown, ctx: unknown, args: unknown) => {
  const a = action as AnyAction;
  return a.handler(ctx as never, a.request.parse(args));
};

const nodeArgs = (boardId: number, title = "卡") => ({
  boardId, kind: "note", title, x: 0, y: 0, w: 240, h: 200,
  color: "orange", data: {},
});

describe("264 Lottie sanitise: deep nesting dropped, never raw", () => {
  const deepEvil = () => {
    let inner: Record<string, unknown> = {
      ks: { o: { a: 0, k: 100, x: "fetch('https://evil.example/')" } },
      assets: [{ id: "e", u: "https://evil.example/", p: "x.png" }],
    };
    for (let i = 0; i < 90; i++) inner = { wrap: inner };
    return {
      v: "5.7", fr: 30, ip: 0, op: 30, w: 100, h: 100,
      assets: [{ id: "emb", u: "", p: "data:image/png;base64,AAAA", e: 1 }],
      layers: [{
        ty: 4, deep: inner,
        ks2: { p: { a: 1, k: [{ t: 0, s: [0, 0], o: { x: [0.5], y: [0] } }] } },
      }],
    };
  };
  test("server + client: >64-deep x expression and external ref gone", () => {
    for (const clean of [sanitizeLottie(deepEvil()), clientSanitize(deepEvil())]) {
      const text = JSON.stringify(clean.data);
      expect(text).not.toContain("evil.example");
      expect(text).not.toContain("fetch(");
      expect(text).toContain("data:image/png");
      expect(text).toContain('"x":[0.5]'); // tangent arrays kept
      expect(text).toContain("null"); // deep subtree dropped
    }
  });
  test("shallow expression still counted and stripped", () => {
    const clean = sanitizeLottie({ layers: [{ x: "evil()", k: 1 }] });
    expect(clean.expressions).toBe(1);
    expect(JSON.stringify(clean.data)).not.toContain("evil");
  });
});

describe("265 viewer guard: default-deny for non-owner no-role", () => {
  test("cloudflare + local no-role visitors are read-only", async () => {
    const { ctx } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    await call(Actions.createNode, ctx, nodeArgs(boardId));
    for (const viewer of [
      { source: "cloudflare", isOwner: false },
      { source: "local", isOwner: false },
      { source: "peer", role: "view", isOwner: false },
    ]) {
      const vctx = { ...ctx, viewer };
      const board = await call(Actions.getBoard, vctx, { boardId });
      expect(board.nodes).toHaveLength(1);
      await expect(call(Actions.createNode, vctx, nodeArgs(boardId, "越权")))
        .rejects.toThrow(/查看权限/);
      await expect(call(Actions.deleteBoard, vctx, { id: boardId }))
        .rejects.toThrow(/查看权限/);
      await expect(call(Actions.emptyTrash, vctx, {}))
        .rejects.toThrow(/查看权限/);
      await expect(call(Actions.purgeTrash, vctx, { id: 1 }))
        .rejects.toThrow(/查看权限/);
      // Sensitive reads removed from the whitelist (fix 265).
      await expect(call(Actions.listTrash, vctx, {}))
        .rejects.toThrow(/查看权限/);
      await expect(call(Actions.listOps, vctx, {}))
        .rejects.toThrow(/查看权限/);
      // Bounded telemetry still allowed.
      await call(Actions.reportOps, vctx,
        { kind: "error", action: "test", message: "x" });
    }
    // Board untouched by all of the above.
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(1);
  });

  test("read-only viewer does not auto-create a board", async () => {
    const { ctx } = makeCtx({ source: "cloudflare", isOwner: false });
    const ws = await call(Actions.getWorkspace, ctx, {});
    expect(ws.total).toBe(0);
    expect(ws.boards).toHaveLength(0);
  });

  test("use role edits but cannot destroy; edit role can", async () => {
    const { ctx } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "乙" });
    const useCtx = {
      ...ctx,
      viewer: { source: "peer", role: "use", isOwner: false },
    };
    const made = await call(Actions.createNode, useCtx, nodeArgs(boardId));
    expect(made.node.id).toBeGreaterThan(0);
    await expect(call(Actions.deleteBoard, useCtx, { id: boardId }))
      .rejects.toThrow(/所有者或编辑/);
    await expect(call(Actions.emptyTrash, useCtx, {}))
      .rejects.toThrow(/所有者或编辑/);
    const editCtx = {
      ...ctx,
      viewer: { source: "peer", role: "edit", isOwner: false },
    };
    const gone = await call(Actions.deleteBoard, editCtx, { id: boardId });
    expect(gone.deleted).toBe(true);
  });
});

describe("266 retention prune cleans detached rows and blobs", () => {
  test("trash prune = purge cleanup; referenced blob kept", async () => {
    const { ctx, sqlite, blobs } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "丙" });
    const live = await call(Actions.createNode, ctx, nodeArgs(boardId, "活卡"));
    // Live card references shared/key; trash payload references
    // shared/key + orphan/key.
    sqlite.query("UPDATE nodes SET image_blob_key='shared/key' WHERE id=?")
      .run(live.node.id);
    for (const k of ["shared/key", "orphan/key", "snap/key", "gen/key"]) {
      blobs.set(k, { bytes: new Uint8Array([1]), createdAtMs: Date.now() });
    }
    const payload = JSON.stringify({
      name: "旧项目",
      nodes: [
        { id: 9001, imageBlobKey: "shared/key", thumbBlobKey: null },
        { id: 9002, imageBlobKey: "orphan/key", thumbBlobKey: null },
      ],
      edges: [],
    });
    const oldBoardId = 777001;
    sqlite.query(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (?, '旧项目', 'board', '旧项目', ?, 2, 1000)`,
    ).run(oldBoardId, payload);
    sqlite.query(
      `INSERT INTO snapshots (board_id, detached_board_id, name, kind, payload, created_at)
       VALUES (NULL, ?, '版本', 'manual', ?, 1000)`,
    ).run(oldBoardId, JSON.stringify({
      nodes: [{ id: 1, imageBlobKey: "snap/key" }], edges: [],
    }));
    sqlite.query(
      `INSERT INTO generations (board_id, detached_board_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (NULL, ?, '画', 'p', 'square', 'gen/key', 1000)`,
    ).run(oldBoardId);
    sqlite.query(
      `INSERT INTO view_bookmarks (board_id, detached_board_id, name, x, y, k, created_at)
       VALUES (NULL, ?, '视角', 0, 0, 1, 1000)`,
    ).run(oldBoardId);
    // 200 newer filler entries push the board entry past the cap.
    const filler = sqlite.prepare(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (?, '丙', 'nodes', '填充', '{"nodes":[],"edges":[]}', 0, ?)`);
    sqlite.transaction(() => {
      for (let i = 0; i < 200; i++) filler.run(boardId, 2000 + i);
    })();

    const result = await pruneRetention(ctx as never, "trashItems");
    expect(result.count).toBe(1);
    const left = (table: string) =>
      (sqlite.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    expect(left("trash_items")).toBe(200);
    expect(left("snapshots")).toBe(0);
    expect(left("generations")).toBe(0);
    expect(left("view_bookmarks")).toBe(0);
    expect(blobs.has("orphan/key")).toBe(true); // tombstoned, grace pending
    expect(left("blob_tombstones")).toBeGreaterThan(0);
    await expireTombstones(ctx);
    expect(blobs.has("orphan/key")).toBe(false);
    expect(blobs.has("snap/key")).toBe(false);
    expect(blobs.has("gen/key")).toBe(false);
    expect(blobs.has("shared/key")).toBe(true); // live card still uses it
  });

  test("generations prune reclaims blob; delete* reclaim theirs", async () => {
    const { ctx, sqlite, blobs } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "丁" });
    for (const k of ["gen/old", "tpl/key", "tpl/aux", "snap2/key", "gen2/key"]) {
      blobs.set(k, { bytes: new Uint8Array([1]), createdAtMs: Date.now() });
    }
    const gen = sqlite.prepare(
      `INSERT INTO generations (board_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (?, '画', 'p', 'square', ?, ?)`);
    sqlite.transaction(() => {
      gen.run(boardId, "gen/old", 1000);
      for (let i = 0; i < 500; i++) gen.run(boardId, `gen/f${i}`, 2000 + i);
    })();
    const pruned = await pruneRetention(ctx as never, "generations");
    expect(pruned.count).toBe(1);
    await expireTombstones(ctx);
    expect(blobs.has("gen/old")).toBe(false);

    // deleteTemplate reclaims image + aux keys.
    sqlite.query(
      `INSERT INTO card_templates (name, kind, title, data, image_blob_key, created_at, updated_at)
       VALUES ('模板', 'subject', '主体', ?, 'tpl/key', 1000, 1000)`,
    ).run(JSON.stringify({
      subjectAsset: "1",
      auxImages: JSON.stringify([{ imageBlobKey: "tpl/aux", thumbBlobKey: null }]),
    }));
    const tplId = (sqlite.query("SELECT id FROM card_templates").get() as { id: number }).id;
    await call(Actions.deleteTemplate, ctx, { id: tplId });
    await expireTombstones(ctx);
    expect(blobs.has("tpl/key")).toBe(false);
    expect(blobs.has("tpl/aux")).toBe(false);

    // deleteSnapshot / deleteGeneration reclaim theirs.
    sqlite.query(
      `INSERT INTO snapshots (board_id, name, kind, payload, created_at)
       VALUES (?, '版本', 'manual', ?, 1000)`,
    ).run(boardId, JSON.stringify({
      nodes: [{ id: 1, imageBlobKey: "snap2/key" }], edges: [],
    }));
    const snapId = (sqlite.query("SELECT id FROM snapshots").get() as { id: number }).id;
    await call(Actions.deleteSnapshot, ctx, { id: snapId });
    await expireTombstones(ctx);
    expect(blobs.has("snap2/key")).toBe(false);

    gen.run(boardId, "gen2/key", 3000);
    const genId = (sqlite.query(
      "SELECT id FROM generations WHERE image_blob_key='gen2/key'",
    ).get() as { id: number }).id;
    await call(Actions.deleteGeneration, ctx, { id: genId });
    await expireTombstones(ctx);
    expect(blobs.has("gen2/key")).toBe(false);
  });

  test("orphan sweep: old unreferenced deleted, referenced/young kept", async () => {
    const { ctx, sqlite, blobs } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "戊" });
    const live = await call(Actions.createNode, ctx, nodeArgs(boardId));
    sqlite.query("UPDATE nodes SET image_blob_key='keep/key' WHERE id=?")
      .run(live.node.id);
    const old = Date.now() - 40 * 24 * 3600_000;
    blobs.set("orphan/old", { bytes: new Uint8Array([1]), createdAtMs: old });
    blobs.set("keep/key", { bytes: new Uint8Array([1]), createdAtMs: old });
    blobs.set("orphan/young", { bytes: new Uint8Array([1]), createdAtMs: Date.now() });
    const swept = await sweepOrphanBlobs(ctx as never);
    expect(swept.deleted).toBe(1);
    expect(blobs.has("orphan/old")).toBe(false);
    expect(blobs.has("keep/key")).toBe(true);
    expect(blobs.has("orphan/young")).toBe(true);
  });
});

describe("440 recentFirst cold-start slice", () => {
  test("recentFirst cold-start slice pages by recency, not z (#440)", async () => {
    const { ctx, sqlite } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "首开" });
    const mk = (title: string) =>
      call(Actions.createNode, ctx, {
        boardId, kind: "note", title, x: 0, y: 0, w: 200, h: 200,
        color: "orange", data: {},
      });
    const first = await mk("先建");
    await mk("后建");
    // Touch the first card so it becomes most recent.
    await call(Actions.updateNode, ctx, {
      id: first.node.id, boardId, title: "先建改",
      expectedUpdatedAt: first.node.updatedAt,
    });
    sqlite.query("UPDATE nodes SET updated_at=updated_at+1000 WHERE id=?").run(first.node.id);
    const slice = await call(Actions.getBoardViewport, ctx, {
      boardId, minX: -100000, minY: -100000, maxX: 100000, maxY: 100000,
      limit: 1, offset: 0, recentFirst: true,
    });
    expect(slice.nodes[0].id).toBe(first.node.id);
    expect(slice.totalNodes).toBe(2);
  });

});

describe("434 blob tombstone grace", () => {
  test("reference landing during grace keeps blob; unreferenced deleted after grace", async () => {
    const { ctx, sqlite, blobs } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "墓" });
    blobs.set("race/key", { bytes: new Uint8Array([1]), createdAtMs: Date.now() });
    blobs.set("dead/key", { bytes: new Uint8Array([1]), createdAtMs: Date.now() });
    await deleteBlobIfUnreferenced(ctx as never, "race/key");
    await deleteBlobIfUnreferenced(ctx as never, "dead/key");
    // Grace pending: nothing deleted yet, sweep before deadline no-op.
    const early = await sweepBlobTombstones(ctx as never, Date.now());
    expect(early.checked).toBe(0);
    expect(blobs.has("race/key")).toBe(true);
    // A card references race/key during grace (restore/import race).
    const live = await call(Actions.createNode, ctx, nodeArgs(boardId));
    sqlite.query("UPDATE nodes SET image_blob_key='race/key' WHERE id=?")
      .run(live.node.id);
    const swept = await expireTombstones(ctx);
    expect(swept.kept).toBe(1);
    expect(swept.deleted).toBe(1);
    expect(blobs.has("race/key")).toBe(true);
    expect(blobs.has("dead/key")).toBe(false);
    const left = (sqlite.query("SELECT COUNT(*) AS n FROM blob_tombstones").get() as { n: number }).n;
    expect(left).toBe(0);
  });
});

describe("275 capacity guards are atomic; board/bookmark caps", () => {
  test("two concurrent creates at 4999: exactly one lands", async () => {
    const { ctx, sqlite } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "己" });
    const ins = sqlite.prepare(
      `INSERT INTO nodes (board_id, kind, title, x, y, w, h, z, color, data, created_at, updated_at)
       VALUES (?, 'note', '填充', 0, 0, 240, 200, 1, 'orange', '{}', 1000, 1000)`);
    sqlite.transaction(() => {
      for (let i = 0; i < 4999; i++) ins.run(boardId);
    })();
    const results = await Promise.allSettled([
      call(Actions.createNode, ctx, nodeArgs(boardId, "甲")),
      call(Actions.createNode, ctx, nodeArgs(boardId, "乙")),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const n = (sqlite.query(
      "SELECT COUNT(*) AS n FROM nodes WHERE board_id=?",
    ).get(boardId) as { n: number }).n;
    expect(n).toBe(5000);
    await expect(call(Actions.createNode, ctx, nodeArgs(boardId, "丙")))
      .rejects.toThrow(/上限/);
  });

  test("board cap refuses only new boards", async () => {
    const { ctx, sqlite } = makeCtx();
    const ins = sqlite.prepare(
      "INSERT INTO boards (name, rev, created_at, updated_at) VALUES (?, 0, 1000, 1000)");
    sqlite.transaction(() => {
      for (let i = 0; i < MAX_BOARDS; i++) ins.run(`项目${i}`);
    })();
    await expect(call(Actions.createBoard, ctx, { name: "超限" }))
      .rejects.toThrow(/上限/);
    const ws = await call(Actions.getWorkspace, ctx, {});
    expect(ws.total).toBe(MAX_BOARDS); // existing boards still readable
  });

  test("bookmark cap + count-based naming", async () => {
    const { ctx, sqlite } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "庚" });
    const ins = sqlite.prepare(
      `INSERT INTO view_bookmarks (board_id, name, x, y, k, created_at)
       VALUES (?, '视角', 0, 0, 1, 1000)`);
    sqlite.transaction(() => {
      for (let i = 0; i < MAX_BOOKMARKS_PER_BOARD - 1; i++) ins.run(boardId);
    })();
    const made = await call(Actions.createBookmark, ctx,
      { boardId, name: "", x: 0, y: 0, k: 1 });
    expect(made.name).toBe(`视角 ${MAX_BOOKMARKS_PER_BOARD}`);
    await expect(call(Actions.createBookmark, ctx,
      { boardId, name: "", x: 0, y: 0, k: 1 })).rejects.toThrow(/上限/);
  });
});

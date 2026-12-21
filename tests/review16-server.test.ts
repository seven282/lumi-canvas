// Review16 server batch regressions (#512/#526/#529/#530/#531/
// #536/#537): real handlers against in-memory SQLite from the
// shipped migrations (same harness shape as fixB-concurrency).
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { callAction } from "./action-call";
import { Actions } from "../server/src/actions";
import { blobKeySchema } from "../server/src/core";

function makeCtx() {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const rawDb = drizzle(sqlite);
  const batchHook: { fn: (() => void) | null } = { fn: null };
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
          if (batchHook.fn) { const fn = batchHook.fn; batchHook.fn = null; fn(); }
          const runAll = sqlite.transaction(
            (stmts: { all: () => unknown }[]) =>
              stmts.map((stmt) => stmt.all()),
          );
          return runAll(statements as { all: () => unknown }[]);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const blobs = new Map<string, Uint8Array>();
  return {
    sqlite, batchHook,
    db: () => db,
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
const count = (ctx: Ctx, sql: string) =>
  (ctx.sqlite.query(sql).get() as { n: number }).n;

async function boardWithNode(ctx: Ctx, name = "B") {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name });
  const { node } = await call(Actions.createNode, ctx, {
    boardId, kind: "note", title: "卡", x: 0, y: 0, w: 260, h: 200,
    color: "orange", data: {},
  });
  return { boardId, node };
}

describe("review16 server batch", () => {
  test("#512 deleteBoard race: card created after capture is not trashed unseen; audit only on success", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithNode(ctx);
    const snap = await call(Actions.createSnapshot, ctx, { boardId, name: "版本1" });
    expect(snap.snapshot.nodeCount).toBe(1);
    // Concurrent device creates a card + bumps rev after capture,
    // before the delete batch lands.
    ctx.batchHook.fn = () => {
      ctx.sqlite.exec(
        `INSERT INTO nodes (board_id, kind, title, x, y, w, h, z, color, data, created_at, updated_at)
         VALUES (${boardId}, 'note', '竞态新卡', 400, 0, 260, 200, 9, 'orange', '{}', ${Date.now()}, ${Date.now()});
         UPDATE boards SET rev = rev + 1 WHERE id = ${boardId};`);
    };
    await expect(call(Actions.deleteBoard, ctx, { id: boardId }))
      .rejects.toThrow("未删除");
    expect(count(ctx, `SELECT COUNT(*) AS n FROM boards WHERE id = ${boardId}`)).toBe(1);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM nodes WHERE title = '竞态新卡'")).toBe(1);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM trash_items")).toBe(0);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM activity_log WHERE action = '删除项目'")).toBe(0);
    // Clean delete: trash + audit land together (#531).
    const res = await call(Actions.deleteBoard, ctx, { id: boardId });
    expect(res.deleted).toBe(true);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM trash_items WHERE kind = 'board'")).toBe(1);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM activity_log WHERE action = '删除项目'")).toBe(1);
  });

  test("#526 blobKey whitelist + replace drops foreign keys, keeps own", async () => {
    expect(blobKeySchema.safeParse("nodes/12/thumb-abc.png").success).toBe(true);
    expect(blobKeySchema.safeParse("gen-video/final-1-k-2-ab.mp4").success).toBe(true);
    expect(blobKeySchema.safeParse("nodes/12/a b.png").success).toBe(false);
    expect(blobKeySchema.safeParse("nodes/%2e%2e/secret").success).toBe(false);
    expect(blobKeySchema.safeParse("nodes//x.png").success).toBe(false);
    const ctx = makeCtx();
    const { boardId, node } = await boardWithNode(ctx);
    ctx.sqlite.exec(
      `UPDATE nodes SET image_blob_key = 'nodes/${node.id}/own.png' WHERE id = ${node.id}`);
    const board = await call(Actions.getBoard, ctx, { boardId });
    const payloadNode = {
      id: node.id, kind: "note", title: "卡", x: 0, y: 0, w: 260, h: 200,
      z: 1, color: "orange", data: {},
      imageBlobKey: "nodes/999/other-project.png",
      thumbBlobKey: `nodes/${node.id}/own.png`,
    };
    await call(Actions.replaceBoardState, ctx, {
      boardId, nodes: [payloadNode], edges: [], expectedRev: board.rev,
    });
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes[0]?.imageBlobKey).toBeNull();
    expect(after.nodes[0]?.thumbBlobKey).toBe(`nodes/${node.id}/own.png`);
    expect(count(ctx,
      "SELECT COUNT(*) AS n FROM ops_log WHERE action = 'replaceBoardState'")).toBe(1);
  });

  test("#529 restoreTrash recreating a board respects MAX_BOARDS and keeps the trash item", async () => {
    const ctx = makeCtx();
    const now = Date.now();
    ctx.sqlite.transaction(() => {
      const ins = ctx.sqlite.query(
        "INSERT INTO boards (name, rev, created_at, updated_at) VALUES (?, 0, ?, ?)");
      for (let i = 0; i < 500; i++) ins.run(`p${i}`, now, now);
    })();
    ctx.sqlite.exec(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (9999, '旧项目', 'board', '旧项目', '{"name":"旧项目","nodes":[],"edges":[]}', 0, ${now})`);
    const trashId = count(ctx, "SELECT MAX(id) AS n FROM trash_items");
    await expect(call(Actions.restoreTrash, ctx, { id: trashId }))
      .rejects.toThrow("上限");
    expect(count(ctx, "SELECT COUNT(*) AS n FROM boards")).toBe(500);
    expect(count(ctx, `SELECT COUNT(*) AS n FROM trash_items WHERE id = ${trashId}`)).toBe(1);
  });

  test("#530/#537 viewport returns rev + merged totals", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithNode(ctx);
    await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "远", x: 5000, y: 5000, w: 260, h: 200,
      color: "orange", data: {},
    });
    const page = await call(Actions.getBoardViewport, ctx, {
      boardId, minX: -100, minY: -100, maxX: 1000, maxY: 1000,
    });
    expect(page.nodes.length).toBe(1);
    expect(page.totalInRect).toBe(1);
    expect(page.totalNodes).toBe(2);
    expect(page.totalEdges).toBe(0);
    expect(page.rev).toBeGreaterThan(0);
  });

  test("#531 purgeTrash audit lands with the purge", async () => {
    const ctx = makeCtx();
    const now = Date.now();
    ctx.sqlite.exec(
      `INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at)
       VALUES (NULL, '', 'nodes', '待清', '{"nodes":[],"edges":[]}', 0, ${now})`);
    const trashId = count(ctx, "SELECT MAX(id) AS n FROM trash_items");
    await call(Actions.purgeTrash, ctx, { id: trashId });
    expect(count(ctx, "SELECT COUNT(*) AS n FROM trash_items")).toBe(0);
    expect(count(ctx, "SELECT COUNT(*) AS n FROM activity_log WHERE action = '彻底删除'")).toBe(1);
  });

  test("#536 generation lists return thumbUrl (own thumb, else result-card thumb)", async () => {
    const ctx = makeCtx();
    const { boardId, node } = await boardWithNode(ctx);
    ctx.sqlite.exec(
      `UPDATE nodes SET thumb_blob_key = 'nodes/${node.id}/card-thumb.webp' WHERE id = ${node.id};
       INSERT INTO generations (board_id, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, thumb_blob_key, created_at)
       VALUES (${boardId}, ${node.id}, ${node.id}, 'a', 'p', 'square', 'gen/a.png', 'gen/a-thumb.webp', ${Date.now()});
       INSERT INTO generations (board_id, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (${boardId}, ${node.id}, ${node.id}, 'b', 'p', 'square', 'gen/b.png', ${Date.now() + 1});`);
    const list = await call(Actions.listBoardGenerations, ctx, { boardId });
    const byInstr = new Map(list.generations.map((g) => [g.instruction, g]));
    expect(byInstr.get("a")?.thumbUrl).toBe("blob://gen/a-thumb.webp");
    expect(byInstr.get("a")?.imageUrl).toBe("blob://gen/a.png");
    expect(byInstr.get("b")?.thumbUrl).toBe(`blob://nodes/${node.id}/card-thumb.webp`);
  });
});

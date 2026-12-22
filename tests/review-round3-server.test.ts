// Code-review round 3 server items 101-106: real handlers
// against real in-memory SQLite from the shipped migrations.
// batch() runs statements sequentially like the test stub in
// review-fix-a, so a guard statement placed first must stop
// the whole batch before any update lands.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { nextUpdatedAt } from "../server/src/core";

const root = join(import.meta.dir, "..");

// Typed direct handler call (review18: no any): response type
// flows from the action definition.
const call = async <R>(
  action: { handler: (ctx: never, args: never) => Promise<R> },
  ctx: unknown, args: unknown,
): Promise<R> => action.handler(ctx as never, args as never);

function makeCtx(hooks: { beforeBatch?: () => boolean | void } = {}) {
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
  const ctx = {
    db: () => db,
    sqlite,
    blobs: {
      put: async (key: string, bytes: Uint8Array) => void blobs.set(key, bytes),
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => void blobs.delete(key),
    },
    tool: {
      generate_media: async () => ({ blobKey: "gen/1.png", url: "blob://gen/1.png" }),
    },
    inference: { complete: async () => null },
    agent: { spawnTask: async () => ({ ok: true }) },
    invalidateQueries: () => {},
  };
  return ctx;
}

async function boardWithCards(ctx: ReturnType<typeof makeCtx>, name = "甲") {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name });
  const mk = (title: string, kind = "note") =>
    call(Actions.createNode, ctx, {
      boardId, kind, title, x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
  return { boardId, mk };
}
const rows = (ctx: ReturnType<typeof makeCtx>, sql: string) =>
  ctx.sqlite.query(sql).all() as Record<string, unknown>[];

describe("item 101: batchUpdateNodes conflict is all-or-nothing", () => {
  test("race change on one card rolls back the whole batch", async () => {
    let victimId = 0;
    const ctx = makeCtx({
      beforeBatch: () => {
        if (!victimId) return false;
        ctx.sqlite.exec(
          `UPDATE nodes SET updated_at = updated_at + 5000 WHERE id = ${victimId}`,
        );
      },
    });
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("卡A");
    const b = await mk("卡B");
    victimId = b.node.id;
    const board = await call(Actions.getBoard, ctx, { boardId });
    const stampOf = (id: number) =>
      board.nodes.find((n: { id: number }) => n.id === id)!.updatedAt;
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [
          { id: a.node.id, title: "A改名", expectedUpdatedAt: stampOf(a.node.id) },
          { id: b.node.id, title: "B改名", expectedUpdatedAt: stampOf(b.node.id) },
        ],
      }),
    ).rejects.toThrow(/整批未保存/);
    const after = await call(Actions.getBoard, ctx, { boardId });
    // Zero partial writes: A kept its old title too.
    expect(after.nodes.map((n: { title: string }) => n.title).sort())
      .toEqual(["卡A", "卡B"]);
  });

  test("race delete on one card also rolls back the whole batch", async () => {
    let victimId = 0;
    const ctx = makeCtx({
      beforeBatch: () => {
        if (!victimId) return false;
        ctx.sqlite.exec(`DELETE FROM nodes WHERE id = ${victimId}`);
      },
    });
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("卡A");
    const b = await mk("卡B");
    victimId = b.node.id;
    const board = await call(Actions.getBoard, ctx, { boardId });
    const stampOf = (id: number) =>
      board.nodes.find((n: { id: number }) => n.id === id)!.updatedAt;
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [
          { id: a.node.id, title: "A改名", expectedUpdatedAt: stampOf(a.node.id) },
          { id: b.node.id, title: "B改名", expectedUpdatedAt: stampOf(b.node.id) },
        ],
      }),
    ).rejects.toThrow(/整批未保存/);
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes).toHaveLength(1);
    expect(after.nodes[0]!.title).toBe("卡A");
  });
});

describe("items 102/103/104: trash purge honesty and batching", () => {
  test("purgeTrash on a missing id throws and logs nothing", async () => {
    const ctx = makeCtx();
    await boardWithCards(ctx);
    await expect(call(Actions.purgeTrash, ctx, { id: 99999 }))
      .rejects.toThrow(/没有这一项/);
    const logs = rows(ctx,
      "SELECT * FROM activity_log WHERE action = '彻底删除'");
    expect(logs).toHaveLength(0);
  });

  test("deleteSnapshot on a missing id reports deleted:false, no log", async () => {
    const ctx = makeCtx();
    await boardWithCards(ctx);
    const result = await call(Actions.deleteSnapshot, ctx, { id: 99999 });
    expect(result).toEqual({ ok: true, deleted: false });
    const logs = rows(ctx,
      "SELECT * FROM activity_log WHERE action = '删除版本'");
    expect(logs).toHaveLength(0);
  });

  test("emptyTrash caps one call at 200 and reports remaining", async () => {
    const ctx = makeCtx();
    await boardWithCards(ctx);
    const insert = ctx.sqlite.prepare(
      "INSERT INTO trash_items (board_id, board_name, kind, title, payload, node_count, created_at) VALUES (NULL, '', 'nodes', 'x', '{\"nodes\":[],\"edges\":[]}', 0, ?)",
    );
    for (let i = 0; i < 205; i++) insert.run(Date.now() + i);
    const first = await call(Actions.emptyTrash, ctx, {});
    expect(first).toEqual({ purged: 200, failed: 0, remaining: 5 });
    const second = await call(Actions.emptyTrash, ctx, {});
    expect(second).toEqual({ purged: 5, failed: 0, remaining: 0 });
  });

  test("board purge removes detached rows with the trash row", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    await mk("卡A");
    await call(Actions.createSnapshot, ctx, { boardId, name: "版本1" });
    await call(Actions.deleteBoard, ctx, { id: boardId });
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.items).toHaveLength(1);
    await call(Actions.purgeTrash, ctx, { id: trash.items[0]!.id });
    expect(rows(ctx, "SELECT * FROM trash_items")).toHaveLength(0);
    expect(rows(ctx,
      `SELECT * FROM snapshots WHERE detached_board_id = ${boardId}`))
      .toHaveLength(0);
    expect(rows(ctx,
      `SELECT * FROM generations WHERE detached_board_id = ${boardId}`))
      .toHaveLength(0);
    expect(rows(ctx,
      `SELECT * FROM view_bookmarks WHERE detached_board_id = ${boardId}`))
      .toHaveLength(0);
  });
});

describe("items 105/106: updatedAt monotonicity and getBoard totals", () => {
  test("nextUpdatedAt is strictly increasing past a future stamp", () => {
    const future = new Date(Date.now() + 60_000);
    expect(nextUpdatedAt(future).getTime()).toBe(future.getTime() + 1);
    const past = new Date(Date.now() - 60_000);
    expect(nextUpdatedAt(past).getTime()).toBeGreaterThan(past.getTime());
  });

  test("clearImage stamps old+1ms when the row is from the future", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    const a = await mk("图卡", "image");
    const futureMs = Date.now() + 120_000;
    ctx.sqlite.exec(
      `UPDATE nodes SET updated_at = ${futureMs} WHERE id = ${a.node.id}`,
    );
    await call(Actions.clearImage, ctx, { nodeId: a.node.id });
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(Date.parse(board.nodes[0]!.updatedAt)).toBe(futureMs + 1);
  });

  test("getBoard reports totals and truncated:false on a normal board", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await boardWithCards(ctx);
    await mk("卡A");
    await mk("卡B");
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.totalNodes).toBe(2);
    expect(board.totalEdges).toBe(0);
    expect(board.truncated).toBe(false);
    expect(board.nodes).toHaveLength(2);
  });
});

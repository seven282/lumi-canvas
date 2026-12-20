// Integration tests (v1.6.8, code-review P1): the real server
// action handlers against a real in-memory SQLite database
// built from the shipped drizzle migrations — not pure-logic
// chains. Covers the core data path end to end: create board
// -> cards -> edge -> read back -> update -> snapshot ->
// delete board -> trash -> restore, plus cross-board edge
// rejection. In CI the SDK is the tests/sdk-shim.ts stand-in
// (identity defineAction); locally the real SDK is used. The
// handler shape is identical either way.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";

const root = join(import.meta.dir, "..");

function makeCtx() {
  const sqlite = new Database(":memory:");
  const migrations = readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    const sql = readFileSync(join(root, "drizzle", file), "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
  const rawDb = drizzle(sqlite);
  // The runtime ctx.db adds batch(); drizzle bun-sqlite has
  // none, so the stub runs statements sequentially (same
  // observable result for these handlers).
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
          for (const stmt of statements) await stmt;
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const blobs = new Map<string, Uint8Array>();
  return {
    db: () => db,
    blobs: {
      put: async (key: string, bytes: Uint8Array) => {
        blobs.set(key, bytes);
      },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => {
        blobs.delete(key);
      },
    },
    invalidateQueries: () => {},
  };
}

// Handler invocation without the RPC layer: request schemas
// are the runtime's job; here args are already well-formed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = { handler: (ctx: any, args: any) => Promise<any> };
const call = (action: unknown, ctx: unknown, args: unknown) =>
  (action as AnyAction).handler(ctx, args);

describe("integration: board -> cards -> edge -> snapshot -> trash -> restore", () => {
  test("full core path against in-memory SQLite", async () => {
    const ctx = makeCtx();

    const { id: boardId } = await call(Actions.createBoard, ctx, {
      name: "集成测试项目",
    });
    expect(boardId).toBeGreaterThan(0);

    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "character", title: "小鹿lumi",
      x: 0, y: 0, w: 272, h: 340, color: "orange", data: {},
    });
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "shot", title: "镜头1",
      x: 400, y: 0, w: 320, h: 240, color: "orange", data: {},
    });
    expect(a.node.id).not.toBe(b.node.id);
    expect(b.node.z).toBeGreaterThan(a.node.z);

    const edge = await call(Actions.createEdge, ctx, {
      boardId, fromId: a.node.id, toId: b.node.id,
    });
    expect(edge.id).toBeGreaterThan(0);
    // Duplicate edge is idempotent, self-edge is rejected.
    const dup = await call(Actions.createEdge, ctx, {
      boardId, fromId: b.node.id, toId: a.node.id,
    });
    expect(dup.id).toBe(edge.id);
    await expect(
      call(Actions.createEdge, ctx, {
        boardId, fromId: a.node.id, toId: a.node.id,
      }),
    ).rejects.toThrow();

    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(2);
    expect(board.edges).toHaveLength(1);
    expect(board.edges[0].label.length).toBeGreaterThan(0);

    await call(Actions.updateNode, ctx, {
      id: a.node.id, title: "小鹿lumi · 定稿", x: 40,
    });
    const after = await call(Actions.getBoard, ctx, { boardId });
    const moved = after.nodes.find(
      (n: { id: number }) => n.id === a.node.id,
    );
    expect(moved.title).toBe("小鹿lumi · 定稿");
    expect(moved.x).toBe(40);

    const snap = await call(Actions.createSnapshot, ctx, {
      boardId, name: "集成快照", kind: "manual", minIntervalMinutes: 0,
    });
    expect(snap.created).toBe(true);
    expect(snap.snapshot.id).toBeGreaterThan(0);
    expect(snap.snapshot.nodeCount).toBe(2);
    const snaps = await call(Actions.listSnapshots, ctx, { boardId });
    expect(snaps.snapshots).toHaveLength(1);

    // Delete the whole board: it lands in trash, workspace
    // no longer lists it, restore brings cards + edge back.
    await call(Actions.deleteBoard, ctx, { id: boardId });
    const trash = await call(Actions.listTrash, ctx, {});
    const items = trash.items;
    expect(items.length).toBeGreaterThanOrEqual(1);
    const restored = await call(Actions.restoreTrash, ctx, {
      id: items[0].id,
    });
    expect(restored.nodeCount).toBe(2);
    const back = await call(Actions.getBoard, ctx, {
      boardId: restored.boardId,
    });
    expect(back.nodes).toHaveLength(2);
    expect(back.edges).toHaveLength(1);
  });

  test("cross-board edge is rejected (v1.6.3 guard, integrated)", async () => {
    const ctx = makeCtx();
    const one = await call(Actions.createBoard, ctx, { name: "甲" });
    const two = await call(Actions.createBoard, ctx, { name: "乙" });
    const a = await call(Actions.createNode, ctx, {
      boardId: one.id, kind: "note", title: "甲卡",
      x: 0, y: 0, w: 240, h: 200, color: "orange", data: {},
    });
    const b = await call(Actions.createNode, ctx, {
      boardId: two.id, kind: "note", title: "乙卡",
      x: 0, y: 0, w: 240, h: 200, color: "orange", data: {},
    });
    await expect(
      call(Actions.createEdge, ctx, {
        boardId: one.id, fromId: a.node.id, toId: b.node.id,
      }),
    ).rejects.toThrow();
    const board = await call(Actions.getBoard, ctx, { boardId: one.id });
    expect(board.edges).toHaveLength(0);
  });

  test("getWorkspace auto-creates the first board", async () => {
    const ctx = makeCtx();
    const ws = await call(Actions.getWorkspace, ctx, {});
    expect(ws.boards).toHaveLength(1);
    expect(ws.boards[0].nodeCount).toBe(0);
  });
});

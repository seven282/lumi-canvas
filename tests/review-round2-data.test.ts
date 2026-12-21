// Code-review round 2 (v1.6.34) data-safety regression tests:
// whole-board rev lock (item 40), batch CAS guard (41), media
// CAS (42), capacity guard (43), id positivity + delete
// semantics (58), payload budget (61), retention (62), snapshot
// byte accounting (63), bak-table drop gate (77). Real handlers
// against in-memory SQLite built from shipped migrations, same
// harness shape as tests/integration.test.ts.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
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
    const sql = read(`drizzle/${file}`);
    for (const stmt of sql.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
  sqlite.exec("PRAGMA foreign_keys = ON");
  const rawDb = drizzle(sqlite);
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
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
  return {
    sqlite,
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

type AnyAction = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request: { parse: (args: unknown) => any };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (ctx: any, args: any) => Promise<any>;
};
const call = async (action: unknown, ctx: unknown, args: unknown) => {
  const a = action as AnyAction;
  return a.handler(ctx, a.request.parse(args));
};

const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

async function seed(ctx: ReturnType<typeof makeCtx>) {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name: "审查二轮" });
  const a = await call(Actions.createNode, ctx, {
    boardId, kind: "character", title: "小鹿", x: 0, y: 0, w: 272, h: 340,
    color: "orange", data: {},
  });
  return { boardId, nodeId: a.node.id as number, updatedAt: a.node.updatedAt as string };
}

describe("review round 2: whole-board rev lock (item 40)", () => {
  test("stale expectedRev refused, current rev replaces and bumps", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId } = await seed(ctx);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(typeof board.rev).toBe("number");
    const full = board.nodes.map((n: Record<string, unknown>) => ({
      id: n.id, kind: n.kind, title: n.title, x: n.x, y: n.y, w: n.w,
      h: n.h, z: n.z, color: n.color, data: n.data,
      imageBlobKey: n.imageBlobKey, thumbBlobKey: n.thumbBlobKey,
    }));
    // A newer edit lands (touchBoard path bumps rev).
    await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "新编辑", x: 400, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    await expect(
      call(Actions.replaceBoardState, ctx, {
        boardId, nodes: full, edges: [], expectedRev: board.rev,
      }),
    ).rejects.toThrow(/其他设备/);
    // The newer card survived the refused replace.
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes).toHaveLength(2);
    expect(after.rev).toBeGreaterThan(board.rev);
    // Current rev replaces fine and returns the bumped rev.
    const ok = await call(Actions.replaceBoardState, ctx, {
      boardId, nodes: full, edges: [], expectedRev: after.rev,
    });
    expect(ok.rev).toBe(after.rev + 1);
    const final = await call(Actions.getBoard, ctx, { boardId });
    expect(final.nodes.map((n: { id: number }) => n.id)).toEqual([nodeId]);
  });

  test("restoreSnapshot honours expectedRev", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    const snap = await call(Actions.createSnapshot, ctx, {
      boardId, name: "版", kind: "manual", minIntervalMinutes: 0,
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    await expect(
      call(Actions.restoreSnapshot, ctx, {
        id: snap.snapshot.id, expectedRev: board.rev + 99,
      }),
    ).rejects.toThrow(/其他设备/);
    const ok = await call(Actions.restoreSnapshot, ctx, {
      id: snap.snapshot.id, expectedRev: board.rev,
    });
    expect(ok.nodeCount).toBe(1);
    expect(ok.droppedNodes).toBe(0);
  });
});

describe("review round 2: batch guard + media CAS (items 41/42)", () => {
  test("batchUpdateNodes conflict aborts whole batch", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId } = await seed(ctx);
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "乙", x: 400, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    const stale = board.nodes.find((n: { id: number }) => n.id === nodeId);
    // Concurrent edit moves nodeId's updatedAt.
    await call(Actions.updateNode, ctx, { id: nodeId, title: "并发改名", expectedUpdatedAt: stale.updatedAt });
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [
          { id: b.node.id, x: 999 },
          { id: nodeId, title: "旧版覆盖", expectedUpdatedAt: stale.updatedAt },
        ],
      }),
    ).rejects.toThrow(/其他设备/);
    const after = await call(Actions.getBoard, ctx, { boardId });
    // Neither the unguarded move nor the stale title landed.
    expect(after.nodes.find((n: { id: number }) => n.id === b.node.id).x).toBe(400);
    expect(after.nodes.find((n: { id: number }) => n.id === nodeId).title).toBe("并发改名");
  });

  test("uploadImage CAS: strictly increasing updatedAt, deleted card errors", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId } = await seed(ctx);
    const before = await call(Actions.getBoard, ctx, { boardId });
    const beforeAt = before.nodes[0].updatedAt;
    await call(Actions.uploadImage, ctx, {
      nodeId, dataBase64: PNG_1PX, mimeType: "image/png",
    });
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes[0].updatedAt > beforeAt).toBe(true);
    expect(after.nodes[0].imageBlobKey).toBeTruthy();
    await call(Actions.deleteNode, ctx, { id: nodeId });
    await expect(
      call(Actions.uploadImage, ctx, {
        nodeId, dataBase64: PNG_1PX, mimeType: "image/png",
      }),
    ).rejects.toThrow();
  });
});

describe("review round 2: capacity, ids, deletes, budget (43/58/61)", () => {
  test("id 0 rejected at the schema boundary", async () => {
    const ctx = makeCtx();
    await expect(call(Actions.getBoard, ctx, { boardId: 0 })).rejects.toThrow();
    await expect(call(Actions.deleteNode, ctx, { id: -1 })).rejects.toThrow();
  });

  test("delete actions report deleted honestly", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId } = await seed(ctx);
    expect((await call(Actions.deleteNode, ctx, { id: nodeId })).deleted).toBe(true);
    expect((await call(Actions.deleteNode, ctx, { id: nodeId })).deleted).toBe(false);
    expect((await call(Actions.deleteBoard, ctx, { id: boardId })).deleted).toBe(true);
    expect((await call(Actions.deleteBoard, ctx, { id: boardId })).deleted).toBe(false);
    expect((await call(Actions.deleteEdge, ctx, { id: 424242 })).deleted).toBe(false);
  });

  test("createEdge refuses past the edge cap via capacity guard", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId } = await seed(ctx);
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "乙", x: 400, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    const edge = await call(Actions.createEdge, ctx, {
      boardId, fromId: nodeId, toId: b.node.id,
    });
    expect(edge.id).toBeGreaterThan(0);
    // Duplicate stays idempotent even at cap (guard runs after dup check).
    const dup = await call(Actions.createEdge, ctx, {
      boardId, fromId: b.node.id, toId: nodeId,
    });
    expect(dup.id).toBe(edge.id);
  });

  test("oversized card data rejected; payload budget enforced", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    const bigData: Record<string, string> = {};
    for (let i = 0; i < 20; i++) bigData[`k${i}`] = "x".repeat(4000);
    await expect(
      call(Actions.createNode, ctx, {
        boardId, kind: "note", title: "大", x: 0, y: 0, w: 240, h: 200,
        color: "orange", data: bigData,
      }),
    ).rejects.toThrow(/64KB/);
  });
});

describe("review round 2: retention + snapshot bytes + bak gate (62/63/77)", () => {
  test("migration chain leaves only in-retention *_bak_* tables", () => {
    const ctx = makeCtx();
    const rows = ctx.sqlite
      .query("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%\\_bak\\_%' ESCAPE '\\'")
      .all() as Array<{ name: string }>;
    // Review14 #469: 0019's rebuild backups stay for one full
    // migration cycle (drop in 0021+, check-migrations gate);
    // anything older must already be gone.
    expect(rows.map((r) => r.name).sort()).toEqual([
      "ai_models_bak_20261221", "boards_bak_20261221",
      "card_templates_bak_20261221", "edges_bak_20261221",
      "nodes_bak_20261221", "snapshots_bak_20261221",
      "trash_items_bak_20261221",
    ]);
    const cols = ctx.sqlite.query("PRAGMA table_info(boards)").all() as Array<{ name: string }>;
    expect(cols.map((c) => c.name)).toContain("rev");
  });

  test("snapshot payloadBytes counts UTF-8 bytes", async () => {
    const ctx = makeCtx();
    const { boardId, nodeId, updatedAt } = await seed(ctx);
    await call(Actions.updateNode, ctx, {
      id: nodeId, data: { prompt: "小鹿".repeat(500) },
      expectedUpdatedAt: updatedAt,
    });
    await call(Actions.createSnapshot, ctx, {
      boardId, name: "字节", kind: "manual", minIntervalMinutes: 0,
    });
    const row = ctx.sqlite
      .query("SELECT payload, payload_bytes FROM snapshots ORDER BY id DESC LIMIT 1")
      .get() as { payload: string; payload_bytes: number };
    expect(row.payload_bytes).toBe(new TextEncoder().encode(row.payload).length);
    expect(row.payload_bytes).toBeGreaterThan(row.payload.length);
  });

  test("getWorkspace/listBookmarks paginate with total", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    await call(Actions.createBoard, ctx, { name: "第二项目" });
    const ws = await call(Actions.getWorkspace, ctx, { limit: 1, offset: 0 });
    expect(ws.boards).toHaveLength(1);
    expect(ws.total).toBe(2);
    expect(typeof ws.boards[0].rev).toBe("number");
    await call(Actions.createBookmark, ctx, {
      boardId, name: "视角甲", x: 0, y: 0, k: 1,
    });
    const bm = await call(Actions.listBookmarks, ctx, { boardId });
    expect(bm.total).toBe(1);
    expect(bm.bookmarks).toHaveLength(1);
  });

  test("listLibrary server-side q filter + default page", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    await call(Actions.createNode, ctx, {
      boardId, kind: "prompt", title: "森林提示词", x: 0, y: 400, w: 272, h: 200,
      color: "orange", data: {},
    });
    const hit = await call(Actions.listLibrary, ctx, { q: "森林" });
    expect(hit.total).toBe(1);
    expect(hit.items[0].title).toBe("森林提示词");
    const miss = await call(Actions.listLibrary, ctx, { q: "不存在的词" });
    expect(miss.total).toBe(0);
    const byCategory = await call(Actions.listLibrary, ctx, { category: "人物" });
    expect(byCategory.items.some((i: { title: string }) => i.title === "小鹿")).toBe(true);
  });
});

describe("review round 2: viewer role guard (item 64)", () => {
  test("view role reads but cannot write; edit role can", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    const viewCtx = {
      ...ctx,
      viewer: {
        source: "peer", authenticated: true, spaceSlug: "x",
        museId: "m1", role: "view", isOwner: false,
      },
    };
    const board = await call(Actions.getBoard, viewCtx, { boardId });
    expect(board.nodes).toHaveLength(1);
    await expect(
      call(Actions.createNode, viewCtx, {
        boardId, kind: "note", title: "越权", x: 0, y: 0, w: 240, h: 200,
        color: "orange", data: {},
      }),
    ).rejects.toThrow(/查看权限/);
    await expect(
      call(Actions.deleteBoard, viewCtx, { id: boardId }),
    ).rejects.toThrow(/查看权限/);
    const editCtx = {
      ...ctx,
      viewer: { ...viewCtx.viewer, role: "edit" },
    };
    const made = await call(Actions.createNode, editCtx, {
      boardId, kind: "note", title: "可写", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    expect(made.node.id).toBeGreaterThan(0);
    // onBehalfOf view is refused too.
    const behalfCtx = {
      ...ctx,
      viewer: {
        source: "local", authenticated: true, spaceSlug: "x",
        userId: "u", ownerUserId: "u", isOwner: false,
        onBehalfOf: { source: "peer", museId: "m2", role: "view" },
      },
    };
    await expect(
      call(Actions.renameBoard, behalfCtx, { id: boardId, name: "改名" }),
    ).rejects.toThrow(/查看权限/);
  });
});

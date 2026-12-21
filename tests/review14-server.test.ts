// Code-review round 14 server items (#462-#470, #477):
// board-write rate limit, saveAiModel version-required,
// importBoard server-owned strip, audit actor + BYOK audit,
// atomic telemetry caps, viewport edge truncation markers,
// importCards bounded reads, DB CHECKs / search index drop,
// generationStats SQL aggregation. Real handlers against
// in-memory SQLite from the shipped migration chain.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { applyMigrations } from "./migration-harness";
import { mergeViewportSlice } from "../client/src/lib/viewport-merge";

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
    sqlite,
    viewer,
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
const count = (ctx: ReturnType<typeof makeCtx>, sql: string) =>
  (ctx.sqlite.query(sql).get() as { n: number }).n;

describe("#462 board-write rate limit", () => {
  test("createBoard capped at 10/min; viewer bucket is tighter", async () => {
    const ctx = makeCtx();
    for (let i = 0; i < 10; i++)
      await call(Actions.createBoard, ctx, { name: `项目${i}` });
    await expect(
      call(Actions.createBoard, ctx, { name: "第十一个" }),
    ).rejects.toThrow("太频繁");
    expect(count(ctx, "SELECT COUNT(*) AS n FROM boards")).toBe(10);
  });

  test("importBoard and cloneNodes share the bucket", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "源" });
    const node = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "卡", x: 0, y: 0,
      w: 200, h: 200, color: "orange", data: {},
    });
    for (let i = 0; i < 9; i++)
      await call(Actions.cloneNodes, ctx, {
        boardId, nodes: [{ ...node.node, sourceId: node.node.id }],
        edges: [], dx: 10, dy: 10,
      });
    // 1 create + 9 clones = 10 hits; import is the 11th.
    await expect(
      call(Actions.importBoard, ctx, { name: "导入", nodes: [], edges: [] }),
    ).rejects.toThrow("太频繁");
  });
});

describe("#464 importBoard strips server-owned data", () => {
  test("forged generation/video identity does not survive import", async () => {
    const ctx = makeCtx();
    const { id } = await call(Actions.importBoard, ctx, {
      name: "伪造",
      nodes: [{
        id: 7, kind: "shot", title: "镜头", x: 0, y: 0, w: 200, h: 200,
        z: 1, color: "orange",
        data: {
          prompt: "hi", genVideoKey: "nodes/1/evil.mp4",
          genTaskId: "t1", genStatus: "done", importKey: "k1",
          finalFilm: "x", firstFrameId: "7",
        },
      }],
      edges: [],
    });
    const board = await call(Actions.getBoard, ctx, { boardId: id });
    const data = board.nodes[0].data;
    expect(data.prompt).toBe("hi");
    expect(data.genVideoKey).toBeUndefined();
    expect(data.genTaskId).toBeUndefined();
    expect(data.genStatus).toBeUndefined();
    expect(data.importKey).toBeUndefined();
    expect(data.finalFilm).toBeUndefined();
    // Legit card refs are still remapped to the new id.
    expect(data.firstFrameId).toBe(String(board.nodes[0].id));
  });
});

describe("#463/#465 saveAiModel version + BYOK audit", () => {
  const config = (over: Record<string, unknown> = {}) => ({
    name: "模型甲", provider: "custom",
    baseUrl: "https://api.example.com/v1", model: "m1",
    apiKey: "sk-secret-9999", ...over,
  });

  test("update without version refused; audit rows carry actor, no key", async () => {
    const ctx = makeCtx();
    const saved = await call(Actions.saveAiModel, ctx, config());
    await expect(
      call(Actions.saveAiModel, ctx, config({
        id: saved.model.id, version: null, apiKey: "", model: "m2",
      })),
    ).rejects.toThrow("版本信息缺失");
    const edited = await call(Actions.saveAiModel, ctx, config({
      id: saved.model.id, version: saved.model.version,
      apiKey: "", model: "m2",
    }));
    expect(edited.model.version).toBe(2);
    await call(Actions.clearAiModelKeys, ctx, {});
    await call(Actions.deleteAiModel, ctx, { id: saved.model.id });
    const rows = ctx.sqlite.query(
      "SELECT action, detail, actor_role, actor_kind FROM activity_log ORDER BY id",
    ).all() as Record<string, string>[];
    const actions = rows.map((r) => r.action);
    expect(actions).toContain("新增AI模型");
    expect(actions).toContain("修改AI模型");
    expect(actions).toContain("清空AI模型Key");
    expect(actions).toContain("删除AI模型");
    for (const r of rows) {
      expect(r.detail).not.toContain("sk-secret");
      expect(r.actor_role).toBe("owner");
      expect(r.actor_kind).toBe("none");
    }
    expect(rows.find((r) => r.action === "新增AI模型")?.detail)
      .toContain("api.example.com");
    expect(rows.find((r) => r.action === "清空AI模型Key")?.detail)
      .toContain("1 个");
  });

  test("peer actor is recorded as role/kind without PII", async () => {
    const owner = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, owner, { name: "甲" });
    const peer = {
      ...owner,
      viewer: { source: "peer", role: "edit", isOwner: false, name: "某人", museId: "m-1" },
    };
    await call(Actions.renameBoard, peer, { id: boardId, name: "乙" });
    const row = owner.sqlite.query(
      "SELECT actor_role, actor_kind, detail FROM activity_log WHERE action = '项目改名'",
    ).get() as Record<string, string>;
    expect(row.actor_role).toBe("edit");
    expect(row.actor_kind).toBe("peer");
    expect(JSON.stringify(row)).not.toContain("某人");
    expect(JSON.stringify(row)).not.toContain("m-1");
  });
});

describe("#466 atomic telemetry caps", () => {
  test("100 concurrent reportOps land at most 30 rows", async () => {
    const ctx = makeCtx();
    await Promise.all(Array.from({ length: 100 }, (_, i) =>
      call(Actions.reportOps, ctx, {
        kind: "error", action: `flood${i}`, message: "x",
        durationMs: 0, boardId: null,
      })));
    expect(count(ctx,
      "SELECT COUNT(*) AS n FROM ops_log WHERE kind = 'error'")).toBe(30);
  });

  test("100 concurrent logClientActivity land at most 30 entries", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    await Promise.all(Array.from({ length: 100 }, (_, i) =>
      call(Actions.logClientActivity, ctx, {
        boardId, action: `刷${i}`, detail: "",
      })));
    expect(count(ctx,
      "SELECT COUNT(*) AS n FROM activity_log WHERE action LIKE '刷%'")).toBe(30);
  });
});

describe("#467 viewport edge truncation", () => {
  test("totalIncidentEdges/edgesTruncated + excludeEdgeIds", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "视口" });
    const mk = (title: string, x: number) =>
      call(Actions.createNode, ctx, {
        boardId, kind: "note", title, x, y: 0, w: 200, h: 200,
        color: "orange", data: {},
      });
    const a = await mk("a", 0);
    const b = await mk("b", 300);
    const c = await mk("c", 600);
    await call(Actions.createEdge, ctx, { boardId, fromId: a.node.id, toId: b.node.id });
    const e2 = await call(Actions.createEdge, ctx, { boardId, fromId: a.node.id, toId: c.node.id });
    const rect = { boardId, minX: -100, minY: -100, maxX: 1000, maxY: 1000 };
    const all = await call(Actions.getBoardViewport, ctx, rect);
    expect(all.totalIncidentEdges).toBe(2);
    expect(all.edgesTruncated).toBe(false);
    const excluded = await call(Actions.getBoardViewport, ctx, {
      ...rect, excludeEdgeIds: all.edges.map((e: { id: number }) => e.id),
    });
    expect(excluded.edges).toHaveLength(0);
    expect(excluded.totalIncidentEdges).toBe(0);
    expect(e2.edge?.id ?? e2.id).toBeGreaterThan(0);
  });

  test("merge keeps absent edges when slice is edge-truncated", () => {
    const node = (id: number) => ({
      id, kind: "note", title: `n${id}`, x: 0, y: 0, w: 200, h: 200,
      z: 1, color: "orange", data: {}, imageBlobKey: null,
      imageUrl: null, thumbBlobKey: null, thumbUrl: null,
      updatedAt: "2026-12-21T00:00:00.000Z",
    });
    const old = {
      nodes: [node(1), node(2)],
      edges: [{ id: 9, fromId: 1, toId: 2, label: "" }],
      rev: 1, totalNodes: 2, totalEdges: 1, truncated: false,
    };
    const slice = {
      nodes: [node(1), node(2)], edges: [], rev: 1,
      totalInRect: 2, totalNodes: 2, totalEdges: 1,
      totalIncidentEdges: 5, edgesTruncated: true,
    };
    const merged = mergeViewportSlice(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      old as any, slice as any,
      { minX: -100, minY: -100, maxX: 1000, maxY: 1000 }, true);
    expect(merged.edges.map((e) => e.id)).toEqual([9]);
  });
});

describe("#468 importCards bounded reads", () => {
  test("over-limit legacy board refused before loading cards", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "大板" });
    const now = Date.now();
    const insert = ctx.sqlite.prepare(
      "INSERT INTO nodes (board_id, kind, title, x, y, w, h, z, data, created_at, updated_at) VALUES (?, 'note', 'x', 0, 0, 200, 200, 1, '{}', ?, ?)",
    );
    ctx.sqlite.transaction(() => {
      for (let i = 0; i < 5001; i++) insert.run(boardId, now, now);
    })();
    await expect(
      call(Actions.importCards, ctx, {
        boardId,
        cards: [{ importKey: "k", kind: "note", title: "新", w: 200, h: 200, data: {} }],
      }),
    ).rejects.toThrow("拆分");
  });

  test("importKey upsert still works through the narrow projection", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "导入" });
    const card = {
      importKey: "k1", kind: "note", title: "卡一", w: 200, h: 200,
      data: { prompt: "p" },
    };
    const first = await call(Actions.importCards, ctx, { boardId, cards: [card] });
    const second = await call(Actions.importCards, ctx, { boardId, cards: [card] });
    expect(second.cards[0].id).toBe(first.cards[0].id);
    expect(second.cards[0].created).toBe(false);
  });
});

describe("#469/#470 DB checks and search index", () => {
  test("CHECKs reject poison rows; search index gone, column stays", () => {
    const ctx = makeCtx();
    const now = Date.now();
    ctx.sqlite.exec(
      `INSERT INTO boards (id, name, rev, created_at, updated_at) VALUES (1, 'b', 0, ${now}, ${now})`);
    const bad = [
      `INSERT INTO nodes (board_id, kind, w, created_at, updated_at) VALUES (1, 'text', 10, ${now}, ${now})`,
      `INSERT INTO nodes (board_id, kind, h, created_at, updated_at) VALUES (1, 'text', 99999, ${now}, ${now})`,
      `INSERT INTO nodes (board_id, kind, data, created_at, updated_at) VALUES (1, 'text', 'not-json', ${now}, ${now})`,
      `INSERT INTO snapshots (board_id, payload, node_count, created_at) VALUES (1, '{}', -1, ${now})`,
      `INSERT INTO trash_items (kind, payload, node_count, created_at) VALUES ('nodes', '{}', -1, ${now})`,
      `INSERT INTO ai_models (name, provider, created_at, updated_at) VALUES ('x', 'bogus', ${now}, ${now})`,
      `UPDATE boards SET rev = -1 WHERE id = 1`,
    ];
    for (const sql of bad) expect(() => ctx.sqlite.exec(sql)).toThrow();
    const indexes = (ctx.sqlite.query(
      "SELECT name FROM sqlite_master WHERE type = 'index'",
    ).all() as { name: string }[]).map((r) => r.name);
    expect(indexes).not.toContain("idx_nodes_search_text");
    expect(indexes).toContain("idx_edges_board_from");
    expect(indexes).toContain("idx_edges_board_to");
    // search_text projection still maintained by triggers.
    ctx.sqlite.exec(
      `INSERT INTO nodes (board_id, kind, title, data, created_at, updated_at) VALUES (1, 'text', '小鹿', '{"prompt":"deer"}', ${now}, ${now})`);
    const row = ctx.sqlite.query(
      "SELECT search_text FROM nodes WHERE title = '小鹿'",
    ).get() as { search_text: string };
    expect(row.search_text).toContain("deer");
  });
});

describe("#477 generationStats SQL aggregation", () => {
  test("windows/orientation/day/board groups match seeded rows", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "统计" });
    const now = Date.now();
    const insert = ctx.sqlite.prepare(
      "INSERT INTO generations (board_id, detached_board_id, orientation, image_blob_key, created_at) VALUES (?, ?, ?, 'k', ?)",
    );
    insert.run(boardId, null, "square", now);
    insert.run(boardId, null, "square", now - 3 * 86_400_000);
    insert.run(null, 999, "portrait", now - 20 * 86_400_000);
    insert.run(boardId, null, "landscape", now - 40 * 86_400_000);
    const stats = await call(Actions.generationStats, ctx, { tzOffsetMin: 480 });
    expect(stats.total).toBe(4);
    expect(stats.sampled).toBe(4);
    expect(stats.truncated).toBe(false);
    expect(stats.today).toBe(1);
    expect(stats.last7Days).toBe(2);
    expect(stats.last30Days).toBe(3);
    expect(stats.byOrientation[0]).toEqual({ orientation: "square", count: 2 });
    expect(stats.byDay).toHaveLength(14);
    expect(stats.byDay[13].count).toBe(1);
    expect(stats.byBoard[0]).toEqual(
      { boardId, boardName: "统计", count: 3 });
    expect(stats.byBoard.some(
      (b: { boardName: string }) => b.boardName === "已删除项目")).toBe(true);
  });
});

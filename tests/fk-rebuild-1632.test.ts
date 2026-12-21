// FK/CHECK table rebuild (v1.6.32, migration 0011): legacy
// data seeded on the pre-0011 schema (orphans, cross-board and
// self edges, dangling snapshot/generation/bookmark board ids,
// invalid enum values) must survive the rebuild with orphans
// removed, dangling rows detached, backups kept, duplicate
// indexes dropped and id high-water marks preserved — with
// PRAGMA foreign_keys ON and OFF. Action paths (delete board
// -> trash restore reattach -> purge) run with FK enforcement
// ON against the real handlers.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";

const root = join(import.meta.dir, "..");

function migrationFiles(): string[] {
  return readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

function applyMigration(sqlite: Database, file: string) {
  const sql = read(`drizzle/${file}`);
  for (const stmt of sql.split("--> statement-breakpoint")) {
    const trimmed = stmt.trim();
    if (trimmed) sqlite.exec(trimmed);
  }
}

function seedLegacy(sqlite: Database) {
  const now = 1797754328670;
  sqlite.exec(`
    INSERT INTO boards (id, name, created_at, updated_at) VALUES
      (1, '项目甲', ${now}, ${now}), (2, '项目乙', ${now}, ${now});
    INSERT INTO nodes (id, board_id, kind, title, created_at, updated_at) VALUES
      (10, 1, 'character', '小鹿', ${now}, ${now}),
      (11, 1, 'shot', '镜头', ${now}, ${now}),
      (20, 2, 'text', '乙卡', ${now}, ${now}),
      (30, 999, 'text', '孤儿卡', ${now}, ${now}),
      (31, 1, 'bogus-kind', '坏枚举卡', ${now}, ${now});
    INSERT INTO edges (id, board_id, from_id, to_id, label, created_at) VALUES
      (100, 1, 10, 11, '正常边', ${now}),
      (101, 1, 10, 20, '跨项目边', ${now}),
      (102, 1, 10, 10, '自环边', ${now}),
      (103, 1, 10, 777, '悬空边', ${now});
    INSERT INTO snapshots (id, board_id, name, kind, payload, node_count, edge_count, created_at) VALUES
      (200, 1, '正常快照', 'manual', '{"nodes":[],"edges":[]}', 0, 0, ${now}),
      (201, 888, '悬空快照', 'weird', '{"nodes":[],"edges":[]}', 0, 0, ${now});
    INSERT INTO generations (id, board_id, source_node_id, instruction, orientation, image_blob_key, created_at) VALUES
      (300, 1, 10, '正常生成', 'square', 'gen/a.png', ${now}),
      (301, 888, 10, '悬空生成', 'diagonal', 'gen/b.png', ${now});
    INSERT INTO view_bookmarks (id, board_id, name, created_at) VALUES
      (400, 1, '正常书签', ${now}), (401, 888, '悬空书签', ${now});
    INSERT INTO card_templates (id, name, kind, created_at, updated_at) VALUES
      (500, '模板', 'bogus', ${now}, ${now});
    INSERT INTO trash_items (id, board_id, kind, title, payload, created_at) VALUES
      (600, 888, 'weird', '回收站项', '{"nodes":[],"edges":[]}', ${now});
    INSERT INTO ops_log (id, kind, bucket, action, created_at) VALUES
      (700, 'weird', '', 'x', ${now});
    INSERT INTO nodes (id, board_id, kind, title, created_at, updated_at)
      VALUES (900, 1, 'text', '高水位', ${now}, ${now});
    DELETE FROM nodes WHERE id = 900;
  `);
}

function rebuiltDb(foreignKeys: boolean): Database {
  const sqlite = new Database(":memory:");
  const files = migrationFiles();
  // Pre-0019 chain (except 0011) first, legacy seed, then
  // 0011, then 0019+ (its CHECKs would reject the legacy
  // seed if applied before it — chronology is the point).
  for (const file of files.filter(
    (f) => !f.startsWith("0011") && f < "0019")) {
    applyMigration(sqlite, file);
  }
  seedLegacy(sqlite);
  if (foreignKeys) sqlite.exec("PRAGMA foreign_keys = ON");
  applyMigration(sqlite, "0011_fk_check_table_rebuild.sql");
  // The artificial order above ran 0017 before 0011, whose
  // rebuild dropped search_text again; re-apply 0017 so the
  // schema matches the real chain before 0019+ runs.
  applyMigration(sqlite, "0017_nodes_search_text.sql");
  for (const file of files.filter((f) => f >= "0019")) {
    applyMigration(sqlite, file);
  }
  return sqlite;
}

const rows = (sqlite: Database, sql: string) =>
  sqlite.query(sql).all() as Record<string, unknown>[];
const one = (sqlite: Database, sql: string) =>
  sqlite.query(sql).get() as Record<string, unknown> | null;

describe("migration 0011 FK/CHECK rebuild", () => {
  for (const foreignKeys of [true, false]) {
    test(`legacy data survives, orphans cleaned (foreign_keys=${foreignKeys ? "ON" : "OFF"})`, () => {
      const sqlite = rebuiltDb(foreignKeys);

      // Live rows preserved; orphan node and bad edges removed;
      // invalid kinds normalized, originals in backups.
      expect(rows(sqlite, "SELECT id FROM nodes ORDER BY id").map((r) => r.id))
        .toEqual([10, 11, 20, 31]);
      expect(one(sqlite, "SELECT kind FROM nodes WHERE id = 31")?.kind).toBe("text");
      expect(rows(sqlite, "SELECT id FROM edges ORDER BY id").map((r) => r.id))
        .toEqual([100]);
      expect(one(sqlite, "SELECT COUNT(*) AS n FROM nodes_bak_20261220")?.n).toBe(5);
      expect(one(sqlite, "SELECT COUNT(*) AS n FROM edges_bak_20261220")?.n).toBe(4);
      expect(one(sqlite, "SELECT kind FROM nodes_bak_20261220 WHERE id = 31")?.kind)
        .toBe("bogus-kind");

      // Dangling rows detached, attached rows untouched.
      expect(one(sqlite, "SELECT board_id, detached_board_id FROM snapshots WHERE id = 200"))
        .toEqual({ board_id: 1, detached_board_id: null });
      expect(one(sqlite, "SELECT board_id, detached_board_id, kind FROM snapshots WHERE id = 201"))
        .toEqual({ board_id: null, detached_board_id: 888, kind: "manual" });
      expect(one(sqlite, "SELECT board_id, detached_board_id, orientation FROM generations WHERE id = 301"))
        .toEqual({ board_id: null, detached_board_id: 888, orientation: "square" });
      expect(one(sqlite, "SELECT board_id, detached_board_id FROM view_bookmarks WHERE id = 401"))
        .toEqual({ board_id: null, detached_board_id: 888 });
      expect(one(sqlite, "SELECT kind FROM card_templates WHERE id = 500")?.kind).toBe("text");
      expect(one(sqlite, "SELECT kind FROM trash_items WHERE id = 600")?.kind).toBe("nodes");
      expect(one(sqlite, "SELECT kind FROM ops_log WHERE id = 700")?.kind).toBe("error");

      // Duplicate legacy indexes gone, idx_* set present.
      const indexes = rows(
        sqlite,
        "SELECT name FROM sqlite_master WHERE type = 'index'",
      ).map((r) => r.name);
      for (const dup of ["nodes_board_idx", "edges_board_idx", "snapshots_board_idx", "generations_source_idx"]) {
        expect(indexes).not.toContain(dup);
      }
      for (const kept of ["idx_nodes_board", "idx_edges_unique_pair", "idx_snapshots_board", "idx_generations_source", "idx_snapshots_detached"]) {
        expect(indexes).toContain(kept);
      }

      // FK definitions exist; no violations.
      const nodeFks = rows(sqlite, "PRAGMA foreign_key_list(nodes)");
      expect(nodeFks.some((r) => r.table === "boards" && r.on_delete === "CASCADE")).toBe(true);
      const edgeFks = rows(sqlite, "PRAGMA foreign_key_list(edges)");
      // Two composite FKs to nodes (one pragma row per column).
      const nodeFkIds = new Set(edgeFks.filter((r) => r.table === "nodes").map((r) => r.id));
      expect(nodeFkIds.size).toBe(2);
      const snapFks = rows(sqlite, "PRAGMA foreign_key_list(snapshots)");
      expect(snapFks.some((r) => r.table === "boards" && r.on_delete === "SET NULL")).toBe(true);
      expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);

      // Id high-water mark preserved across the rebuild.
      sqlite.exec(
        "INSERT INTO nodes (board_id, kind, title, created_at, updated_at) VALUES (1, 'text', '新卡', 1, 1)",
      );
      expect(Number(one(sqlite, "SELECT MAX(id) AS id FROM nodes")?.id)).toBeGreaterThan(900);
    });
  }

  test("CHECK and FK enforcement reject invalid writes", () => {
    const sqlite = rebuiltDb(true);
    expect(() =>
      sqlite.exec("INSERT INTO nodes (board_id, kind, created_at, updated_at) VALUES (1, 'bogus', 1, 1)"),
    ).toThrow();
    expect(() =>
      sqlite.exec("INSERT INTO nodes (board_id, kind, created_at, updated_at) VALUES (999, 'text', 1, 1)"),
    ).toThrow();
    // Cross-board edge rejected by the composite FK.
    expect(() =>
      sqlite.exec("INSERT INTO edges (board_id, from_id, to_id, created_at) VALUES (1, 10, 20, 1)"),
    ).toThrow();
    expect(() =>
      sqlite.exec("INSERT INTO edges (board_id, from_id, to_id, created_at) VALUES (1, 10, 10, 1)"),
    ).toThrow();
    expect(() =>
      sqlite.exec("INSERT INTO snapshots (board_id, kind, payload, created_at) VALUES (1, 'weird', '{}', 1)"),
    ).toThrow();
    // Deleting a board cascades nodes/edges and nulls snapshots.
    sqlite.exec("DELETE FROM boards WHERE id = 1");
    expect(one(sqlite, "SELECT COUNT(*) AS n FROM nodes WHERE board_id = 1")?.n).toBe(0);
    expect(one(sqlite, "SELECT COUNT(*) AS n FROM edges WHERE board_id = 1")?.n).toBe(0);
    expect(one(sqlite, "SELECT board_id FROM snapshots WHERE id = 200")?.board_id).toBeNull();
    expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);
  });

  test("fresh install: full migration chain is FK-clean", () => {
    const sqlite = new Database(":memory:");
    sqlite.exec("PRAGMA foreign_keys = ON");
    for (const file of migrationFiles()) applyMigration(sqlite, file);
    expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);
    expect(one(sqlite, "SELECT COUNT(*) AS n FROM boards")?.n).toBe(0);
  });
});

// Action-level: delete -> detach -> restore reattach -> purge,
// plus undo replace, all with FK enforcement ON.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = { request: { parse: (a: unknown) => any }; handler: (ctx: any, args: any) => Promise<any> };
const call = (action: unknown, ctx: unknown, args: unknown) => {
  const a = action as AnyAction;
  return a.handler(ctx, a.request.parse(args));
};

function makeCtx() {
  const sqlite = new Database(":memory:");
  for (const file of migrationFiles()) applyMigration(sqlite, file);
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
    ctx: {
      db: () => db,
      blobs: {
        put: async (key: string, bytes: Uint8Array) => { blobs.set(key, bytes); },
        getUrl: async (key: string) => `blob://${key}`,
        delete: async (key: string) => { blobs.delete(key); },
      },
      invalidateQueries: () => {},
    },
  };
}

describe("FK rebuild: trash detach/reattach/purge with enforcement ON", () => {
  test("delete board detaches, restore reattaches, purge cleans", async () => {
    const { sqlite, ctx } = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "FK 项目" });
    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "character", title: "小鹿", x: 0, y: 0, w: 272, h: 340, color: "orange", data: {},
    });
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "shot", title: "镜头", x: 400, y: 0, w: 320, h: 240, color: "orange", data: {},
    });
    await call(Actions.createEdge, ctx, { boardId, fromId: a.node.id, toId: b.node.id });
    await call(Actions.createSnapshot, ctx, { boardId, name: "版本一", kind: "manual" });
    await call(Actions.createBookmark, ctx, { boardId, name: "视角一", x: 0, y: 0, k: 1 });
    sqlite.exec(
      `INSERT INTO generations (board_id, source_node_id, instruction, image_blob_key, created_at)
       VALUES (${boardId}, ${a.node.id}, '生成图', 'gen/x.png', 1)`,
    );

    // Undo-style whole-board replace (delete + reinsert same ids)
    // must stay FK-clean.
    const board = await call(Actions.getBoard, ctx, { boardId });
    await call(Actions.replaceBoardState, ctx, {
      boardId,
      expectedRev: board.rev,
      nodes: board.nodes.map((n: Record<string, unknown>) => ({
        id: n.id, kind: n.kind, title: n.title, x: n.x, y: n.y, w: n.w, h: n.h,
        z: 1, color: n.color, data: n.data, imageBlobKey: n.imageBlobKey, thumbBlobKey: n.thumbBlobKey,
      })),
      edges: board.edges,
    });
    expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);

    await call(Actions.deleteBoard, ctx, { id: boardId });
    for (const table of ["snapshots", "generations", "view_bookmarks"]) {
      const row = one(sqlite, `SELECT board_id, detached_board_id FROM ${table}`);
      expect(row).toEqual({ board_id: null, detached_board_id: boardId });
    }
    expect(one(sqlite, "SELECT COUNT(*) AS n FROM nodes")?.n).toBe(0);

    const trash = await call(Actions.listTrash, ctx, {});
    const item = trash.items.find((t: { kind: string }) => t.kind === "board");
    const restored = await call(Actions.restoreTrash, ctx, { id: item.id });
    expect(restored.boardId).not.toBe(boardId);
    for (const table of ["snapshots", "generations", "view_bookmarks"]) {
      const row = one(sqlite, `SELECT board_id, detached_board_id FROM ${table}`);
      expect(row).toEqual({ board_id: restored.boardId, detached_board_id: null });
    }
    const snaps = await call(Actions.listSnapshots, ctx, { boardId: restored.boardId });
    expect(snaps.total).toBe(1);
    expect(snaps.snapshots[0].boardId).toBe(restored.boardId);

    // Delete again and purge: detached rows are removed for good.
    await call(Actions.deleteBoard, ctx, { id: restored.boardId });
    const trash2 = await call(Actions.listTrash, ctx, {});
    const item2 = trash2.items.find((t: { kind: string }) => t.kind === "board");
    await call(Actions.purgeTrash, ctx, { id: item2.id });
    for (const table of ["snapshots", "generations", "view_bookmarks"]) {
      expect(one(sqlite, `SELECT COUNT(*) AS n FROM ${table}`)?.n).toBe(0);
    }
    expect(rows(sqlite, "PRAGMA foreign_key_check")).toEqual([]);

    const health = await call(Actions.getHealth, ctx, {});
    expect(health.foreignKeys).toBe(true);
  });
});

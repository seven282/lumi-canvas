// Deep-review batches v1.6.10–v1.6.16 regression tests:
// CI/rate-limit, data integrity, CAS state, atomic trash,
// touch/keyboard, component adoption, perf/docs/pagination.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { isLegacyWorkflow } from "../scripts/workflow-shape.mjs";
import { z } from "./sdk-shim";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = { handler: (ctx: any, args: any) => Promise<any> };
const call = (action: unknown, ctx: unknown, args: unknown) =>
  (action as AnyAction).handler(ctx, args);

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

describe("v1.6.10 CI + rate limit", () => {
  test("sdk shim object().extend works (cloneNodes schema loads in CI)", () => {
    const base = z.object({ id: z.number() });
    const extended = base.extend({ sourceId: z.number() });
    expect(extended.parse({ id: 1, sourceId: 2 })).toEqual({
      id: 1,
      sourceId: 2,
    });
    expect(extended.safeParse({ id: 1 }).success).toBe(false);
  });

  test("CI and Release install the pinned drizzle-orm the integration tests import", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
    };
    const version = pkg.dependencies["drizzle-orm"];
    expect(version).toBeTruthy();
    // One shared gate-deps composite installs the pinned set;
    // canonical workflows must use it (no duplicated pack
    // lists). The remote legacy workflows (exact fingerprint,
    // v1.6.49 / CI #216) install the same pinned drizzle-orm
    // inline until the canonical files are pasted.
    expect(read(".github/actions/gate-deps/action.yml")).toContain(
      `npm pack drizzle-orm@${version}`,
    );
    for (const file of [".github/workflows/ci.yml", ".github/workflows/release.yml"]) {
      const text = read(file);
      if (isLegacyWorkflow(text)) {
        expect(text).toContain(`npm pack drizzle-orm@${version} --silent`);
      } else {
        expect(text).toContain("uses: ./.github/actions/gate-deps");
      }
    }
  });

  test("ops pruning never flushes live rate hits; reportOps is capped", async () => {
    const ctx = makeCtx();
    const now = Date.now();
    const insert = ctx.sqlite.prepare(
      "INSERT INTO ops_log (kind, bucket, action, detail, duration_ms, created_at) VALUES (?, ?, ?, '', 0, ?)",
    );
    // 1300 stale error rows (older than the report cap window)
    // plus 5 live rate hits inside the hour.
    for (let i = 0; i < 1300; i++) insert.run("error", "", "seed", now - 120_000);
    for (let i = 0; i < 5; i++) insert.run("rate", "generate", "seed", now - 1000);
    await call(Actions.reportOps, ctx, {
      kind: "error", action: "probe", message: "x", durationMs: 0, boardId: null,
    });
    const rate = ctx.sqlite
      .query("SELECT COUNT(*) AS n FROM ops_log WHERE kind = 'rate'")
      .get() as { n: number };
    expect(rate.n).toBe(5);
    const errors = ctx.sqlite
      .query("SELECT COUNT(*) AS n FROM ops_log WHERE kind = 'error'")
      .get() as { n: number };
    expect(errors.n).toBeLessThanOrEqual(801);
    // Cap: 30 reports in a minute, the rest dropped silently.
    for (let i = 0; i < 40; i++) {
      await call(Actions.reportOps, ctx, {
        kind: "slow", action: "flood", message: "", durationMs: 1, boardId: null,
      });
    }
    const slow = ctx.sqlite
      .query("SELECT COUNT(*) AS n FROM ops_log WHERE kind = 'slow'")
      .get() as { n: number };
    expect(slow.n).toBeLessThanOrEqual(30);
  });
});

describe("v1.6.11 data integrity", () => {
  test("explicit ids never reuse a deleted card's id", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "a", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "b", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    await call(Actions.deleteNode, ctx, { id: b.node.id });
    const imported = await call(Actions.importBoard, ctx, {
      name: "导入",
      nodes: [{
        id: 999, kind: "note", title: "n", x: 0, y: 0, w: 240, h: 200,
        z: 1, color: "orange", data: {},
      }],
      edges: [],
    });
    const board = await call(Actions.getBoard, ctx, { boardId: imported.id });
    expect(board.nodes[0].id).not.toBe(b.node.id);
    expect(board.nodes[0].id).toBeGreaterThan(b.node.id);
    expect(a.node.id).toBeLessThan(b.node.id);
  });

  test("edge pair unique index exists after migrations", () => {
    const ctx = makeCtx();
    const row = ctx.sqlite
      .query(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_edges_unique_pair'",
      )
      .get() as { name: string } | null;
    expect(row?.name).toBe("idx_edges_unique_pair");
    expect(read("server/src/shared-blobs.ts")).toContain("MAX_BOARD_NODES = 5000");
  });
});

describe("v1.6.12 CAS + no false success", () => {
  test("saving a deleted card throws instead of returning ok", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "a", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    await call(Actions.deleteNode, ctx, { id: a.node.id });
    await expect(
      call(Actions.updateNode, ctx, { id: a.node.id, title: "ghost", expectedUpdatedAt: a.node.updatedAt }),
    ).rejects.toThrow("不存在");
    await expect(
      call(Actions.renameBoard, ctx, { id: 424242, name: "ghost" }),
    ).rejects.toThrow("不存在");
  });

  test("stale expectedUpdatedAt is rejected, fresh one saves", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "a", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    const fresh = board.nodes[0].updatedAt as string;
    const saved = await call(Actions.updateNode, ctx, {
      id: a.node.id, title: "b", expectedUpdatedAt: fresh,
    });
    expect(saved.ok).toBe(true);
    await expect(
      call(Actions.updateNode, ctx, {
        id: a.node.id, title: "c", expectedUpdatedAt: fresh,
      }),
    ).rejects.toThrow();
  });
});

describe("v1.6.13 atomic trash", () => {
  test("delete lands trash + removal together; restore returns the card", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    const a = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "a", x: 0, y: 0, w: 240, h: 200,
      color: "orange", data: {},
    });
    await call(Actions.deleteNode, ctx, { id: a.node.id });
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(0);
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.total).toBe(1);
    const restored = await call(Actions.restoreTrash, ctx, { id: trash.items[0].id });
    expect(restored.nodeCount).toBe(1);
    // Source guard: trash insert rides the delete batch.
    expect(read("server/src/actions/nodes.ts")).toContain("prepareTrashNodes");
    expect(read("server/src/shared.ts")).toContain("prepareTrashNodes");
  });
});

describe("v1.6.14/15 touch, keyboard, components", () => {
  test("bare dialogs use the shared keyboard contract", () => {
    for (const file of [
      "client/src/components/panels/UiDesign.tsx",
      "client/src/components/panels/UiGenerate.tsx",
      "client/src/components/panels/TimelinePreview.tsx",
      "client/src/components/panels/HistoryPanel.tsx",
    ]) {
      expect(read(file)).toContain("useDialogKeyboard");
    }
    // v1.6.28: help moved onto DialogShell, which owns the
    // same keyboard contract (useDialogKeyboard inside).
    expect(read("client/src/components/chrome/HelpDialog.tsx")).toContain(
      "<DialogShell",
    );
    expect(read("client/src/components/ui/Dialog.tsx")).toContain(
      "useDialogKeyboard(props.onClose",
    );
    expect(read("client/src/styles/chrome.css")).toContain(
      "button { min-height: var(--touch); }",
    );
  });

  test("dialog close buttons use the unified IconButton", () => {
    // v1.6.28: help close lives in the unified DialogHeader
    // top bar, whose close is the shared IconButton.
    expect(read("client/src/components/chrome/HelpDialog.tsx")).toContain("<DialogHeader");
    expect(read("client/src/components/ui/Dialog.tsx")).toContain("<IconButton");
    expect(read("client/src/components/panels/UiGenerate.tsx")).toContain("<IconButton");
    expect(read("client/src/components/panels/UiDesign.tsx")).toContain("<IconButton");
  });
});

describe("v1.6.16 perf/docs/pagination", () => {
  test("API docs cover every action file (74 actions)", () => {
    const api = read("docs/API.md");
    expect(api).toContain("共 74 个 action");
    for (const name of ["generateUiDesign", "listBookmarks", "saveSubjectAsset"]) {
      expect(api).toContain(name);
    }
    expect(read("scripts/gen-api-docs.mjs")).toContain("未登记在 gen-api-docs DOMAINS");
  });

  test("list endpoints report totals instead of truncating silently", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "甲" });
    await call(Actions.createSnapshot, ctx, {
      boardId, name: "s1", kind: "manual", minIntervalMinutes: 0,
    });
    const snaps = await call(Actions.listSnapshots, ctx, { boardId, limit: 1, offset: 0 });
    expect(snaps.total).toBeGreaterThanOrEqual(1);
    const activity = await call(Actions.listActivity, ctx, { boardId: null, limit: 1, offset: 0 });
    expect(activity.entries.length).toBeLessThanOrEqual(1);
    expect(activity.total).toBeGreaterThanOrEqual(activity.entries.length);
  });
});

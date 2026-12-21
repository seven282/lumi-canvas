// Code-review round 11 (v1.6.51) data-safety regression
// tests: content CAS stamp mandatory (P0 #355), restore
// rev-check before backup (#356), getBoard missing board
// (#360), edge pre-validation (#362), ai_models name
// uniqueness (#358), viewer-scoped activity (#359),
// rate-limit viewer bucket + atomic record (#357), FK
// board-existence guard (#354), upload orphan order (#363).
// Real handlers against in-memory SQLite from shipped
// migrations, same harness shape as integration.test.ts.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { applyMigrations } from "./migration-harness";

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
    blobStore: blobs,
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

async function seed(ctx: ReturnType<typeof makeCtx>) {
  const { id: boardId } = await call(Actions.createBoard, ctx, {
    name: "审查11轮",
  });
  const a = await call(Actions.createNode, ctx, {
    boardId, kind: "character", title: "小鹿", x: 0, y: 0,
    w: 272, h: 340, color: "orange", data: {},
  });
  return { boardId, node: a.node };
}

describe("review11 #355 content CAS stamp is mandatory", () => {
  test("title/data without stamp refused; geometry still free", async () => {
    const ctx = makeCtx();
    const { node } = await seed(ctx);
    await expect(
      call(Actions.updateNode, ctx, { id: node.id, title: "覆盖" }),
    ).rejects.toThrow("版本信息");
    await expect(
      call(Actions.updateNode, ctx, { id: node.id, data: { prompt: "x" } }),
    ).rejects.toThrow("版本信息");
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [{ id: node.id, data: { prompt: "x" } }],
      }),
    ).rejects.toThrow("版本信息");
    const moved = await call(Actions.updateNode, ctx, {
      id: node.id, x: 10, color: "teal",
    });
    expect(moved.ok).toBe(true);
    const saved = await call(Actions.updateNode, ctx, {
      id: node.id, title: "定稿", expectedUpdatedAt: moved.updatedAt,
    });
    expect(saved.ok).toBe(true);
  });
});

describe("review11 #356/#360 restore + getBoard honesty", () => {
  test("stale-rev restore leaves the snapshot set untouched", async () => {
    const ctx = makeCtx();
    const { boardId, node } = await seed(ctx);
    const snap = await call(Actions.createSnapshot, ctx, {
      boardId, name: "v1", kind: "manual", minIntervalMinutes: 0,
    });
    const before = await call(Actions.listSnapshots, ctx, { boardId });
    await call(Actions.updateNode, ctx, { id: node.id, x: 99 });
    const board = await call(Actions.getBoard, ctx, { boardId });
    await expect(
      call(Actions.restoreSnapshot, ctx, {
        id: snap.snapshot.id, expectedRev: board.rev - 1,
      }),
    ).rejects.toThrow("其他设备");
    const after = await call(Actions.listSnapshots, ctx, { boardId });
    expect(after.total).toBe(before.total);
    expect(
      after.snapshots.map((s: { id: number }) => s.id),
    ).toEqual(before.snapshots.map((s: { id: number }) => s.id));
  });

  test("getBoard on a missing board throws, not an empty board", async () => {
    const ctx = makeCtx();
    await expect(
      call(Actions.getBoard, ctx, { boardId: 424242 }),
    ).rejects.toThrow("不存在");
  });
});

describe("review11 #362 edge pre-validation", () => {
  test("duplicate edge id / self-loop / duplicate pair refused readably", async () => {
    const ctx = makeCtx();
    const { boardId, node } = await seed(ctx);
    const b = await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "乙", x: 400, y: 0,
      w: 240, h: 200, color: "orange", data: {},
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    const full = board.nodes.map((n: Record<string, unknown>) => ({
      id: n.id, kind: n.kind, title: n.title, x: n.x, y: n.y,
      w: n.w, h: n.h, z: n.z, color: n.color, data: n.data,
      imageBlobKey: n.imageBlobKey, thumbBlobKey: n.thumbBlobKey,
    }));
    const base = { boardId, nodes: full, expectedRev: board.rev };
    await expect(
      call(Actions.replaceBoardState, ctx, {
        ...base,
        edges: [
          { id: 1, fromId: node.id, toId: b.node.id, label: "" },
          { id: 1, fromId: b.node.id, toId: node.id, label: "" },
        ],
      }),
    ).rejects.toThrow("重复的连线");
    await expect(
      call(Actions.replaceBoardState, ctx, {
        ...base,
        edges: [
          { id: 1, fromId: node.id, toId: b.node.id, label: "" },
          { id: 2, fromId: b.node.id, toId: node.id, label: "" },
        ],
      }),
    ).rejects.toThrow("重复的连线");
    expect(() =>
      (Actions.replaceBoardState as AnyAction).request.parse({
        ...base,
        edges: [{ id: 1, fromId: node.id, toId: node.id, label: "" }],
      }),
    ).toThrow();
  });
});

describe("review11 #358/#359/#354 models, viewer scope, FK guard", () => {
  test("ai_models duplicate name refused on rename; DB index exists", async () => {
    const ctx = makeCtx();
    const one = await call(Actions.saveAiModel, ctx, {
      name: "甲模型", provider: "custom",
      baseUrl: "https://example.com/v1", model: "m1", apiKey: "sk-test-1",
    });
    const two = await call(Actions.saveAiModel, ctx, {
      name: "乙模型", provider: "custom",
      baseUrl: "https://example.com/v1", model: "m2", apiKey: "sk-test-2",
    });
    await expect(
      call(Actions.saveAiModel, ctx, {
        id: two.model.id, version: two.model.version,
        name: "甲模型", provider: "custom",
        baseUrl: "https://example.com/v1", model: "m2", apiKey: "",
      }),
    ).rejects.toThrow("同名");
    expect(one.model.id).not.toBe(two.model.id);
    const idx = ctx.sqlite
      .query("SELECT name FROM sqlite_master WHERE type='index' AND name='ai_models_name_lower_unique'")
      .all();
    expect(idx).toHaveLength(1);
  });

  test("read-only viewer listActivity must scope to a board", async () => {
    const owner = makeCtx();
    const { boardId } = await seed(owner);
    const viewerCtx = {
      ...owner,
      viewer: { source: "peer", role: "view", isOwner: false },
    };
    await expect(
      call(Actions.listActivity, viewerCtx, {}),
    ).rejects.toThrow("当前项目");
    const scoped = await call(Actions.listActivity, viewerCtx, { boardId });
    expect(Array.isArray(scoped.entries)).toBe(true);
    const all = await call(Actions.listActivity, owner, {});
    expect(all.total).toBeGreaterThan(0);
  });

  test("createNode into a deleted board cannot orphan a card", async () => {
    const ctx = makeCtx();
    const { boardId } = await seed(ctx);
    ctx.sqlite.exec(`DELETE FROM boards WHERE id = ${boardId}`);
    await expect(
      call(Actions.createNode, ctx, {
        boardId, kind: "note", title: "孤儿", x: 0, y: 0,
        w: 240, h: 200, color: "orange", data: {},
      }),
    ).rejects.toThrow();
    const orphans = ctx.sqlite
      .query("SELECT COUNT(*) AS n FROM nodes WHERE board_id = ?")
      .get(boardId) as { n: number };
    // Seed card was cascade-deleted with the board (FK on in
    // this harness); the refused create added nothing back.
    expect(orphans.n).toBe(0);
  });
});

describe("review11 #357/#363 rate limit + upload order", () => {
  test("viewer bucket is separate and capped lower than owner", async () => {
    const owner = makeCtx();
    const { boardId, node } = await seed(owner);
    // Fill the viewer ai bucket to its quarter cap (15/min).
    const now = Date.now();
    const insert = owner.sqlite.prepare(
      "INSERT INTO ops_log (kind, bucket, action, board_id, detail, duration_ms, created_at) VALUES ('rate', 'ai:v', 'x', ?, '', 0, ?)",
    );
    for (let i = 0; i < 15; i++) insert.run(boardId, now - 1000);
    const viewerCtx = {
      ...owner,
      viewer: { source: "peer", role: "use", isOwner: false },
    };
    await expect(
      call(Actions.aiAssist, viewerCtx, {
        nodeId: node.id, mode: "ask", instruction: "润色",
      }),
    ).rejects.toThrow("太频繁");
    // Owner bucket untouched by the viewer's hits: the owner
    // call gets past the limiter (and fails later on the
    // missing inference fake, not on rate limiting).
    await expect(
      call(Actions.aiAssist, owner, { nodeId: node.id, mode: "ask", instruction: "润色" }),
    ).rejects.not.toThrow("太频繁");
  });

  test("corrupt stored data refuses upload before any blob is stored", async () => {
    const ctx = makeCtx();
    const { node } = await seed(ctx);
    const audio = await call(Actions.createNode, ctx, {
      boardId: node.boardId, kind: "audio", title: "配音", x: 0, y: 400,
      w: 272, h: 200, color: "orange", data: {},
    });
    // Review14 #469: the json_valid CHECK rejects '{broken'
    // outright; a valid-JSON non-object is the remaining
    // corrupt shape the handler guard must still refuse.
    expect(() => ctx.sqlite.exec(
      `UPDATE nodes SET data = '{broken' WHERE id = ${audio.node.id}`,
    )).toThrow();
    ctx.sqlite.exec(
      `UPDATE nodes SET data = '"broken"' WHERE id = ${audio.node.id}`,
    );
    // Minimal MP3 frame header bytes the sniffer accepts.
    const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x00, 0, 0, 0, 0]);
    await expect(
      call(Actions.uploadAudio, ctx, {
        nodeId: audio.node.id,
        dataBase64: mp3.toString("base64"),
        mimeType: "audio/mpeg", fileName: "a.mp3",
      }),
    ).rejects.toThrow("存量数据已损坏");
    expect(ctx.blobStore.size).toBe(0);
  });
});

describe("review11 library search fields (#368)", () => {
  test("prompt/tags 字段可搜，uiDesign 大字段不参与扫描", async () => {
    const ctx = makeCtx();
    const { node } = await seed(ctx);
    await call(Actions.createNode, ctx, {
      boardId: node.boardId, kind: "prompt", title: "夜景", x: 0, y: 500,
      w: 272, h: 200, color: "orange",
      data: { prompt: "月光森林小鹿", tags: "治愈" },
    });
    await call(Actions.createNode, ctx, {
      boardId: node.boardId, kind: "ui", title: "首页稿", x: 0, y: 800,
      w: 272, h: 200, color: "orange",
      data: { uiDesign: "月光森林小鹿".repeat(50) },
    });
    const hit = await call(Actions.listLibrary, ctx, { q: "月光森林" });
    expect(hit.total).toBe(1);
    expect(hit.items[0].title).toBe("夜景");
    const byTag = await call(Actions.listLibrary, ctx, { q: "治愈" });
    expect(byTag.total).toBe(1);
  });
});

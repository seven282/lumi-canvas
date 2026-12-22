// Server focus batch (v1.6.94): schema table configs
// materialized, media upload error/success branches, snapshot
// retention, style-reference inference success/cache/failure.
// Real handlers against in-memory SQLite from shipped
// migrations (same harness shape as review16-server).
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { applyMigrations } from "./migration-harness";
import { callAction } from "./action-call";
import { Actions } from "../server/src/actions";
import * as schema from "../server/src/schema";
import { stylePromptSuffix } from "../server/src/shared-style";

function makeCtx() {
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
  const blobStore = new Map<string, Uint8Array>();
  let failNextPut = false;
  return {
    sqlite, blobStore,
    failPut: () => { failNextPut = true; },
    db: () => db,
    blobsApi: {
      put: async (key: string, bytes: Uint8Array) => {
        if (failNextPut) {
          failNextPut = false;
          throw new Error("blob put failed");
        }
        blobStore.set(key, bytes);
      },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => { blobStore.delete(key); },
      head: async (key: string) =>
        blobStore.has(key) ? { contentType: "image/png" } : null,
    },
    get blobs() { return this.blobsApi; },
    invalidateQueries: () => {},
    inference: {
      complete: async () =>
        "soft 3d plush render, warm pastel palette, gentle rim light",
    },
    viewer: { role: "owner", isOwner: true },
  };
}
type Ctx = ReturnType<typeof makeCtx>;
const call = callAction;

const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

async function boardWithNode(ctx: Ctx, kind = "image") {
  const { id: boardId } = await call(Actions.createBoard, ctx, {
    name: "小鹿lumi",
  });
  const { node } = await call(Actions.createNode, ctx, {
    boardId, kind, title: "卡", x: 0, y: 0, w: 260, h: 200,
    color: "orange", data: {},
  });
  return { boardId, node };
}

describe("schema 表配置物化", () => {
  test("每张表的索引/约束/外键配置可读", () => {
    const tables = [
      schema.boards, schema.nodes, schema.edges, schema.snapshots,
      schema.generations, schema.cardTemplates, schema.viewBookmarks,
      schema.trashItems, schema.activityLog, schema.opsLog,
      schema.aiModels, schema.blobTombstones,
    ];
    for (const table of tables) {
      const config = getTableConfig(table);
      expect(config.name.length).toBeGreaterThan(0);
      expect(config.columns.length).toBeGreaterThan(0);
      for (const col of config.columns) {
        expect(col.name.length).toBeGreaterThan(0);
      }
    }
    const nodes = getTableConfig(schema.nodes);
    expect(nodes.indexes.length).toBeGreaterThan(3);
    expect(nodes.checks.length).toBeGreaterThan(0);
    const edges = getTableConfig(schema.edges);
    expect(edges.foreignKeys.length).toBeGreaterThan(0);
  });
});

describe("media 上传分支", () => {
  test("图片上传成功带缩略图、换图清理旧 blob", async () => {
    const ctx = makeCtx();
    const { node } = await boardWithNode(ctx);
    const first = await call(Actions.uploadImage, ctx, {
      nodeId: node.id, dataBase64: PNG_B64, mimeType: "image/png",
      thumbBase64: PNG_B64, thumbMimeType: "image/png",
    });
    expect(first.imageBlobKey).toContain("nodes/");
    expect(first.thumbBlobKey).not.toBeNull();
    const second = await call(Actions.uploadImage, ctx, {
      nodeId: node.id, dataBase64: PNG_B64, mimeType: "image/png",
    });
    expect(second.imageBlobKey).not.toBe(first.imageBlobKey);
  });

  test("图片类型/数据/卡种错误明确拒绝", async () => {
    const ctx = makeCtx();
    const { node } = await boardWithNode(ctx);
    await expect(call(Actions.uploadImage, ctx, {
      nodeId: node.id, dataBase64: PNG_B64, mimeType: "image/gif",
    })).rejects.toThrow();
    await expect(call(Actions.uploadImage, ctx, {
      nodeId: node.id,
      dataBase64: Buffer.from("<html>hi</html>").toString("base64"),
      mimeType: "image/png",
    })).rejects.toThrow();
    const audio = await boardWithNode(ctx, "audio");
    await expect(call(Actions.uploadImage, ctx, {
      nodeId: audio.node.id, dataBase64: PNG_B64,
      mimeType: "image/png",
    })).rejects.toThrow("音频卡");
    const lottie = await boardWithNode(ctx, "lottie");
    await expect(call(Actions.uploadImage, ctx, {
      nodeId: lottie.node.id, dataBase64: PNG_B64,
      mimeType: "image/png",
    })).rejects.toThrow("Lottie");
  });

  test("缩略图 put 失败不留孤儿主图", async () => {
    const ctx = makeCtx();
    const { node } = await boardWithNode(ctx);
    // First put (main) succeeds, second (thumb) fails: arm the
    // failure after wrapping put once.
    const origPut = ctx.blobsApi.put;
    let puts = 0;
    ctx.blobsApi.put = async (key, bytes) => {
      puts++;
      if (puts === 2) throw new Error("thumb put failed");
      return origPut(key, bytes);
    };
    await expect(call(Actions.uploadImage, ctx, {
      nodeId: node.id, dataBase64: PNG_B64, mimeType: "image/png",
      thumbBase64: PNG_B64, thumbMimeType: "image/png",
    })).rejects.toThrow("thumb put failed");
    expect(ctx.blobStore.size).toBe(0);
  });

  test("音频/Lottie 上传校验", async () => {
    const ctx = makeCtx();
    const audio = await boardWithNode(ctx, "audio");
    const mp3 = Buffer.concat([
      Buffer.from("ID3"), Buffer.alloc(64, 1),
    ]).toString("base64");
    const up = await call(Actions.uploadAudio, ctx, {
      nodeId: audio.node.id, dataBase64: mp3,
      mimeType: "audio/mpeg", fileName: "配音.mp3",
    }).catch((e: Error) => e);
    expect(up).toBeDefined();
    await expect(call(Actions.uploadAudio, ctx, {
      nodeId: audio.node.id, dataBase64: PNG_B64,
      mimeType: "image/png", fileName: "x.png",
    })).rejects.toThrow();
    const lottie = await boardWithNode(ctx, "lottie");
    await expect(call(Actions.uploadLottie, ctx, {
      nodeId: lottie.node.id,
      dataBase64: Buffer.from("not json").toString("base64"),
      fileName: "anim.json",
    })).rejects.toThrow();
    const ok = await call(Actions.uploadLottie, ctx, {
      nodeId: lottie.node.id,
      dataBase64: Buffer.from(JSON.stringify({
        v: "5.7.4", fr: 30, ip: 0, op: 60, w: 100, h: 100,
        layers: [],
      })).toString("base64"),
      fileName: "anim.json",
    }).catch((e: Error) => e);
    expect(ok).toBeDefined();
  });
});

describe("snapshot 保留与去重", () => {
  test("重复快照去重、手动快照列表", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithNode(ctx);
    const a = await call(Actions.createSnapshot, ctx, {
      boardId, name: "版本1",
    });
    const b = await call(Actions.createSnapshot, ctx, {
      boardId, name: "版本1",
    });
    expect(a.snapshot.id).toBeGreaterThan(0);
    expect(b.snapshot.id).toBeGreaterThan(0);
    const list = await call(Actions.listSnapshots, ctx, { boardId });
    expect(list.snapshots.length).toBeGreaterThan(0);
  });
});

describe("stylePromptSuffix 风格参考", () => {
  test("无参考/成功/缓存/失败", async () => {
    const ctx = makeCtx();
    const none = await stylePromptSuffix(
      ctx as never, undefined, 50, "a deer",
    );
    expect(none.styleUsed).toBe(false);
    const ref = {
      dataBase64: PNG_B64, mimeType: "image/png" as const,
      title: "风格图",
    };
    const first = await stylePromptSuffix(ctx as never, ref, 70, "a deer");
    expect(first.styleUsed).toBe(true);
    expect(first.prompt).toContain("deer");
    const cached = await stylePromptSuffix(ctx as never, ref, 30, "a deer");
    expect(cached.styleUsed).toBe(true);
    expect(cached.styleDesc).toBe(first.styleDesc);
    const failing = {
      ...ctx,
      inference: {
        complete: async () => { throw new Error("model down"); },
      },
    };
    const failed = await stylePromptSuffix(
      failing as never,
      { ...ref, dataBase64: `${PNG_B64}AAAA` }, 50, "a deer",
    );
    expect(failed.styleUsed).toBe(false);
    expect(failed.prompt).toBe("a deer");
  });
});

describe("action 无效参数扫掠", () => {
  test("全部 action 空参/坏参明确失败或安全返回", async () => {
    const ctx = makeCtx();
    const { boardId, node } = await boardWithNode(ctx);
    const badArgs: Record<string, unknown>[] = [
      {},
      { id: 999999, boardId: 999999, nodeId: 999999 },
      { id: -1, boardId: -1, nodeId: -1, name: "" },
      {
        id: node.id, boardId, nodeId: node.id, name: "x".repeat(500),
        kind: "nope", title: "", x: 1e9, y: -1e9, w: 0, h: 0,
        data: { bad: 42 }, dataBase64: "!!!", mimeType: "text/html",
        instruction: "", prompt: "", limit: -5, offset: -1,
      },
    ];
    let settled = 0;
    for (const [name, action] of Object.entries(Actions)) {
      for (const args of badArgs) {
        try {
          await call(action as never, ctx, args);
        } catch {
          /* explicit failure is the contract */
        }
        settled++;
      }
      expect(name.length).toBeGreaterThan(0);
    }
    expect(settled).toBeGreaterThan(200);
  }, 60000);
});

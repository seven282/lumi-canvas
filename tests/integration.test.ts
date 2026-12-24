// Integration tests (v1.6.8, expanded review item 23): real
// server action handlers against a real in-memory SQLite DB
// built from the shipped drizzle migrations. Every call goes
// through the action's own request schema first, exactly as
// the runtime invokes it. Coverage is counted by action name
// and asserted at the measured 80 of 80 at the bottom (fix
// 280); AI/generation actions run against injected fakes
// (generate_media/inference/spawnTask/BYOK fetch), including
// failure-cleanup paths. The floor only rises. In CI the SDK
// is the tests/sdk-shim.ts stand-in; locally the real SDK.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { registerGenerationCases } from "./fixD-generation-cases";
import { registerImportCases } from "./import-cards-cases";
import { registerVideoGenCases } from "./video-gen-cases";
import { applyMigrations } from "./migration-harness";
function makeCtx() {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  // FK enforcement ON (v1.6.32): every action path exercised
  // here must satisfy the migration-0011 foreign keys, whether
  // or not the production runtime enables the pragma.
  sqlite.exec("PRAGMA foreign_keys = ON");
  const rawDb = drizzle(sqlite);
  // The runtime ctx.db adds batch(); drizzle bun-sqlite has
  // none, so the stub runs one sqlite transaction and returns
  // per-statement results like production (review 136).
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
    // Test-only handle so generation cleanup (discardBlob on a
    // deleted source card / CAS loss) is assertable (fix 280).
    blobStore: blobs,
  };
}
// Handler invocation the way the runtime does it: parse the
// request through the action's own schema (defaults fill,
// unknown keys strip, invalid values throw before the handler
// runs), then call the handler with the parsed args.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyAction = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  request: { parse: (args: unknown) => any };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (ctx: any, args: any) => Promise<any>;
};
const coveredActions = new Set<string>();
const call = async (action: unknown, ctx: unknown, args: unknown) => {
  const entry = Object.entries(Actions).find(([, v]) => v === action);
  if (entry) coveredActions.add(entry[0]);
  const a = action as AnyAction;
  return a.handler(ctx, a.request.parse(args));
};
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
      expectedUpdatedAt: a.node.updatedAt,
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
const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const b64 = (bytes: number[]) => Buffer.from(bytes).toString("base64");
async function seedBoard(ctx: unknown, name = "集成扩展") {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name });
  const mk = (kind: string, title: string, x: number) =>
    call(Actions.createNode, ctx, {
      boardId, kind, title, x, y: 0, w: 272, h: 340, color: "orange", data: {},
    });
  return { boardId, mk };
}
describe("integration: nodes/edges/clone/import/batch (item 23)", () => {
  test("duplicate, batch update, clone, insert-on-edge, edge label/delete", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await seedBoard(ctx);
    const a = await mk("character", "甲", 0);
    const b = await mk("shot", "乙", 400);
    const dup = await call(Actions.duplicateNode, ctx, { id: a.node.id });
    expect(dup.node.id).not.toBe(a.node.id);
    expect(dup.node.title).toContain("甲");
    // Schema parse fills defaults and rejects a garbage
    // optimistic-lock timestamp before the handler runs.
    await expect(
      call(Actions.batchUpdateNodes, ctx, {
        updates: [{ id: a.node.id, x: 10, expectedUpdatedAt: "not-a-date" }],
      }),
    ).rejects.toThrow();
    const okBatch = await call(Actions.batchUpdateNodes, ctx, {
      updates: [
        { id: a.node.id, x: 10 },
        { id: b.node.id, x: 410 },
      ],
    });
    expect(okBatch.ok).toBe(true);
    const edge = await call(Actions.createEdge, ctx, {
      boardId, fromId: a.node.id, toId: b.node.id,
    });
    const labelled = await call(Actions.updateEdgeLabel, ctx, {
      id: edge.id, label: "参考",
    });
    expect(labelled.ok).toBe(true);
    const inserted = await call(Actions.insertNodeOnEdge, ctx, {
      boardId, edgeId: edge.id, kind: "note", title: "中间卡",
      x: 200, y: 0, w: 240, h: 200,
    });
    expect(inserted.node.id).toBeGreaterThan(0);
    let board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.edges).toHaveLength(2);
    const clone = await call(Actions.cloneNodes, ctx, {
      boardId,
      nodes: [
        {
          sourceId: a.node.id, id: a.node.id, kind: "character", title: "甲",
          x: 10, y: 0, w: 272, h: 340, z: 1, color: "orange", data: {},
          imageBlobKey: null,
        },
        {
          sourceId: b.node.id, id: b.node.id, kind: "shot", title: "乙",
          x: 410, y: 0, w: 272, h: 340, z: 2, color: "orange", data: {},
          imageBlobKey: null,
        },
      ],
      edges: [{ fromId: a.node.id, toId: b.node.id, label: "" }],
      dx: 36, dy: 36,
    });
    expect(clone.nodes).toHaveLength(2);
    expect(clone.nodes[0].id).not.toBe(a.node.id);
    const edgeId = board.edges[0].id;
    await call(Actions.deleteEdge, ctx, { id: edgeId });
    board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.edges.some((e: { id: number }) => e.id === edgeId)).toBe(false);
  });
  test("deleteNode/deleteNodes trash + purge/empty, import + replace state", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await seedBoard(ctx, "删除与导入");
    const a = await mk("note", "删一", 0);
    const b = await mk("note", "删二", 300);
    const c = await mk("note", "留", 600);
    await call(Actions.deleteNode, ctx, { id: a.node.id });
    const deleted = await call(Actions.deleteNodes, ctx, {
      ids: [b.node.id], boardId,
    });
    expect(deleted.deleted).toBe(1);
    let trash = await call(Actions.listTrash, ctx, {});
    expect(trash.items.length).toBeGreaterThanOrEqual(1);
    await call(Actions.purgeTrash, ctx, { id: trash.items[0].id });
    const emptied = await call(Actions.emptyTrash, ctx, {});
    expect(emptied.purged).toBeGreaterThanOrEqual(1);
    trash = await call(Actions.listTrash, ctx, {});
    expect(trash.items).toHaveLength(0);
    const imported = await call(Actions.importBoard, ctx, {
      name: "导入项目",
      nodes: [
        { id: 101, kind: "character", title: "导入甲", x: 0, y: 0, w: 272, h: 340, z: 1, color: "orange", data: {} },
        { id: 102, kind: "shot", title: "导入乙", x: 400, y: 0, w: 320, h: 240, z: 2, color: "orange", data: {} },
      ],
      edges: [{ fromId: 101, toId: 102, label: "" }],
    });
    expect(imported.nodeCount).toBe(2);
    const importedBoard = await call(Actions.getBoard, ctx, {
      boardId: imported.id,
    });
    expect(importedBoard.nodes).toHaveLength(2);
    expect(importedBoard.edges).toHaveLength(1);
    // Imported ids are remapped, never the source ids.
    expect(importedBoard.nodes.some((n: { id: number }) => n.id === 101)).toBe(false);
    const beforeReplace = await call(Actions.getBoard, ctx, { boardId });
    const replaced = await call(Actions.replaceBoardState, ctx, {
      boardId,
      expectedRev: beforeReplace.rev,
      nodes: [
        {
          id: c.node.id, kind: "note", title: "留·改", x: 600, y: 0,
          w: 272, h: 340, z: 3, color: "orange", data: {}, imageBlobKey: null,
        },
      ],
      edges: [],
    });
    expect(replaced.ok).toBe(true);
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.nodes).toHaveLength(1);
    expect(after.nodes[0].title).toBe("留·改");
  });
  test("schema rejects out-of-bound args before the handler", async () => {
    const ctx = makeCtx();
    const { boardId } = await seedBoard(ctx, "校验");
    await expect(
      call(Actions.createNode, ctx, {
        boardId, kind: "not-a-kind", title: "x", x: 0, y: 0, w: 272, h: 340,
      }),
    ).rejects.toThrow();
    await expect(
      call(Actions.createBoard, ctx, { name: "  " }),
    ).rejects.toThrow();
    await expect(
      call(Actions.renameBoard, ctx, { id: boardId, name: "n".repeat(61) }),
    ).rejects.toThrow();
  });
});
describe("integration: boards/bookmarks/snapshots/ops (item 23)", () => {
  test("rename, sync status, health, bookmarks, snapshot lifecycle", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await seedBoard(ctx, "改名前");
    await mk("note", "快照卡", 0);
    await call(Actions.renameBoard, ctx, { id: boardId, name: "改名后" });
    const ws = await call(Actions.getWorkspace, ctx, {});
    expect(ws.boards[0].name).toBe("改名后");
    const sync = await call(Actions.getSyncStatus, ctx, { boardId });
    expect(sync.nodeCount).toBe(1);
    const health = await call(Actions.getHealth, ctx, {});
    expect(health.ok).toBe(true);
    expect(health.boards).toBeGreaterThanOrEqual(1);
    const bm = await call(Actions.createBookmark, ctx, {
      boardId, name: "常用区", x: 10, y: 20, k: 1,
    });
    let bookmarks = await call(Actions.listBookmarks, ctx, { boardId });
    expect(bookmarks.bookmarks).toHaveLength(1);
    await call(Actions.renameBookmark, ctx, { id: bm.id, name: "新名字" });
    bookmarks = await call(Actions.listBookmarks, ctx, { boardId });
    expect(bookmarks.bookmarks[0].name).toBe("新名字");
    await call(Actions.deleteBookmark, ctx, { id: bm.id });
    bookmarks = await call(Actions.listBookmarks, ctx, { boardId });
    expect(bookmarks.bookmarks).toHaveLength(0);
    const snap = await call(Actions.createSnapshot, ctx, {
      boardId, name: "版本一", kind: "manual", minIntervalMinutes: 0,
    });
    const preview = await call(Actions.getSnapshotPreview, ctx, {
      id: snap.snapshot.id,
    });
    expect(preview.nodes).toHaveLength(1);
    const boardNow = await call(Actions.getBoard, ctx, { boardId });
    const restored = await call(Actions.restoreSnapshot, ctx, {
      id: snap.snapshot.id, expectedRev: boardNow.rev,
    });
    expect(restored.nodeCount).toBe(1);
    await call(Actions.deleteSnapshot, ctx, { id: snap.snapshot.id });
    const snaps = await call(Actions.listSnapshots, ctx, { boardId });
    expect(
      snaps.snapshots.some(
        (s: { id: number }) => s.id === snap.snapshot.id,
      ),
    ).toBe(false);
  });
  test("activity + ops logging and listing", async () => {
    const ctx = makeCtx();
    const { boardId } = await seedBoard(ctx, "日志");
    await call(Actions.logClientActivity, ctx, {
      boardId, action: "导出", detail: "资产包",
    });
    const activity = await call(Actions.listActivity, ctx, { boardId });
    expect(activity.entries.length).toBeGreaterThanOrEqual(1);
    await call(Actions.reportOps, ctx, {
      kind: "slow", action: "保存", message: "慢", durationMs: 5000, boardId,
    });
    const ops = await call(Actions.listOps, ctx, {});
    expect(ops.entries.length).toBeGreaterThanOrEqual(1);
  });
});
describe("integration: library/templates/subject/media (item 23)", () => {
  test("template save/list/apply/delete, library list/insert, board template", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await seedBoard(ctx, "模板库");
    const a = await mk("character", "模板卡", 0);
    const tpl = await call(Actions.saveTemplate, ctx, {
      nodeId: a.node.id, name: "我的模板",
    });
    const templates = await call(Actions.listTemplates, ctx, {});
    expect(templates.templates.some((t: { id: number }) => t.id === tpl.id)).toBe(true);
    const applied = await call(Actions.applyTemplate, ctx, {
      templateId: tpl.id, boardId, x: 500, y: 0,
    });
    expect(applied.node.id).not.toBe(a.node.id);
    await call(Actions.deleteTemplate, ctx, { id: tpl.id });
    const library = await call(Actions.listLibrary, ctx, {});
    expect(library.items.length).toBeGreaterThanOrEqual(1);
    const inserted = await call(Actions.insertFromLibrary, ctx, {
      sourceNodeId: a.node.id, boardId, x: 900, y: 0,
    });
    expect(inserted.node.id).not.toBe(a.node.id);
    const fromTemplate = await call(Actions.createBoardFromTemplate, ctx, {
      template: "short-drama", name: "短剧项目",
    });
    const templated = await call(Actions.getBoard, ctx, {
      boardId: fromTemplate.id,
    });
    expect(templated.nodes.length).toBeGreaterThan(0);
  });
  test("subject asset save/list/apply", async () => {
    const ctx = makeCtx();
    const { boardId, mk } = await seedBoard(ctx, "主体包");
    const subject = await mk("subject", "小鹿主体", 0);
    const saved = await call(Actions.saveSubjectAsset, ctx, {
      nodeId: subject.node.id,
    });
    const assets = await call(Actions.listSubjectAssets, ctx, {});
    expect(assets.assets.some((t: { id: number }) => t.id === saved.id)).toBe(true);
    const applied = await call(Actions.applySubjectAsset, ctx, {
      assetId: saved.id, boardId, x: 600, y: 0,
    });
    expect(applied.node.id).not.toBe(subject.node.id);
  });
  test("uploadImage magic-byte rejection + valid PNG, clear, audio, lottie", async () => {
    const ctx = makeCtx();
    const { mk } = await seedBoard(ctx, "媒体");
    const img = await mk("image", "图卡", 0);
    // Renamed HTML declared as PNG: magic bytes must reject it.
    await expect(
      call(Actions.uploadImage, ctx, {
        nodeId: img.node.id,
        dataBase64: b64([...Buffer.from("<html>not an image</html>")]),
        mimeType: "image/png",
      }),
    ).rejects.toThrow();
    const uploaded = await call(Actions.uploadImage, ctx, {
      nodeId: img.node.id, dataBase64: PNG_1PX, mimeType: "image/png",
    });
    expect(uploaded.imageUrl).toContain("blob://");
    const thumb = await call(Actions.setNodeThumbnail, ctx, {
      nodeId: img.node.id, imageBlobKey: uploaded.imageBlobKey,
      thumbBase64: PNG_1PX, thumbMimeType: "image/png",
    });
    expect(thumb.thumbUrl).toContain("blob://");
    await call(Actions.clearImage, ctx, { nodeId: img.node.id });
    const audio = await mk("audio", "音频卡", 400);
    const audioUp = await call(Actions.uploadAudio, ctx, {
      nodeId: audio.node.id,
      dataBase64: b64([...Buffer.from("ID3"), 3, 0, 0, 0, 0, 0, 0]),
      mimeType: "audio/mpeg",
      fileName: "voice.mp3",
    });
    expect(audioUp.audioUrl).toContain("blob://");
    const lottie = await mk("lottie", "动画卡", 800);
    const lottieJson = JSON.stringify({
      v: "5.7.4", fr: 30, ip: 0, op: 60, w: 200, h: 200,
      layers: [{ ty: 4, nm: "layer" }],
    });
    const lottieUp = await call(Actions.uploadLottie, ctx, {
      nodeId: lottie.node.id,
      dataBase64: Buffer.from(lottieJson).toString("base64"),
      fileName: "anim.json",
    });
    expect(lottieUp.lottieUrl).toContain("blob://");
  });
  test("generation history list/stats/delete on empty history", async () => {
    const ctx = makeCtx();
    const { mk } = await seedBoard(ctx, "生成历史");
    const a = await mk("character", "生成卡", 0);
    const gens = await call(Actions.listGenerations, ctx, { nodeId: a.node.id });
    expect(gens.generations).toHaveLength(0);
    const stats = await call(Actions.generationStats, ctx, {});
    expect(stats.total).toBe(0);
    await call(Actions.deleteGeneration, ctx, { id: 999999 });
  });
});
describe("integration: AI actions with fake inference (item 59)", () => {
  // Generation/AI handlers used to have zero integration
  // coverage because they need a model; a fake inference that
  // returns schema-shaped values exercises the real handler
  // paths (rate limit, context assembly, activity log).
  test("aiAssist / expandPrompt / translatePrompt via fake inference", async () => {
    const base = makeCtx();
    const ctx = {
      ...base,
      inference: {
        complete: async (_prompt: string, opts: { schema: unknown }) => {
          void opts;
          return {
            text: "a small deer, soft light",
            shots: [],
            prompt: "a small deer, consistent character design",
            negative: "no text, no watermark",
          };
        },
      },
    };
    const { boardId, mk } = await seedBoard(ctx, "AI 集成");
    const card = await mk("character", "小鹿", 0);
    const assist = await call(Actions.aiAssist, ctx, {
      nodeId: card.node.id, mode: "rewrite-prompt", instruction: "",
    });
    expect(assist.text).toContain("deer");
    const expanded = await call(Actions.expandPrompt, ctx, {
      name: "小鹿", appearance: "圆脸小鹿", outfit: "", vibe: "治愈", style: "",
    });
    expect(expanded.prompt).toContain("deer");
    const translated = await call(Actions.translatePrompt, ctx, {
      text: "一只小鹿", target: "en",
    });
    expect(translated.text).toContain("deer");
    expect(boardId).toBeGreaterThan(0);
  });
});
describe("integration: getBoardViewport rect paging (v1.6.55)", () => {
  test("rect intersection, paging, incident edges, totals, bad rect/board", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "视口" });
    const mk = (title: string, x: number, y: number) =>
      call(Actions.createNode, ctx, {
        boardId, kind: "note", title, x, y, w: 200, h: 200,
        color: "orange", data: {},
      });
    const a = await mk("内", 0, 0);
    const b = await mk("边上", 900, 0); // intersects maxX=1000
    const far = await mk("外", 5000, 5000);
    await call(Actions.createEdge, ctx, { boardId, fromId: a.node.id, toId: far.node.id });
    await call(Actions.createEdge, ctx, { boardId, fromId: a.node.id, toId: b.node.id });
    const page1 = await call(Actions.getBoardViewport, ctx, {
      boardId, minX: 0, minY: 0, maxX: 1000, maxY: 1000, limit: 1, offset: 0,
    });
    expect([page1.totalInRect, page1.totalNodes, page1.totalEdges]).toEqual([2, 3, 2]);
    expect(page1.nodes).toHaveLength(1);
    expect(page1.rev).toBeGreaterThan(0);
    const page2 = await call(Actions.getBoardViewport, ctx, {
      boardId, minX: 0, minY: 0, maxX: 1000, maxY: 1000, limit: 1, offset: 1,
    });
    const ids = [...page1.nodes, ...page2.nodes].map((n: { id: number }) => n.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids).not.toContain(far.node.id);
    // Incident edges: page holding card a sees both edges.
    const all = await call(Actions.getBoardViewport, ctx, { boardId, minX: 0, minY: 0, maxX: 1000, maxY: 1000 });
    expect(all.edges).toHaveLength(2);
    const empty = await call(Actions.getBoardViewport, ctx, { boardId, minX: -9000, minY: -9000, maxX: -8000, maxY: -8000 });
    expect([empty.nodes.length, empty.totalInRect]).toEqual([0, 0]);
    await expect(call(Actions.getBoardViewport, ctx, { boardId, minX: 100, minY: 0, maxX: 0, maxY: 100 })).rejects.toThrow();
    await expect(call(Actions.getBoardViewport, ctx, { boardId: 999999, minX: 0, minY: 0, maxX: 100, maxY: 100 })).rejects.toThrow();
  });
});
registerImportCases({ call, makeCtx, PNG_1PX });
registerGenerationCases({ call, makeCtx, seedBoard, PNG_1PX });
registerVideoGenCases({ call, makeCtx, PNG_1PX });
describe("integration: round15 actions", () => {
  test("listBoardGenerations + importNodeVideo backfill", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "历史与视频" });
    const shot = await call(Actions.createNode, ctx, {
      boardId, kind: "shot", title: "镜1", x: 0, y: 0, w: 320, h: 240,
      color: "orange", data: {},
    });
    const hist = await call(Actions.listBoardGenerations, ctx, { boardId });
    expect(hist.total).toBe(0);
    const mp4 = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0]);
    const out = await call(Actions.importNodeVideo, ctx, {
      nodeId: shot.node.id, dataBase64: mp4.toString("base64"), mimeType: "video/mp4",
    });
    expect(out.videoUrl).toContain("gen-video/import-");
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes[0].genVideoUrl).toContain("gen-video/import-");
    await expect(call(Actions.importNodeVideo, ctx, {
      nodeId: shot.node.id,
      dataBase64: Buffer.from("not a video").toString("base64"),
      mimeType: "video/mp4",
    })).rejects.toThrow();
  });
});
describe("integration: action coverage count (fix 280)", () => {
  test("getGlossary serves the packed dictionary (review17 #570)", async () => {
    const ctx = makeCtx();
    const r = await call(Actions.getGlossary, ctx, {});
    expect(r.packed.length).toBe(6);
  });
  test("editorSpeech without a configured model rejects honestly", async () => {
    const ctx = makeCtx();
    await expect(call(Actions.editorSpeech, ctx, {
      kind: "tts", modelId: 999, text: "你好",
    })).rejects.toThrow();
    await expect(call(Actions.editorSpeech, ctx, {
      kind: "asr", modelId: 999, text: "",
    })).rejects.toThrow();
  });
  test("all 85 of 85 actions exercised through schema + handler (floor only rises)", () => {
    const total = Object.keys(Actions).length;
    expect(total).toBe(85);
    expect(coveredActions.size).toBeGreaterThanOrEqual(85);
  });
});

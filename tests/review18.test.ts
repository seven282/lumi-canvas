// Review18 regressions (behavior, no source reads): Veo key
// origin gate, aux key shape gate, ZIP import guards + stream
// roundtrip, per-board retention/audit buckets, snapshot manual
// cap, library subject+aux atomic landing, CAS zero-row throw,
// boot-crash helpers, export-linked pure functions.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { callAction } from "./action-call";
import { Actions } from "../server/src/actions";
import { downloadVideo } from "../server/src/video-byok";
import { parseAuxImages } from "../server/src/actions/subject-aux";
import { pruneRetention } from "../server/src/board-retention";
import { logActivity } from "../server/src/shared-ops";
import { casUpdateNode } from "../server/src/board-cas";
import { parseStoredZip } from "../client/src/lib/zip-import";
import { writeZipStream } from "../client/src/lib/zip-async";
import { crashThemeOf, clearBootCaches, requireRootEl, BOOT_CACHE_KEYS }
  from "../client/src/lib/boot-crash";
import { linkedIn, nodePackText } from "../client/src/lib/export-linked";
import type { CanvasNode } from "../client/src/lib/types";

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
            (stmts: { all: () => unknown }[]) => stmts.map((s) => s.all()),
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
    db: () => db,
    viewer: undefined,
    agent: { spawnTask: async () => ({ ok: true }) },
    blobs: {
      put: async (key: string, bytes: Uint8Array) => { blobs.set(key, bytes); },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => { blobs.delete(key); },
    },
    invalidateQueries: () => {},
  };
}
type Ctx = ReturnType<typeof makeCtx>;
const concat = (chunks: Uint8Array[]): ArrayBuffer => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out.buffer as ArrayBuffer;
};
const call = callAction;
async function board(ctx: Ctx, name = "B") {
  const { id } = await call(Actions.createBoard, ctx, { name });
  return id as number;
}
const count = (ctx: Ctx, sql: string) =>
  (ctx.sqlite.query(sql).get() as { n: number }).n;

describe("review18", () => {
  test("#584 首跳异源不带 key，同源带 key", async () => {
    const mp4 = new Uint8Array(16);
    mp4.set([0, 0, 0, 24], 0); mp4.set([102, 116, 121, 112], 4);
    const seen: (string | null)[] = [];
    const fetchFn = (async (_url: string, init: RequestInit) => {
      seen.push(new Headers(init.headers as HeadersInit).get("authorization"));
      return new Response(mp4, { status: 200 });
    }) as typeof fetch;
    const base = {
      fetchFn, resolveFn: async () => ["93.184.216.34"],
      headers: { Authorization: "Bearer secret" },
      allowedOrigins: ["https://vendor.example.com"],
    };
    await downloadVideo("https://evil.example.net/v.mp4", base);
    await downloadVideo("https://vendor.example.com/v.mp4", base);
    expect(seen).toEqual([null, "Bearer secret"]);
  });

  test("#594 auxImages 伪造 key 被形状门禁丢弃", () => {
    const raw = JSON.stringify([
      { title: "ok", imageBlobKey: "img/abc123.png", thumbBlobKey: "img/t.png" },
      { title: "bad", imageBlobKey: "../etc/passwd", thumbBlobKey: null },
      { title: "bad2", imageBlobKey: "x".repeat(600), thumbBlobKey: null },
      { title: "badthumb", imageBlobKey: "img/ok.png", thumbBlobKey: "../x.png" },
    ]);
    const out = parseAuxImages(raw);
    expect(out.map((a) => a.title)).toEqual(["ok", "badthumb"]);
    expect(out[1]?.thumbBlobKey).toBeNull();
    expect(parseAuxImages("not json")).toEqual([]);
    expect(parseAuxImages(undefined)).toEqual([]);
  });

  test("#596 ZIP 流式往返 + 重名/压缩条目/损坏拒绝", async () => {
    const chunks: Uint8Array[] = [];
    await writeZipStream([
      { name: "a.txt", data: new TextEncoder().encode("hello") },
      { name: "b/c.txt", data: new TextEncoder().encode("world") },
    ], async (c) => { if (c instanceof Uint8Array) chunks.push(c); });
    const buf = concat(chunks);
    const files = parseStoredZip(buf);
    expect(new TextDecoder().decode(files.get("a.txt"))).toBe("hello");
    expect(new TextDecoder().decode(files.get("b/c.txt"))).toBe("world");
    const dup: Uint8Array[] = [];
    await writeZipStream([
      { name: "a.txt", data: new Uint8Array([1]) },
      { name: "a.txt", data: new Uint8Array([2]) },
    ], async (c) => { if (c instanceof Uint8Array) dup.push(c); });
    const dupBuf = concat(dup);
    expect(() => parseStoredZip(dupBuf)).toThrow();
    const patched = new Uint8Array(buf.slice(0));
    patched[8] = 8; // local header method = deflate
    expect(() => parseStoredZip(patched.buffer as ArrayBuffer)).toThrow();
    expect(() => parseStoredZip(new ArrayBuffer(10))).toThrow();
  });

  test("#590 boot-crash 纯函数", () => {
    expect(crashThemeOf("light")).not.toEqual(crashThemeOf("dark"));
    expect(crashThemeOf(null)).toEqual(crashThemeOf("dark"));
    expect(crashThemeOf(undefined)).toEqual(crashThemeOf("dark"));
    const removed: string[] = [];
    clearBootCaches({ removeItem: (k: string) => { removed.push(k); } });
    expect(removed).toEqual([...BOOT_CACHE_KEYS]);
    clearBootCaches({ removeItem: () => { throw new Error("no"); } });
    expect(requireRootEl("el")).toBe("el");
    expect(() => requireRootEl(null)).toThrow("missing generated space root");
  });

  test("#591 retention 分桶只删超限项目最旧，整板条目豁免", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A"); const b = await board(ctx, "B");
    const ins = ctx.sqlite.prepare(
      "INSERT INTO trash_items (board_id, kind, title, payload, node_count, created_at) VALUES (?, ?, ?, '{}', 1, ?)");
    for (let i = 0; i < 205; i++) ins.run(a, "nodes", `a${i}`, 1000 + i);
    for (let i = 0; i < 5; i++) ins.run(b, "nodes", `b${i}`, 1000 + i);
    for (let i = 0; i < 3; i++) ins.run(a, "board", `board${i}`, 500 + i);
    const out = await pruneRetention(ctx as never, "trashItems");
    expect(out.count).toBe(5);
    expect(count(ctx, `SELECT count(*) n FROM trash_items WHERE board_id=${a} AND kind='nodes'`)).toBe(200);
    expect(count(ctx, `SELECT count(*) n FROM trash_items WHERE board_id=${b}`)).toBe(5);
    expect(count(ctx, "SELECT count(*) n FROM trash_items WHERE kind='board'")).toBe(3);
    expect(count(ctx, `SELECT count(*) n FROM trash_items WHERE title='a0'`)).toBe(0);
    expect(count(ctx, `SELECT count(*) n FROM trash_items WHERE title='a204'`)).toBe(1);
  });

  test("#592 审计上限按项目分桶不互挤", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A"); const b = await board(ctx, "B");
    const ins = ctx.sqlite.prepare(
      "INSERT INTO activity_log (board_id, board_name, action, detail, created_at) VALUES (?, 'A', 'x', 'y', ?)");
    const now = Date.now();
    ctx.sqlite.transaction(() => {
      for (let i = 0; i < 5600; i++) ins.run(a, now);
    })();
    const beforeA = count(ctx, `SELECT count(*) n FROM activity_log WHERE board_id=${a}`);
    await logActivity(ctx as never, b, "测试", "b 的一条");
    // B's write must not prune A's bucket.
    expect(count(ctx, `SELECT count(*) n FROM activity_log WHERE board_id=${a}`)).toBe(beforeA);
    await logActivity(ctx as never, a, "测试", "a 的一条");
    // A's own write prunes A back to the cap.
    expect(count(ctx, `SELECT count(*) n FROM activity_log WHERE board_id=${a}`)).toBe(5000);
    expect(count(ctx, `SELECT count(*) n FROM activity_log WHERE board_id=${b} AND action='测试'`)).toBe(1);
  });

  test("#593 manual 快照全局软上限拒绝新建", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A");
    ctx.sqlite.prepare(
      "INSERT INTO snapshots (board_id, name, kind, payload, payload_hash, payload_bytes, node_count, edge_count, created_at) VALUES (?, 'big', 'manual', '{}', 'h', ?, 0, 0, ?)",
    ).run(a, 193 * 1024 * 1024, Date.now());
    await expect(call(Actions.createSnapshot, ctx,
      { boardId: a, name: "new", kind: "manual" })).rejects.toThrow("192MB");
  });

  test("#595 insertFromLibrary 主体+aux 一次落地，内部身份不旅行", async () => {
    const ctx = makeCtx();
    const src = await board(ctx, "SRC"); const dst = await board(ctx, "DST");
    const aux = await call(Actions.createNode, ctx, {
      boardId: src, kind: "image", title: "辅助图", x: 0, y: 0,
      w: 200, h: 200, color: "orange", data: {},
    });
    ctx.sqlite.prepare("UPDATE nodes SET image_blob_key='img/aux.png' WHERE id=?")
      .run(aux.node.id);
    const subj = await call(Actions.createNode, ctx, {
      boardId: src, kind: "subject", title: "主体", x: 300, y: 0,
      w: 260, h: 320, color: "orange",
      data: { refIds: String(aux.node.id), subjectAsset: "forged", auxImages: "[]" },
    });
    const out = await call(Actions.insertFromLibrary, ctx, {
      sourceNodeId: subj.node.id, boardId: dst, x: 100, y: 100,
    });
    expect(out.node.boardId).toBe(dst);
    expect(out.auxNodes.length).toBe(1);
    expect(out.edges.length).toBe(1);
    expect(out.node.data.subjectAsset).toBeUndefined();
    expect(out.node.data.auxImages).toBeUndefined();
    expect(out.node.data.refIds).toBe(String(out.auxNodes[0]?.id));
    expect(count(ctx, `SELECT count(*) n FROM nodes WHERE board_id=${dst}`)).toBe(2);
    expect(count(ctx, `SELECT count(*) n FROM edges WHERE board_id=${dst}`)).toBe(1);
  });

  test("#589 casUpdateNode 过期 updatedAt 零行抛错不写", async () => {
    const ctx = makeCtx();
    const a = await board(ctx, "A");
    const { node } = await call(Actions.createNode, ctx, {
      boardId: a, kind: "note", title: "原", x: 0, y: 0,
      w: 260, h: 200, color: "orange", data: {},
    });
    const row = ctx.sqlite.query("SELECT updated_at FROM nodes WHERE id=?")
      .get(node.id) as { updated_at: number };
    await expect(casUpdateNode(ctx as never,
      { id: node.id, updatedAt: new Date(row.updated_at - 1000) },
      { title: "覆盖" })).rejects.toThrow();
    const after = ctx.sqlite.query("SELECT title FROM nodes WHERE id=?")
      .get(node.id) as { title: string };
    expect(after.title).toBe("原");
    const now = await casUpdateNode(ctx as never,
      { id: node.id, updatedAt: new Date(row.updated_at) }, { title: "新" });
    expect(now.getTime()).toBeGreaterThan(row.updated_at);
  });

  test("export-linked linkedIn/nodePackText 纯函数", () => {
    const mk = (id: number, kind: CanvasNode["kind"], title: string) =>
      ({ id, kind, title, data: {} }) as CanvasNode;
    const nodes = [mk(1, "shot", "镜1"), mk(2, "character", "小鹿"), mk(3, "prompt", "提示")];
    const edges = [
      { id: 1, fromId: 1, toId: 2, label: "" },
      { id: 2, fromId: 3, toId: 1, label: "" },
    ];
    expect(linkedIn(nodes, edges, 1, ["character"]).map((n) => n.id)).toEqual([2]);
    expect(linkedIn(nodes, edges, 1, ["prompt"]).map((n) => n.id)).toEqual([3]);
    expect(linkedIn(nodes, edges, 99, ["character"])).toEqual([]);
    const shape = { ...mk(4, "shape", "形"), data: { label: "标签" } } as CanvasNode;
    expect(nodePackText(shape, nodes, edges)).toBe("标签");
  });
});

// Server behaviour batch (v1.6.95): aiAssist modes with
// linked-card context + BYOK fallback reasons, snapshot
// dedupe/throttle/retention/global prune, whole-board
// restore validation, privileged DNS cap. Real handlers
// against in-memory SQLite from shipped migrations.
import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { callAction } from "./action-call";
import { Actions } from "../server/src/actions";
import { setByokFetchForTest } from "../server/src/ai-byok";
import { capAddresses, privilegedHandlers } from "../server/src/privileged";
import { selectStaleRetention } from
  "../server/src/board-retention-select";

function makeCtx(viewer: unknown = { role: "owner", isOwner: true }) {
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
  return {
    sqlite,
    db: () => db,
    blobs: {
      put: async (key: string, bytes: Uint8Array) => {
        blobStore.set(key, bytes);
      },
      getUrl: async (key: string) => `blob://${key}`,
      delete: async (key: string) => { blobStore.delete(key); },
      head: async (key: string) =>
        blobStore.has(key) ? { contentType: "image/png" } : null,
    },
    invalidateQueries: () => {},
    inference: {
      complete: async () => ({ text: "内置回答", shots: [] }),
    },
    executePrivileged: async () => ({ addresses: ["93.184.216.34"] }),
    viewer,
  };
}
type Ctx = ReturnType<typeof makeCtx>;
const call = callAction;

async function boardWithCards(ctx: Ctx) {
  const { id: boardId } = await call(Actions.createBoard, ctx, {
    name: "小鹿lumi",
  });
  const mk = async (kind: string, title: string,
    data: Record<string, string> = {}) =>
    (await call(Actions.createNode, ctx, {
      boardId, kind, title, x: 0, y: 0, w: 260, h: 200,
      color: "orange", data,
    })).node;
  const note = await mk("note", "便签", { text: "周末去溪边" });
  const shot = await mk("shot", "镜头一", {
    scene: "溪边", action: "抬头", dialogue: "",
  });
  const character = await mk("character", "小鹿", {
    appearance: "圆滚滚小鹿", prompt: "cute deer",
  });
  await call(Actions.createEdge, ctx, {
    boardId, fromId: shot.id, toId: character.id,
  });
  await call(Actions.createEdge, ctx, {
    boardId, fromId: character.id, toId: note.id,
  });
  return { boardId, note, shot, character };
}

afterEach(() => setByokFetchForTest(null));

describe("aiAssist 模式与回退", () => {
  test("便签改写、镜头台词、连线上下文、空问题报错", async () => {
    const ctx = makeCtx();
    const { note, shot } = await boardWithCards(ctx);
    const rewrite = await call(Actions.aiAssist, ctx, {
      nodeId: note.id, mode: "rewrite-prompt", instruction: "",
    });
    expect(rewrite.text).toBe("内置回答");
    expect(rewrite.fellBack).toBe(false);
    const dialogue = await call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "dialogue", instruction: "俏皮一点",
    });
    expect(dialogue.engine).toBe("内置模型");
    await expect(call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "ask", instruction: "",
    })).rejects.toThrow("先写下想问 AI 的问题");
    const ask = await call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "ask", instruction: "这镜怎么拍",
    });
    expect(ask.text).toBe("内置回答");
  });

  test("BYOK 配置已删/非 owner/BYOK 返回坏格式都回退内置", async () => {
    const ctx = makeCtx();
    const { shot } = await boardWithCards(ctx);
    const gone = await call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "ask", instruction: "问题", modelId: 999,
    });
    expect(gone.fellBack).toBe(true);
    expect(gone.fellBackReason).toBe("config-gone");
    const guest = makeCtx({ source: "peer", role: "use", isOwner: false });
    const g = await boardWithCards(guest);
    const auth = await call(Actions.aiAssist, guest, {
      nodeId: g.shot.id, mode: "ask", instruction: "问题", modelId: 1,
    });
    expect(auth.fellBackReason).toBe("auth");
    // BYOK config exists but returns unparsable content.
    await call(Actions.saveAiModel, ctx, {
      name: "日常", provider: "deepseek",
      baseUrl: "https://api.deepseek.com", model: "deepseek-chat",
      apiKey: "sk-test-1234",
    });
    setByokFetchForTest(async () =>
      new Response(JSON.stringify({
        choices: [{ message: { content: "不是 JSON" } }],
      }), { status: 200, headers: { "content-type": "application/json" } }));
    const shape = await call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "ask", instruction: "问题", modelId: 1,
    });
    expect(shape.fellBack).toBe(true);
    expect(shape.fellBackReason).toBe("shape");
    // BYOK success path answers with the config name.
    setByokFetchForTest(async () =>
      new Response(JSON.stringify({
        choices: [{ message: {
          content: JSON.stringify({ text: "自有模型回答", shots: [] }),
        } }],
      }), { status: 200, headers: { "content-type": "application/json" } }));
    const own = await call(Actions.aiAssist, ctx, {
      nodeId: shot.id, mode: "ask", instruction: "问题", modelId: 1,
    });
    expect(own.text).toBe("自有模型回答");
    expect(own.engine).toBe("日常");
    expect(own.fellBack).toBe(false);
  });
});

describe("快照去重/节流/保留清理", () => {
  test("同内容去重、自动间隔节流、旧行无 hash 回填", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithCards(ctx);
    const first = await call(Actions.createSnapshot, ctx, {
      boardId, name: "v1", kind: "manual",
    });
    expect(first.created).toBe(true);
    const again = await call(Actions.createSnapshot, ctx, {
      boardId, name: "v1 再存", kind: "manual",
    });
    expect(again.created).toBe(false);
    // Pre-0010 row shape: blank hash forces payload compare.
    ctx.sqlite.exec(
      "UPDATE snapshots SET payload_hash = '', payload_bytes = 0");
    const backfilled = await call(Actions.createSnapshot, ctx, {
      boardId, name: "v1 三存", kind: "manual",
    });
    expect(backfilled.created).toBe(false);
    const auto = await call(Actions.createSnapshot, ctx, {
      boardId, name: "", kind: "auto", minIntervalMinutes: 60,
    });
    expect(auto.created).toBe(false);
  });

  test("超保留上限清理旧自动快照、全库超限清理", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithCards(ctx);
    // 35 old auto snapshots (retention cap is 30) with blob
    // keys in payloads so reclaim runs too.
    const insert = ctx.sqlite.prepare(
      `INSERT INTO snapshots
         (board_id, name, kind, payload, payload_hash, payload_bytes,
          node_count, edge_count, created_at)
       VALUES (?, '', 'auto', ?, ?, ?, 1, 0, ?)`,
    );
    const old = Date.now() - 86_400_000;
    for (let i = 0; i < 35; i++) {
      insert.run(
        boardId,
        JSON.stringify({ nodes: [{ imageBlobKey: `old-${i}` }], edges: [] }),
        `hash-${i}`, 1024, old + i * 1000,
      );
    }
    const created = await call(Actions.createSnapshot, ctx, {
      boardId, name: "新版", kind: "manual",
    });
    expect(created.created).toBe(true);
    expect(created.pruned).toBeGreaterThanOrEqual(5);
    const left = ctx.sqlite
      .query("SELECT count(*) AS n FROM snapshots WHERE kind = 'auto'")
      .get() as { n: number };
    expect(left.n).toBeLessThanOrEqual(30);
  });

  test("全库 192MB 上限清理最旧自动快照并记活动", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithCards(ctx);
    const other = await call(Actions.createBoard, ctx, { name: "别的项目" });
    const insert = ctx.sqlite.prepare(
      `INSERT INTO snapshots
         (board_id, name, kind, payload, payload_hash, payload_bytes,
          node_count, edge_count, created_at)
       VALUES (?, '', 'auto', ?, ?, ?, 1, 0, ?)`,
    );
    const old = Date.now() - 86_400_000;
    // Two boards' auto rows whose recorded bytes pass the
    // global cap; payloads stay small in the test DB.
    for (let i = 0; i < 4; i++) {
      insert.run(
        i % 2 === 0 ? boardId : other.id,
        JSON.stringify({ nodes: [], edges: [] }),
        `big-${i}`, 60 * 1024 * 1024, old + i * 1000,
      );
    }
    const created = await call(Actions.createSnapshot, ctx, {
      boardId, name: "触发清理", kind: "manual",
    });
    expect(created.created).toBe(true);
    expect(created.pruned).toBeGreaterThan(0);
    const activity = ctx.sqlite
      .query("SELECT count(*) AS n FROM activity_log WHERE action = '清理旧版本'")
      .get() as { n: number };
    expect(activity.n).toBeGreaterThan(0);
  });
});

describe("整板恢复校验", () => {
  const fullNode = (id: number, boardId: number) => ({
    id, boardId, kind: "text", title: `卡${id}`, x: 0, y: 0,
    w: 260, h: 200, z: 1, color: "orange", data: {},
    imageBlobKey: null, thumbBlobKey: null,
  });

  test("重复卡/自连线/悬空连线被拒，合法恢复成功", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithCards(ctx);
    const board = await call(Actions.getBoard, ctx, { boardId });
    const rev = board.rev;
    await expect(call(Actions.replaceBoardState, ctx, {
      boardId, expectedRev: rev,
      nodes: [fullNode(50, boardId), fullNode(50, boardId)],
      edges: [],
    })).rejects.toThrow("重复的卡片");
    await expect(call(Actions.replaceBoardState, ctx, {
      boardId, expectedRev: rev,
      nodes: [fullNode(50, boardId)],
      edges: [{ id: 1, boardId, fromId: 50, toId: 50, label: "" }],
    })).rejects.toThrow("连接卡片自己");
    await expect(call(Actions.replaceBoardState, ctx, {
      boardId, expectedRev: rev,
      nodes: [fullNode(50, boardId)],
      edges: [{ id: 1, boardId, fromId: 50, toId: 51, label: "" }],
    })).rejects.toThrow("指向不存在的卡片");
    const ok = await call(Actions.replaceBoardState, ctx, {
      boardId, expectedRev: rev,
      nodes: [fullNode(50, boardId), fullNode(51, boardId)],
      edges: [{ id: 1, boardId, fromId: 50, toId: 51, label: "连" }],
    });
    expect(ok.ok).toBe(true);
    expect(ok.rev).toBeGreaterThan(rev);
  });
});

describe("privileged DNS", () => {
  test("地址上限 64、localhost 解析", async () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({
      address: `10.0.0.${i}`,
    }));
    expect(capAddresses(rows)).toHaveLength(64);
    const entries = (privilegedHandlers as unknown as {
      entries: { handler: (args: { host: string }) =>
        Promise<{ addresses: string[] }> }[];
    }).entries;
    const handler = entries[0]?.handler;
    expect(handler).toBeTruthy();
    const out = await handler?.({ host: "localhost" }) ?? { addresses: [] };
    expect(out.addresses.length).toBeGreaterThan(0);
  });
});

function makeDb() {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  const db = drizzle(sqlite);
  return { sqlite, ctx: { db: () => db } as never };
}

describe("retention 过期行选择", () => {
  test("cardTemplates 超上限只取最旧 excess 行", async () => {
    const { sqlite, ctx } = makeDb();
    for (let i = 1; i <= 5; i++)
      sqlite.exec(
        `INSERT INTO card_templates
           (name, kind, created_at, updated_at)
         VALUES ('模板${i}', 'shot', ${1000 + i}, ${1000 + i})`);
    const stale = await selectStaleRetention(
      ctx, "cardTemplates", 3);
    expect(stale.map((r) => r.name)).toEqual(["模板1", "模板2"]);
    expect(await selectStaleRetention(ctx, "cardTemplates", 5))
      .toEqual([]);
    expect(await selectStaleRetention(ctx, "cardTemplates", 99))
      .toEqual([]);
  });

  test("trashItems 按项目分桶、整板行不参与", async () => {
    const { sqlite, ctx } = makeDb();
    sqlite.exec(
      `INSERT INTO boards (id, name, created_at, updated_at)
       VALUES (1, '甲', 1, 1), (2, '乙', 1, 1)`);
    // Board 1: 4 node rows (cap 2 -> 2 stale) + 1 board row
    // (excluded). Board 2: 2 rows (at cap). Null bucket: 3.
    let t = 1000;
    const ins = (board: string, kind: string, title: string) =>
      sqlite.exec(
        `INSERT INTO trash_items
           (board_id, kind, title, payload, created_at)
         VALUES (${board}, '${kind}', '${title}', '{}', ${t++})`);
    ins("1", "nodes", "甲1"); ins("1", "nodes", "甲2");
    ins("1", "nodes", "甲3"); ins("1", "nodes", "甲4");
    ins("1", "board", "整板");
    ins("2", "nodes", "乙1"); ins("2", "nodes", "乙2");
    ins("NULL", "nodes", "无1"); ins("NULL", "nodes", "无2");
    ins("NULL", "nodes", "无3");
    const stale = await selectStaleRetention(ctx, "trashItems", 2);
    expect(stale.map((r) => r.title).sort())
      .toEqual(["无1", "甲1", "甲2"]);
    // Payload rides along only for rows being deleted.
    expect(stale[0]?.payload).toBe("{}");
  });

  test("generations 按 board/detached 合并分桶", async () => {
    const { sqlite, ctx } = makeDb();
    sqlite.exec(
      `INSERT INTO boards (id, name, created_at, updated_at)
       VALUES (1, '甲', 1, 1)`);
    let t = 2000;
    const ins = (board: string, detached: string, key: string) =>
      sqlite.exec(
        `INSERT INTO generations
           (board_id, detached_board_id, image_blob_key,
            instruction, created_at)
         VALUES (${board}, ${detached}, '${key}', '画小鹿', ${t++})`);
    // Bucket 1 (live + detached reattach to same bucket): 3.
    ins("1", "NULL", "g1"); ins("NULL", "1", "g2");
    ins("1", "NULL", "g3");
    // Null bucket: 2 (at cap 2, none stale).
    ins("NULL", "NULL", "g4"); ins("NULL", "NULL", "g5");
    const stale = await selectStaleRetention(ctx, "generations", 2);
    expect(stale.map((r) => r.imageBlobKey)).toEqual(["g1"]);
    expect(await selectStaleRetention(ctx, "generations", 3))
      .toEqual([]);
  });
});


// Fix B (review items 267-270): same-batch rev bumps, concurrent
// delete/restore source-row guards, placeAuxCards orphan guard,
// batch/import payload budgets, negative clone sourceId contract.
// Real handlers against in-memory SQLite from shipped migrations
// (same harness shape as tests/integration.test.ts).
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { applyMigrations } from "./migration-harness";
import { Actions } from "../server/src/actions";
import { placeAuxCards } from "../server/src/actions/subject-aux";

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

type Ctx = ReturnType<typeof makeCtx>;

// Force a true race: hold the first two db.batch calls until both
// handlers have built their statements, then execute them in
// reverse order — the first caller becomes the race loser whose
// source row is already gone when its batch lands.
function racingCtx(base: Ctx): Ctx {
  const realDb = base.db() as unknown as Record<string, unknown>;
  let seen = 0;
  const waiters: {
    statements: unknown[];
    resolve: (v: unknown) => void;
    reject: (e: unknown) => void;
  }[] = [];
  const runBatch = realDb.batch as (s: unknown[]) => Promise<unknown>;
  const db = new Proxy(realDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return (statements: unknown[]) => {
          seen += 1;
          if (seen > 2) return runBatch(statements);
          return new Promise((resolve, reject) => {
            waiters.push({ statements, resolve, reject });
            if (waiters.length === 2) {
              const [first, second] = waiters as [
                (typeof waiters)[number],
                (typeof waiters)[number],
              ];
              runBatch(second.statements).then(second.resolve, second.reject);
              // Let the winner's batch fully land before the loser.
              setTimeout(() => {
                runBatch(first.statements).then(first.resolve, first.reject);
              }, 0);
            }
          });
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { ...base, db: () => db as never };
}

type AnyAction = {
  request: { parse: (args: unknown) => never };
  handler: (ctx: never, args: never) => Promise<never>;
};
const call = async (
  action: unknown,
  ctx: unknown,
  args: unknown,
): Promise<any> => {
  const a = action as AnyAction;
  return a.handler(ctx as never, a.request.parse(args));
};

const nodeArgs = (boardId: number, title: string, x = 0) => ({
  boardId, kind: "note", title, x, y: 0, w: 260, h: 200,
  color: "orange", data: {},
});

async function boardWithNodes(ctx: Ctx, titles: string[]) {
  const { id: boardId } = await call(Actions.createBoard, ctx, { name: "B" });
  const nodes = [];
  for (const [i, title] of titles.entries()) {
    const { node } = await call(
      Actions.createNode, ctx, nodeArgs(boardId, title, i * 300));
    nodes.push(node);
  }
  return { boardId, nodes };
}

const revOf = async (ctx: Ctx, boardId: number) =>
  (await call(Actions.getBoard, ctx, { boardId })).rev as number;

describe("267 rev bump rides in the same batch as the write", () => {
  test("create/duplicate/edge/label/delete-edge/clone/media/template/library/placeGeneration all bump rev", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "R" });
    expect(await revOf(ctx, boardId)).toBe(0);

    const a = (await call(Actions.createNode, ctx, nodeArgs(boardId, "甲"))).node;
    expect(await revOf(ctx, boardId)).toBe(1);
    const b = (await call(Actions.createNode, ctx, nodeArgs(boardId, "乙", 300))).node;
    expect(await revOf(ctx, boardId)).toBe(2);

    const dup = (await call(Actions.duplicateNode, ctx, { id: a.id })).node;
    expect(dup.id).not.toBe(a.id);
    expect(await revOf(ctx, boardId)).toBe(3);

    const edge = await call(Actions.createEdge, ctx, {
      boardId, fromId: a.id, toId: b.id,
    });
    expect(await revOf(ctx, boardId)).toBe(4);
    await call(Actions.updateEdgeLabel, ctx, { id: edge.id, label: "引用" });
    expect(await revOf(ctx, boardId)).toBe(5);

    // insertNodeOnEdge: card + edge swap + rev in one batch.
    const inserted = await call(Actions.insertNodeOnEdge, ctx, {
      boardId, edgeId: edge.id, kind: "note", title: "中间",
      x: 150, y: 0, w: 260, h: 200, color: "orange", data: {},
    });
    expect(inserted.edges).toHaveLength(2);
    expect(await revOf(ctx, boardId)).toBe(6);

    const labelEdgeId = inserted.edges[0].id;
    const delEdge = await call(Actions.deleteEdge, ctx, { id: labelEdgeId });
    expect(delEdge.deleted).toBe(true);
    expect(await revOf(ctx, boardId)).toBe(7);
    // Second delete of the same edge: honest false, no rev bump.
    const delAgain = await call(Actions.deleteEdge, ctx, { id: labelEdgeId });
    expect(delAgain.deleted).toBe(false);
    expect(await revOf(ctx, boardId)).toBe(7);

    // Media CAS + touch: 1x1 transparent PNG.
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
    await call(Actions.uploadImage, ctx, {
      nodeId: a.id, dataBase64: png, mimeType: "image/png",
    });
    expect(await revOf(ctx, boardId)).toBe(8);
    await call(Actions.clearImage, ctx, { nodeId: a.id });
    expect(await revOf(ctx, boardId)).toBe(9);

    // Template apply.
    const tpl = await call(Actions.saveTemplate, ctx, { nodeId: b.id, name: "模板" });
    await call(Actions.applyTemplate, ctx, {
      templateId: tpl.id, boardId, x: 0, y: 400,
    });
    expect(await revOf(ctx, boardId)).toBe(10);

    // Library insert (non-subject: subject-insert batch touch).
    await call(Actions.insertFromLibrary, ctx, {
      sourceNodeId: b.id, boardId, x: 300, y: 400,
    });
    expect(await revOf(ctx, boardId)).toBe(11);

    // placeGeneration from a directly-seeded history row.
    const now = Date.now();
    ctx.sqlite.exec(
      `INSERT INTO generations (board_id, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, created_at)
       VALUES (${boardId}, ${a.id}, NULL, '生成', 'p', 'square', 'gen/x.png', ${now})`,
    );
    const genId = (ctx.sqlite
      .query("SELECT id FROM generations")
      .get() as { id: number }).id;
    await call(Actions.placeGeneration, ctx, { generationId: genId, x: 0, y: 800 });
    expect(await revOf(ctx, boardId)).toBe(12);
  });
});

describe("268 concurrent delete/restore cannot duplicate", () => {
  test("double deleteNode: one wins, one trash entry", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["甲", "乙"]);
    const race = racingCtx(ctx);
    const [r1, r2] = await Promise.all([
      call(Actions.deleteNode, race, { id: nodes[0].id }),
      call(Actions.deleteNode, race, { id: nodes[0].id }),
    ]);
    expect([r1.deleted, r2.deleted].sort()).toEqual([false, true]);
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.total).toBe(1);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(1);
  });

  test("double deleteNodes: loser reports 0 after retry, one trash entry", async () => {
    const ctx = makeCtx();
    const { nodes } = await boardWithNodes(ctx, ["甲", "乙", "丙"]);
    const ids = [nodes[0].id, nodes[1].id];
    const race = racingCtx(ctx);
    const [r1, r2] = await Promise.all([
      call(Actions.deleteNodes, race, { ids }),
      call(Actions.deleteNodes, race, { ids }),
    ]);
    expect([r1.deleted, r2.deleted].sort()).toEqual([0, 2]);
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.total).toBe(1);
  });

  test("double deleteBoard: one wins, one whole-project trash entry", async () => {
    const ctx = makeCtx();
    const { boardId } = await boardWithNodes(ctx, ["甲"]);
    const race = racingCtx(ctx);
    const [r1, r2] = await Promise.all([
      call(Actions.deleteBoard, race, { id: boardId }),
      call(Actions.deleteBoard, race, { id: boardId }),
    ]);
    expect([r1.deleted, r2.deleted].sort()).toEqual([false, true]);
    const trash = await call(Actions.listTrash, ctx, {});
    expect(trash.total).toBe(1);
  });

  test("double restoreTrash: one wins, cards restored once", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["甲", "乙"]);
    await call(Actions.createEdge, ctx, {
      boardId, fromId: nodes[0].id, toId: nodes[1].id,
    });
    await call(Actions.deleteBoard, ctx, { id: boardId });
    const trash = await call(Actions.listTrash, ctx, {});
    const trashId = trash.items[0].id;
    const race = racingCtx(ctx);
    const settled = await Promise.allSettled([
      call(Actions.restoreTrash, race, { id: trashId }),
      call(Actions.restoreTrash, race, { id: trashId }),
    ]);
    const ok = settled.filter((s) => s.status === "fulfilled");
    const failed = settled.filter((s) => s.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    const restoredId = (ok[0] as PromiseFulfilledResult<any>).value.boardId;
    const board = await call(Actions.getBoard, ctx, { boardId: restoredId });
    expect(board.nodes).toHaveLength(2);
    expect(board.edges).toHaveLength(1);
    expect((await call(Actions.listTrash, ctx, {})).total).toBe(0);
  });
});

describe("269 placeAuxCards leaves no orphans on CAS loss", () => {
  test("subject edited between read and batch: throws, no aux cards/edges", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["主体"]);
    const subject = nodes[0];
    // Wrap batch: land a concurrent subject edit first.
    const realDb = ctx.db() as unknown as Record<string, unknown>;
    const runBatch = realDb.batch as (s: unknown[]) => Promise<unknown>;
    let sabotaged = false;
    const db = new Proxy(realDb, {
      get(target, prop, receiver) {
        if (prop === "batch") {
          return async (statements: unknown[]) => {
            if (!sabotaged) {
              sabotaged = true;
              ctx.sqlite.exec(
                `UPDATE nodes SET updated_at = updated_at + 1000, title = '被改过' WHERE id = ${subject.id}`,
              );
            }
            return runBatch(statements);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const raceCtx = { ...ctx, db: () => db as never };
    await expect(
      placeAuxCards(raceCtx as never, {
        boardId, subjectId: subject.id, subjectTitle: "主体",
        subjectData: {}, x: 0, y: 0, subjectW: 260, zBase: 10,
        auxImages: [{ title: "辅助", imageBlobKey: "aux/1.png", thumbBlobKey: null }],
        touchBoardId: boardId,
      }),
    ).rejects.toThrow();
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(1);
    expect(board.edges).toHaveLength(0);
  });

  test("success path lands aux + refIds + rev bump together", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["主体"]);
    const before = await revOf(ctx, boardId);
    const placed = await placeAuxCards(ctx as never, {
      boardId, subjectId: nodes[0].id, subjectTitle: "主体",
      subjectData: {}, x: 0, y: 0, subjectW: 260, zBase: 10,
      auxImages: [{ title: "辅助", imageBlobKey: "aux/1.png", thumbBlobKey: null }],
      touchBoardId: boardId,
    });
    expect(placed.count).toBe(1);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(2);
    expect(board.edges).toHaveLength(1);
    expect(board.rev).toBe(before + 1);
    const subject = board.nodes.find((n: any) => n.id === nodes[0].id);
    expect(subject.data.refIds).toBe(String(placed.auxNodes[0].id));
  });
});

describe("270 payload budgets + negative clone sourceId", () => {
  test("cloneNodes accepts negative temp sourceIds (size-extend contract)", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["原卡"]);
    const src = nodes[0];
    const full = {
      id: src.id, kind: src.kind, title: src.title, x: src.x, y: src.y,
      w: src.w, h: src.h, z: src.z, color: src.color, data: {},
      imageBlobKey: null, thumbBlobKey: null,
    };
    const before = await revOf(ctx, boardId);
    const cloned = await call(Actions.cloneNodes, ctx, {
      boardId,
      nodes: [
        { ...full, title: "延展1", sourceId: -1 },
        { ...full, title: "延展2", x: 300, sourceId: -2 },
      ],
      edges: [{ fromId: -1, toId: -2, label: "延展" }],
      dx: 0, dy: 400,
    });
    expect(cloned.nodes).toHaveLength(2);
    expect(cloned.edges).toHaveLength(1);
    expect(cloned.edges[0].fromId).toBe(cloned.nodes[0].id);
    expect(cloned.edges[0].toId).toBe(cloned.nodes[1].id);
    expect(await revOf(ctx, boardId)).toBe(before + 1);
    // Zero stays invalid.
    expect(() =>
      (Actions.cloneNodes as AnyAction).request.parse({
        boardId, nodes: [{ ...full, sourceId: 0 }], edges: [],
      }),
    ).toThrow();
  });

  test("batchUpdateNodes rejects >16MB at the schema boundary", () => {
    const big = "x".repeat(120_000);
    const updates = Array.from({ length: 200 }, (_, i) => ({
      id: i + 1, data: { uiDesign: big },
    }));
    expect(() =>
      (Actions.batchUpdateNodes as AnyAction).request.parse({ updates }),
    ).toThrow();
  });

  test("importBoard rejects >16MB at the schema boundary", () => {
    const big = "x".repeat(120_000);
    const nodes = Array.from({ length: 200 }, (_, i) => ({
      id: i + 1, kind: "ui", title: "t", x: 0, y: 0, w: 260, h: 200,
      z: 1, color: "orange", data: { uiDesign: big },
    }));
    expect(() =>
      (Actions.importBoard as AnyAction).request.parse({
        name: "导入", nodes, edges: [],
      }),
    ).toThrow();
  });

  test("batchUpdateNodes within budget still works", async () => {
    const ctx = makeCtx();
    const { boardId, nodes } = await boardWithNodes(ctx, ["甲"]);
    await call(Actions.batchUpdateNodes, ctx, {
      updates: [{ id: nodes[0].id, x: 42, data: { note: "ok" }, expectedUpdatedAt: nodes[0].updatedAt }],
    });
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes[0].x).toBe(42);
  });
});

// Round-13 review (v1.6.68) behaviour + integration tests:
// data-correctness fixes exercised through real action
// handlers on in-memory SQLite, plus pure-logic checks.
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { Actions } from "../server/src/actions";
import { applyMigrations } from "./migration-harness";
import { fetchRequired } from "../client/src/lib/export-fetch";
import { COMPRESS_MAX_IMAGES, exportBatchCompress } from "../client/src/lib/batch-compress";
import { isBlockedHost } from "../server/src/ai-byok";
import { GLOSSARY_A } from "../client/src/lib/i18n-glossary";
import { GLOSSARY_B } from "../client/src/lib/i18n-glossary2";
import { GLOSSARY_C } from "../client/src/lib/i18n-glossary3";
import { GLOSSARY_D } from "../client/src/lib/i18n-glossary4";
import { GLOSSARY_E } from "../client/src/lib/i18n-glossary5";
import { GLOSSARY_F } from "../client/src/lib/i18n-glossary6";
import { attachGeneratedThumbnail } from "../client/src/lib/generated-thumbnail";

const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

function makeCtx(viewer?: { role: string }) {
  const sqlite = new Database(":memory:");
  applyMigrations(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const rawDb = drizzle(sqlite);
  const db = new Proxy(rawDb, {
    get(target, prop, receiver) {
      if (prop === "batch") {
        return async (statements: unknown[]) => {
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
    blobStore: blobs,
    ctx: {
      db: () => db,
      blobs: {
        put: async (key: string, bytes: Uint8Array) => { blobs.set(key, bytes); },
        getUrl: async (key: string) => `blob://${key}`,
        delete: async (key: string) => { blobs.delete(key); },
      },
      invalidateQueries: () => {},
      viewer,
    },
  };
}

type AnyAction = {
  request: { parse: (args: unknown) => unknown };
  handler: (ctx: unknown, args: unknown) => Promise<never>;
};
const call = async (action: unknown, ctx: unknown, args: unknown) => {
  const a = action as AnyAction;
  return a.handler(ctx, a.request.parse(args)) as Promise<Record<string, never>>;
};

async function boardWithCard(ctx: unknown) {
  const board = await call(Actions.createBoard, ctx, { name: "审查板" });
  const boardId = board.id as unknown as number;
  const created = await call(Actions.createNode, ctx, {
    boardId, kind: "image", title: "生成卡", x: 0, y: 0, w: 260, h: 320,
  });
  const node = created.node as unknown as { id: number };
  return { boardId, nodeId: node.id };
}

describe("review13 #437 generated thumbnail", () => {
  test("stale image key refused, current key attaches thumb", async () => {
    const { ctx } = makeCtx();
    const { nodeId } = await boardWithCard(ctx);
    const up = await call(Actions.uploadImage, ctx, {
      nodeId, dataBase64: PNG_1PX, mimeType: "image/png",
    });
    const stale = await call(Actions.setNodeThumbnail, ctx, {
      nodeId, imageBlobKey: "nodes/old.png",
      thumbBase64: PNG_1PX, thumbMimeType: "image/png",
    });
    expect(stale.thumbUrl).toBeNull();
    const ok = await call(Actions.setNodeThumbnail, ctx, {
      nodeId, imageBlobKey: up.imageBlobKey,
      thumbBase64: PNG_1PX, thumbMimeType: "image/png",
    });
    expect(ok.thumbUrl).toContain("blob://");
    expect(ok.thumbBlobKey).toContain("thumb-");
  });
});

describe("review13 #432/#433 ops", () => {
  test("visitor cannot write activity log; owner can", async () => {
    const owner = makeCtx();
    const { boardId } = await boardWithCard(owner.ctx);
    const visitor = makeCtx({ role: "viewer" });
    // Same DB: visitor ctx shares owner sqlite via new ctx is
    // separate; instead flip viewer on the owner ctx object.
    void visitor;
    const ctxObj = owner.ctx as { viewer?: { role: string } };
    ctxObj.viewer = { role: "viewer" };
    await call(Actions.logClientActivity, owner.ctx, {
      boardId, action: "伪造", detail: "visitor forged",
    });
    const rows1 = owner.sqlite
      .query("SELECT COUNT(*) AS n FROM activity_log WHERE detail = 'visitor forged'")
      .get() as { n: number };
    expect(rows1.n).toBe(0);
    ctxObj.viewer = undefined;
    await call(Actions.logClientActivity, owner.ctx, {
      boardId, action: "导出", detail: "owner real",
    });
    const rows2 = owner.sqlite
      .query("SELECT COUNT(*) AS n FROM activity_log WHERE detail = 'owner real'")
      .get() as { n: number };
    expect(rows2.n).toBe(1);
  });

  test("getHealth FK-off warning deduped within the hour", async () => {
    const { ctx, sqlite } = makeCtx();
    sqlite.exec("PRAGMA foreign_keys = OFF");
    await call(Actions.getHealth, ctx, {});
    await call(Actions.getHealth, ctx, {});
    await call(Actions.getHealth, ctx, {});
    const rows = sqlite
      .query("SELECT COUNT(*) AS n FROM ops_log WHERE action = 'getHealth' AND kind = 'error'")
      .get() as { n: number };
    expect(rows.n).toBeLessThanOrEqual(1);
  });
});

describe("review13 #428/#429 import + delete honesty", () => {
  test("deleteNode on missing card reports deleted=false", async () => {
    const { ctx } = makeCtx();
    const r = await call(Actions.deleteNode, ctx, { id: 99999 });
    expect(r.deleted).toBe(false);
  });

  test("import strips server-owned fields", async () => {
    const { ctx } = makeCtx();
    const board = await call(Actions.createBoard, ctx, { name: "导入板" });
    const boardId = board.id as unknown as number;
    await call(Actions.importCards, ctx, {
      boardId,
      cards: [{
        importKey: "fake-1",
        kind: "shot", title: "伪造镜", w: 260, h: 320,
        color: "orange",
        data: { genVideoKey: "fake/key.mp4", genStatus: "已生成", prompt: "hi" },
      }],
    });
    const got = await call(Actions.getBoard, ctx, { boardId });
    const nodes = got.nodes as unknown as { title: string; data: Record<string, string> }[];
    const shot = nodes.find((n) => n.title === "伪造镜");
    expect(shot?.data.genVideoKey ?? "").toBe("");
    expect(shot?.data.prompt).toBe("hi");
  });
});

describe("review13 pure logic", () => {
  test("#424 fetchRequired refuses empty URL without fetching", async () => {
    await expect(fetchRequired("")).rejects.toThrow();
    await expect(fetchRequired("   ")).rejects.toThrow();
    await expect(fetchRequired(null)).rejects.toThrow();
  });

  test("#445 batch compress cap and cancel", async () => {
    const many = Array.from({ length: COMPRESS_MAX_IMAGES + 1 }, (_, i) => ({
      kind: "image", title: `图${i}`, data: {}, imageUrl: "blob://x",
    }));
    const settings = { maxEdge: 1024, quality: 80, format: "webp" as const };
    const capped = await exportBatchCompress(
      many as never, settings, "板", () => {},
    );
    expect(capped).toContain("最多压缩");
    const controller = new AbortController();
    controller.abort();
    const cancelled = await exportBatchCompress(
      many.slice(0, 2) as never, settings, "板", () => {}, controller.signal,
    );
    expect(cancelled).toContain("已取消");
  });

  test("#435 non-global ranges refused, public passes", () => {
    for (const host of [
      "192.31.196.1", "192.52.193.1", "192.12.109.1", "192.175.48.1",
      "100.64.0.1", "169.254.1.1", "[2001:2::1]", "[2001:3::1]",
      "[2001:4:112::1]", "[2001:20::1]", "[2620:4f:8000::1]",
      "[::ffff:127.0.0.1]", "localhost", "x.local",
    ]) expect(isBlockedHost(host)).toBe(true);
    expect(isBlockedHost("8.8.8.8")).toBe(false);
    expect(isBlockedHost("api.example.com")).toBe(false);
  });

  test("#412 glossary keys unique across parts", () => {
    const seen = new Set<string>();
    let dupes = 0;
    for (const part of [GLOSSARY_A, GLOSSARY_B, GLOSSARY_C, GLOSSARY_D, GLOSSARY_E, GLOSSARY_F]) {
      for (const entry of part.split(/[|\n]/)) {
        const eq = entry.indexOf("=");
        if (eq <= 0) continue;
        const key = entry.slice(0, eq);
        if (seen.has(key)) dupes += 1;
        else seen.add(key);
      }
    }
    expect(dupes).toBe(0);
    expect(seen.size).toBeGreaterThan(2000);
  });

  test("#437 thumbnail helper guards and failure path", async () => {
    let patched = false;
    attachGeneratedThumbnail(1, null, null, () => { patched = true; });
    attachGeneratedThumbnail(1, "key", "", () => { patched = true; });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response("nope", { status: 404 })) as typeof fetch;
    try {
      attachGeneratedThumbnail(1, "key", "blob://missing", () => { patched = true; });
      await new Promise((r) => setTimeout(r, 30));
      globalThis.fetch = (async () =>
        new Response(new Blob(["x"], { type: "text/plain" }))) as typeof fetch;
      attachGeneratedThumbnail(1, "key", "blob://text", () => { patched = true; });
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(patched).toBe(false);
  });

  test("#413 warning colour contrast on white >= 4.5", () => {
    const lum = (hex: string) => {
      const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * (rgb[0] ?? 0) + 0.7152 * (rgb[1] ?? 0) + 0.0722 * (rgb[2] ?? 0);
    };
    const ratio = (1.05) / (lum("92400e") + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});

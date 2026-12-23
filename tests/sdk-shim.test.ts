// CI shim guard (v1.3.8): pins tests/sdk-shim.ts semantics to
// the zod behaviour server core/validation rely on, and fails
// if those modules start using a `z.*` API the shim lacks —
// that drift is what would silently re-break GitHub CI, where
// the real SDK cannot be installed (see tests/preload.ts).
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureSdkStub } from "../scripts/sdk-stub.mjs";
import { actionFields, createActionClient, fileToBase64, z } from "./sdk-shim";
import { FIELDS, withFieldDefaults } from "../client/src/lib/fields";


describe("sdk shim string/number semantics", () => {
  test("trim runs before min/max, like zod", () => {
    const s = z.string().trim().min(1).max(3);
    expect(s.parse(" ab ")).toBe("ab");
    expect(s.safeParse("   ").success).toBe(false);
    expect(s.safeParse("abcd").success).toBe(false);
    expect(s.safeParse(3).success).toBe(false);
  });

  test("number rejects NaN/non-numbers, int and bounds enforced", () => {
    const n = z.number().int().min(-2).max(2);
    expect(n.parse(2)).toBe(2);
    expect(n.safeParse(1.5).success).toBe(false);
    expect(n.safeParse(3).success).toBe(false);
    expect(n.safeParse(NaN).success).toBe(false);
    expect(n.safeParse("1").success).toBe(false);
    expect(z.number().max(10).safeParse(Infinity).success).toBe(false);
  });

  test("positive rejects zero/negatives, like zod (v1.6.37)", () => {
    const id = z.number().int().positive();
    expect(id.parse(1)).toBe(1);
    expect(id.safeParse(0).success).toBe(false);
    expect(id.safeParse(-3).success).toBe(false);
    expect(id.safeParse(1.5).success).toBe(false);
  });

  test("parse throws, safeParse reports", () => {
    expect(() => z.string().min(2).parse("a")).toThrow();
    const r = z.string().min(2).safeParse("a");
    expect(r.success).toBe(false);
  });
});

describe("sdk shim wrappers", () => {
  test("optional/nullable/default fill only their sentinel", () => {
    expect(z.string().optional().parse(undefined)).toBeUndefined();
    expect(z.string().optional().safeParse(null).success).toBe(false);
    expect(z.number().int().nullable().default(null).parse(undefined)).toBeNull();
    expect(z.number().nullable().parse(null)).toBeNull();
    expect(z.string().trim().max(5).default("").parse(undefined)).toBe("");
    expect(z.string().default("x").parse("y")).toBe("y");
  });

  test("enum accepts listed values only", () => {
    const e = z.enum(["square", "portrait"]);
    expect(e.parse("portrait")).toBe("portrait");
    expect(e.safeParse("wide").success).toBe(false);
    expect(e.safeParse(1).success).toBe(false);
  });

  test("refine runs after inner checks with its message", () => {
    const s = z
      .string()
      .max(5)
      .refine((v) => !v.includes(".."), { message: "不合法" });
    expect(s.parse("a/b")).toBe("a/b");
    expect(s.safeParse("../x").success).toBe(false);
    expect(() => s.parse("..")).toThrow("不合法");
  });
});

describe("sdk shim object/record", () => {
  test("object applies defaults, strips unknown keys, requires fields", () => {
    const o = z.object({
      dataBase64: z.string().min(3),
      mimeType: z.enum(["image/jpeg", "image/png"]),
      title: z.string().max(80).default(""),
    });
    const ok = o.safeParse({
      dataBase64: "abc",
      mimeType: "image/png",
      extra: "dropped",
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toEqual({
        dataBase64: "abc",
        mimeType: "image/png",
        title: "",
      });
    }
    expect(o.safeParse({ mimeType: "image/png" }).success).toBe(false);
    expect(o.safeParse(null).success).toBe(false);
    expect(o.safeParse([]).success).toBe(false);
  });

  test("record validates every key and value", () => {
    const r = z.record(z.string().max(2), z.string().max(3));
    expect(r.parse({ a: "xy" })).toEqual({ a: "xy" });
    expect(r.safeParse({ abc: "x" }).success).toBe(false);
    expect(r.safeParse({ a: "wxyz" }).success).toBe(false);
    expect(r.safeParse({ a: 1 }).success).toBe(false);
    expect(r.safeParse("nope").success).toBe(false);
  });
});

describe("sdk shim drift guard", () => {
  test("core/validation only use z APIs the shim implements", () => {
    const used = new Set<string>();
    for (const file of ["server/src/core.ts", "server/src/validation.ts"]) {
      for (const m of read(file).matchAll(/\bz\.(\w+)/g)) {
        if (m[1]) used.add(m[1]);
      }
    }
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) {
      expect(typeof (z as Record<string, unknown>)[name]).toBe("function");
    }
    // Chained methods those modules rely on.
    const s = z.string();
    for (const name of ["trim", "min", "max", "optional", "default", "refine", "parse", "safeParse"]) {
      expect(typeof (s as unknown as Record<string, unknown>)[name]).toBe("function");
    }
    const n = z.number();
    for (const name of ["int", "min", "max", "positive", "nullable"]) {
      expect(typeof (n as unknown as Record<string, unknown>)[name]).toBe("function");
    }
  });

  test("gate stubs the SDK only when it is not installed", () => {
    const stub = read("scripts/sdk-stub.mjs");
    expect(stub).toContain("node_modules/@hatch/space-sdk");
    expect(stub).toContain("sdk-shim");
    // Stub must exist before `bun test` resolves the test graph,
    // so the coverage gate creates it pre-spawn; the preload
    // call covers direct `bun test` in a fresh clone.
    expect(stub).toContain("createActionClient");
    expect(stub).toContain("./fields");
    expect(read("scripts/sdk-fields-stub.mjs")).toContain("actionFields");
    expect(read("scripts/check-coverage.mjs")).toContain("ensureSdkStub");
    expect(read("tests/preload.ts")).toContain("ensureSdkStub");
    expect(read("bunfig.toml")).toContain('preload = ["./tests/preload.ts"]');
  });

  // CI #225 regression: server/.generated/privileged.contract.ts
  // IS synced to the repo, but pinned CI bun 1.3.10 ignores
  // tsconfig paths at runtime; the old stub condition skipped
  // @space/privileged whenever the contract existed, leaving
  // "Cannot find module" in 6 server test files. In CI (real
  // SDK absent) the stub must be made regardless; locally
  // (real SDK installed) it must not shadow the real contract.
  test("CI stubs @space/privileged even when generated contract exists", () => {
    const tmp = mkdtempSync(join(tmpdir(), "lumi-sdk-stub-"));
    try {
      mkdirSync(join(tmp, "client/src"), { recursive: true });
      mkdirSync(join(tmp, "server/.generated"), { recursive: true });
      writeFileSync(join(tmp, "server/.generated/privileged.contract.ts"), "// generated\n");
      expect(ensureSdkStub(tmp)).toBe(true);
      const priv = join(tmp, "node_modules/@space/privileged");
      expect(existsSync(join(priv, "package.json"))).toBe(true);
      expect(existsSync(join(priv, "index.ts"))).toBe(true);
      // Repeat call (later gate step) stays a no-op success.
      expect(ensureSdkStub(tmp)).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("local real SDK: no @space/privileged stub shadows contract", () => {
    const tmp = mkdtempSync(join(tmpdir(), "lumi-sdk-stub-"));
    try {
      const sdk = join(tmp, "node_modules/@hatch/space-sdk");
      mkdirSync(sdk, { recursive: true });
      writeFileSync(join(sdk, "package.json"), JSON.stringify({ name: "@hatch/space-sdk", version: "1.0.0" }));
      expect(ensureSdkStub(tmp)).toBe(false);
      expect(existsSync(join(tmp, "node_modules/@space/privileged"))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // CI #408 regression: probe-chrome-a renderErrors —
  // FIELDS.renameBoard.name / createProjectFromStory.story
  // were undefined in CI because the shim actionFields
  // returned {}. Every key client/src spreads must exist;
  // scripts/check-shim-drift.mjs enforces the full set.
  test("actionFields shim carries every FIELDS key (CI #408)", () => {
    const table = actionFields();
    expect(table.renameBoard?.name).toEqual({});
    expect(table.createProjectFromStory?.story).toEqual({});
    expect(table.createProjectFromStory?.name).toEqual({});
    expect(Object.keys(table).sort()).toEqual([
      "createBoard", "createBookmark", "createProjectFromStory",
      "createSnapshot", "expandPrompt", "generateFromCard",
      "generateUiDesign", "generateVariant", "renameBoard",
      "renameBookmark", "reviseUiDesign", "saveAiModel",
      "sendToChat", "updateEdgeLabel", "updateNode",
    ]);
  });

  test("existing stub refreshes stale fields.ts (CI #408)", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "lumi-sdk-stub-"));
    try {
      mkdirSync(join(tmp, "client/src"), { recursive: true });
      writeFileSync(join(tmp, "client/src/a.ts"), "FIELDS.renameBoard.name;\n");
      expect(ensureSdkStub(tmp)).toBe(true);
      const fieldsPath = join(tmp, "node_modules/@hatch/space-sdk/fields.ts");
      type FieldsModule = {
        actionFields: () => Record<string, Record<string, object>>;
      };
      const first = await import(`${fieldsPath}?v=1`) as FieldsModule;
      expect(first.actionFields().renameBoard?.name).toEqual({});
      expect(first.actionFields().createProjectFromStory).toBeUndefined();
      // New FIELDS key added after the stub was generated:
      // a repeat call (later gate step / cache) must refresh.
      writeFileSync(join(tmp, "client/src/a.ts"),
        "FIELDS.renameBoard.name;\nFIELDS.createProjectFromStory.story;\n");
      expect(ensureSdkStub(tmp)).toBe(false);
      const refreshed = await import(`${fieldsPath}?v=2`) as FieldsModule;
      expect(refreshed.actionFields().createProjectFromStory?.story)
        .toEqual({});
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  // CI #409 follow-up: probe tests call api.* through the
  // preload fetch wrapper; the shim client must speak the
  // real POST {action,args} -> body.data contract instead of
  // throwing on access (probe-composer / useAutoSnapshots
  // failed only in CI, one shard after the FIELDS failure).
  test("createActionClient shim speaks fetch contract (v1.6.98)", async () => {
    const seen: { url: string; body: string }[] = [];
    const savedFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: { body?: string }) => {
      seen.push({ url: String(url), body: String(init?.body ?? "") });
      return {
        ok: true, status: 200,
        json: async () => ({ data: { reply: "探针回复" } }),
      };
    }) as typeof fetch;
    try {
      const api = createActionClient();
      expect(await api.sendToChat?.({ instruction: "hi" }))
        .toEqual({ reply: "探针回复" });
      expect(seen[0]?.url).toBe("./actions");
      expect(JSON.parse(seen[0]?.body ?? "{}")).toMatchObject({
        action: "sendToChat", args: { instruction: "hi" },
      });
      globalThis.fetch = (async () => ({
        ok: false, status: 500,
        json: async () => ({ error: "boom" }),
      })) as unknown as typeof fetch;
      await expect(createActionClient().getBoard?.())
        .rejects.toThrow("sdk-shim: action getBoard error: boom");
    } finally {
      globalThis.fetch = savedFetch;
    }
  });

  // CI #409: pinned CI bun macro-evaluates the stub fields
  // module to an incomplete table; lib/fields must fill
  // missing actions/fields so spreads never read undefined.
  test("withFieldDefaults fills broken macro tables (CI #409)", () => {
    expect(withFieldDefaults(undefined, ["name"])).toEqual({ name: {} });
    expect(withFieldDefaults({}, ["name", "story"]))
      .toEqual({ name: {}, story: {} });
    expect(withFieldDefaults(
      { name: undefined } as unknown as Record<string, object>,
      ["name"],
    )).toEqual({ name: {} });
    const real = { name: { maxLength: 80 } };
    expect(withFieldDefaults(real, ["name"])).toEqual(real);
    // The live FIELDS table carries every spread key.
    expect(FIELDS.renameBoard.name).toBeDefined();
    expect(FIELDS.createProjectFromStory.story).toBeDefined();
    expect(FIELDS.createProjectFromStory.name).toBeDefined();
    for (const [action, fields] of Object.entries(FIELDS)) {
      for (const [field, attrs] of Object.entries(fields)) {
        expect(attrs, `${action}.${field}`).toBeDefined();
      }
    }
  });

  test("fileToBase64 matches the SDK client contract", async () => {
    const file = new File(["hello"], "x.png", { type: "image/png" });
    const out = await fileToBase64(file);
    expect(out.dataBase64).toBe("aGVsbG8=");
    expect(out.mimeType).toBe("image/png");
  });
});

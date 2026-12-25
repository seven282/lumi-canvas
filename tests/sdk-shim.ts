// Test-only stand-in for `@hatch/space-sdk` (v1.3.8 CI fix).
//
// Why: the SDK is a `file:` dependency that is not published to
// npm, so GitHub Actions cannot install it. Tests import
// server/src/core.ts and server/src/validation.ts, which import
// `{ z }` from the SDK — in CI that import failed and 8 test
// files errored before running. scripts/sdk-stub.mjs stubs
// the SDK package with this shim ONLY when no SDK is installed
// (CI); locally and in the Space runtime the real SDK (real
// zod) is used, so production behaviour is untouched and
// local tests stay authoritative.
//
// Scope: exactly what test-reachable modules import — the zod
// subset core.ts / validation.ts use (string/number/enum/
// object/record plus trim/min/max/int/optional/nullable/
// default/refine and parse/safeParse, with zod's semantics:
// v1.6.8 integration tests import the real server actions, so
// boolean/literal/array and an identity defineAction joined
// the subset (handlers run against in-memory SQLite).
// trim before length checks, NaN rejected, unknown object
// keys stripped, defaults fill undefined) and `fileToBase64`
// from the `/client` subpath (client/src/lib/image-tools.ts,
// reached via batch-watermark). tests/sdk-shim.test.ts pins
// the semantics and fails if those modules start using an SDK
// API this shim does not implement, so the subset cannot
// silently drift and re-break CI.

export type ParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: Error };

const ok = <T>(data: T): ParseResult<T> => ({ success: true, data });
const fail = (message: string): ParseResult<never> => ({
  success: false,
  error: new Error(message),
});

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export class Schema<T> {
  constructor(
    protected readonly run: (input: unknown) => ParseResult<T>,
  ) {}

  safeParse(input: unknown): ParseResult<T> {
    return this.run(input);
  }

  parse(input: unknown): T {
    const r = this.run(input);
    if (!r.success) throw r.error;
    return r.data;
  }

  optional(): Schema<T | undefined> {
    return new Schema((input) =>
      input === undefined ? ok(undefined) : this.run(input),
    );
  }

  nullable(): Schema<T | null> {
    return new Schema((input) =>
      input === null ? ok(null) : this.run(input),
    );
  }

  default(value: T): Schema<T> {
    return new Schema((input) =>
      input === undefined ? ok(value) : this.run(input),
    );
  }

  array(): ArraySchema<T> {
    return new ArraySchema(this, {});
  }

  refine(
    check: (data: T) => boolean,
    opts: { message: string },
  ): Schema<T> {
    return new Schema((input) => {
      const r = this.run(input);
      if (!r.success) return r;
      return check(r.data) ? r : fail(opts.message);
    });
  }
}

export class ArraySchema<T> extends Schema<T[]> {
  constructor(
    item: Schema<T>,
    private readonly checks: { min?: number; max?: number },
  ) {
    super((input) => {
      if (!Array.isArray(input)) return fail("Expected array");
      if (checks.min !== undefined && input.length < checks.min) {
        return fail(`Array must contain at least ${checks.min} element(s)`);
      }
      if (checks.max !== undefined && input.length > checks.max) {
        return fail(`Array must contain at most ${checks.max} element(s)`);
      }
      const out: T[] = [];
      for (const el of input) {
        const r = item.safeParse(el);
        if (!r.success) return r;
        out.push(r.data);
      }
      return ok(out);
    });
    this.item = item;
  }
  private readonly item: Schema<T>;
  min(n: number): ArraySchema<T> {
    return new ArraySchema(this.item, { ...this.checks, min: n });
  }
  max(n: number): ArraySchema<T> {
    return new ArraySchema(this.item, { ...this.checks, max: n });
  }
}

interface StringChecks {
  trim: boolean;
  min?: number;
  max?: number;
  regex?: RegExp;
}

export class StringSchema extends Schema<string> {
  constructor(private readonly checks: StringChecks) {
    super((input) => {
      if (typeof input !== "string") return fail("Expected string");
      const value = checks.trim ? input.trim() : input;
      if (checks.min !== undefined && value.length < checks.min) {
        return fail(`String must contain at least ${checks.min} character(s)`);
      }
      if (checks.max !== undefined && value.length > checks.max) {
        return fail(`String must contain at most ${checks.max} character(s)`);
      }
      if (checks.regex && !checks.regex.test(value)) {
        return fail("Invalid string format");
      }
      return ok(value);
    });
  }

  trim(): StringSchema {
    return new StringSchema({ ...this.checks, trim: true });
  }

  min(n: number): StringSchema {
    return new StringSchema({ ...this.checks, min: n });
  }

  max(n: number): StringSchema {
    return new StringSchema({ ...this.checks, max: n });
  }

  regex(re: RegExp): StringSchema {
    return new StringSchema({ ...this.checks, regex: re });
  }
}

interface NumberChecks {
  int: boolean;
  min?: number;
  max?: number;
  positive?: boolean;
}

export class NumberSchema extends Schema<number> {
  constructor(private readonly checks: NumberChecks) {
    super((input) => {
      if (typeof input !== "number" || Number.isNaN(input)) {
        return fail("Expected number");
      }
      if (checks.int && !Number.isInteger(input)) {
        return fail("Expected integer");
      }
      if (checks.min !== undefined && input < checks.min) {
        return fail(`Number must be greater than or equal to ${checks.min}`);
      }
      if (checks.positive && input <= 0) {
        return fail("Number must be greater than 0");
      }
      if (checks.max !== undefined && input > checks.max) {
        return fail(`Number must be less than or equal to ${checks.max}`);
      }
      return ok(input);
    });
  }

  int(): NumberSchema {
    return new NumberSchema({ ...this.checks, int: true });
  }

  min(n: number): NumberSchema {
    return new NumberSchema({ ...this.checks, min: n });
  }

  max(n: number): NumberSchema {
    return new NumberSchema({ ...this.checks, max: n });
  }

  // v1.6.37: validation.ts idSchema chains .positive(); the
  // shim lacked it, so the CI typecheck subset failed on
  // server/src/validation.ts once bun-types resolved.
  positive(): NumberSchema {
    return new NumberSchema({ ...this.checks, positive: true });
  }
}

export class ObjectSchema extends Schema<Record<string, unknown>> {
  constructor(private readonly shape: Record<string, Schema<unknown>>) {
    super((input) => {
      if (!isPlainObject(input)) return fail("Expected object");
      const out: Record<string, unknown> = {};
      for (const [key, schema] of Object.entries(shape)) {
        const r = schema.safeParse(input[key]);
        if (!r.success) return r;
        out[key] = r.data;
      }
      return ok(out);
    });
  }

  // v1.6.10: server actions use fullNodeSchema.extend(...) at
  // module load (cloneNodes); without it the integration test
  // crashed on import in CI before running an assertion.
  extend(extra: Record<string, Schema<unknown>>): ObjectSchema {
    return new ObjectSchema({ ...this.shape, ...extra });
  }
}

export const z = {
  boolean: (): Schema<boolean> =>
    new Schema((input) =>
      typeof input === "boolean" ? ok(input) : fail("Expected boolean"),
    ),
  literal: <T>(value: T): Schema<T> =>
    new Schema((input) =>
      input === value ? ok(value) : fail(`Expected ${String(value)}`),
    ),
  array: <T>(item: Schema<T>): ArraySchema<T> => new ArraySchema(item, {}),
  string: (): StringSchema => new StringSchema({ trim: false }),
  number: (): NumberSchema => new NumberSchema({ int: false }),
  enum: (values: readonly string[]): Schema<string> =>
    new Schema((input) =>
      typeof input === "string" && values.includes(input)
        ? ok(input)
        : fail(`Invalid enum value: ${String(input)}`),
    ),
  object: (shape: Record<string, Schema<unknown>>): ObjectSchema =>
    new ObjectSchema(shape),
  record: (
    keySchema: Schema<string>,
    valueSchema: Schema<string>,
  ): Schema<Record<string, string>> =>
    new Schema((input) => {
      if (!isPlainObject(input)) return fail("Expected record");
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(input)) {
        const kr = keySchema.safeParse(key);
        if (!kr.success) return kr;
        const vr = valueSchema.safeParse(value);
        if (!vr.success) return vr;
        out[kr.data] = vr.data;
      }
      return ok(out);
    }),
};

/** `/client` subpath: same contract as the SDK helper —
 *  resolves the file's base64 payload and declared MIME type. */
export async function fileToBase64(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Chunked btoa instead of Buffer: this is the /client
  // contract (browser), and Buffer also needed @types/node
  // in the CI typecheck subset (v1.6.37).
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return { dataBase64: btoa(binary), mimeType: file.type };
}

/** `/client` subpath: bytes -> base64 (zip-import). */

/** Identity stand-in: integration tests call the real handler
 *  with a stub ctx (in-memory SQLite), same shape the real SDK
 *  returns ({ request, response, description, handler }). */
export function defineAction<T>(spec: T): T {
  return spec;
}

/** `/client` subpath: action client factory (v1.6.37; fetch
 *  contract v1.6.98). Probe tests drive components that call
 *  api.* and route them through the fetch wrapper installed
 *  by tests/preload.ts (rich stub while a fake DOM is active,
 *  real fetch otherwise) — the same path the real SDK client
 *  takes locally. The old throw-on-access proxy made every
 *  such probe fail only in CI (probe-composer send sequence,
 *  useAutoSnapshots), a shard after the FIELDS failure.
 *  Mirror the real contract: POST {action,args,actionCallId}
 *  to ./actions, resolve body.data, throw on error bodies. */
export function createActionClient(): Record<
  string, (args?: unknown) => Promise<unknown>
> {
  const fetchImpl = globalThis.fetch;
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string" ||
            prop === "then" || prop === "catch" || prop === "finally") {
          return undefined;
        }
        return async (args?: unknown) => {
          const response = await fetchImpl("./actions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              action: prop,
              args: args ?? {},
              actionCallId: `sdk-shim-${prop}`,
            }),
          });
          const body = await response.json() as {
            data?: unknown; error?: unknown;
          };
          if (!response.ok || (body && body.error)) {
            throw new Error(
              `sdk-shim: action ${prop} error: ${String(body?.error ?? response.status)}`,
            );
          }
          return body?.data;
        };
      },
    },
  ) as Record<string, (args?: unknown) => Promise<unknown>>;
}

/** Privileged contracts (v1.6.46): descriptor shape mirrors the
 *  real SDK so action code importing "@space/privileged" loads
 *  in CI, where the build-generated contract file is absent
 *  (sdk-stub.mjs materialises that module forwarding here).
 *  Keep resolveHost in step with server/src/privileged.ts. */
export const PRIVILEGED_CONTRACT_BRAND =
  "@hatch/space-sdk/privileged-contract/v1";
export const PRIVILEGED_HANDLERS_FORMAT =
  "hatch-space-privileged-handlers-v1";
export interface PrivilegedContractSpec {
  request: Schema<unknown>;
  response: Schema<unknown>;
  capabilities?: readonly string[];
  timeoutMs?: number;
}
export interface PrivilegedContract extends PrivilegedContractSpec {
  readonly __brand: typeof PRIVILEGED_CONTRACT_BRAND;
  readonly name: string;
}
export function definePrivilegedContracts<
  S extends Record<string, PrivilegedContractSpec>,
>(specs: S): { [K in keyof S]: PrivilegedContract } {
  const out: Record<string, PrivilegedContract> = {};
  for (const [name, spec] of Object.entries(specs))
    out[name] = { __brand: PRIVILEGED_CONTRACT_BRAND, name, ...spec };
  return out as { [K in keyof S]: PrivilegedContract };
}
export function definePrivilegedHandlers<
  C extends Record<string, PrivilegedContract>,
>(
  contracts: C,
  handlers: Partial<Record<keyof C, (args: never) => unknown>>,
): {
  format: typeof PRIVILEGED_HANDLERS_FORMAT;
  entries: { contract: PrivilegedContract | undefined; handler: unknown }[];
} {
  return {
    format: PRIVILEGED_HANDLERS_FORMAT,
    entries: Object.entries(handlers).map(([name, handler]) => ({
      contract: contracts[name],
      handler,
    })),
  };
}
export function isPrivilegedContract(
  value: unknown,
): value is PrivilegedContract {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { __brand?: unknown }).__brand === PRIVILEGED_CONTRACT_BRAND
  );
}
export const privilegedContracts = definePrivilegedContracts({
  resolveHost: {
    request: z.object({ host: z.string() }),
    response: z.object({ addresses: z.array(z.string()) }),
    timeoutMs: 10_000,
  },
});

/** Drift-gate completions (review #421): every SDK name the
 *  source imports must exist here too, so CI test renders load
 *  the same module surface as local. Types are erased; runtime
 *  stubs throw/no-op loudly instead of faking behaviour. */
export type ApiRequest<C, K extends keyof C> = C[K] extends {
  request: { _output: infer R };
} ? R : never;
export type ApiResponse<C, K extends keyof C> = C[K] extends {
  response: { _output: infer R };
} ? R : never;
export type ActionsModule = Record<string, unknown>;
export interface Ctx {
  db<T>(): unknown & { __schema?: T };
  blobs: unknown;
  invalidateQueries(): void;
}
export function setFailureNoticeText(
  _text: string | (() => string),
): void {}
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
// Real QueryClient: main.tsx hands this to QueryClientProvider
// and useIsMutating() calls getMutationCache() — a hand stub
// crashed App render in CI (BootErrorBoundary swallowed it,
// hooks coverage dipped). react-query is a gate-deps package.
import { QueryClient } from "@tanstack/react-query";
export const spaceQueryClient = new QueryClient();
// CI #408: the fields macro may resolve to this shim instead
// of the generated stub fields.ts (bun version / exports
// resolution differs), so actionFields must carry every
// FIELDS.<action>.<field> key client/src spreads — returning
// {} made FIELDS.renameBoard.name undefined at render.
// scripts/check-shim-drift.mjs enforces completeness against
// the real usages; empty attrs, limits asserted locally.
export function actionFields(): Record<string, Record<string, object>> {
  return {
    createBoard: { name: {} },
    createBookmark: { name: {} },
    createProjectFromStory: { name: {}, story: {} },
    createSnapshot: { name: {} },
    expandPrompt: { name: {} },
    generateFromCard: { instruction: {} },
    generateUiDesign: { instruction: {} },
    generateVariant: { instruction: {} },
    renameBoard: { name: {} },
    renameBookmark: { name: {} },
    reviseUiDesign: { instruction: {} },
    saveAiModel: { apiKey: {}, baseUrl: {}, model: {}, name: {} },
    sendToChat: { instruction: {} },
    updateEdgeLabel: { label: {} },
    updateNode: { title: {} },
  };
}

// CI-only type shim for @hatch/space-sdk (review 145).
//
// GitHub CI cannot install the file: SDK, so check-typecheck.mjs
// maps the SDK specifiers to this declaration file and typechecks
// server/src + client/src in full against it. It mirrors the SDK surface this
// repo actually uses — z schemas with inference, defineAction,
// Ctx, privileged contracts, createActionClient, actionFields —
// loosely where the real
// SDK is precise (ctx.db/tool/blobs return any: drizzle/tool
// result shapes are checked locally against the real SDK, and
// handler args/responses still infer from the schemas here).
// Locally / in the Space runtime the real SDK types are used;
// this file is never imported by shipped code.

declare namespace z {
  export interface Schema<T, I = T> {
    readonly _type: T;
    readonly _input: I;
    parse(input: unknown): T;
    safeParse(
      input: unknown,
    ): { success: true; data: T } | { success: false; error: Error };
    optional(): Schema<T | undefined, I | undefined>;
    nullable(): Schema<T | null, I | null>;
    nullish(): Schema<T | null | undefined, I | null | undefined>;
    default(value: T | (() => T)): Schema<T, I | undefined>;
    catch(value: T): Schema<T, I | undefined>;
    refine(check: (value: T) => boolean, message?: string | { message: string }): Schema<T, I>;
    transform<U>(fn: (value: T) => U): Schema<U, I>;
    describe(text: string): Schema<T, I>;
    // String/number/array chainables (present on every schema in
    // this loose shim; the real zod restricts them by kind).
    trim(): Schema<T, I>;
    min(n: number, message?: string | { message: string }): Schema<T, I>;
    max(n: number, message?: string | { message: string }): Schema<T, I>;
    length(n: number): Schema<T, I>;
    int(): Schema<T, I>;
    positive(): Schema<T, I>;
    nonnegative(): Schema<T, I>;
    email(): Schema<T, I>;
    url(): Schema<T, I>;
    regex(re: RegExp): Schema<T, I>;
    startsWith(s: string): Schema<T, I>;
    endsWith(s: string): Schema<T, I>;
    includes(s: string): Schema<T, I>;
    extend<S extends Record<string, Schema<unknown, unknown>>>(
      shape: S,
    ): Schema<
      T & { [K in keyof S]: S[K]["_type"] },
      I & { [K in keyof S]: S[K]["_input"] }
    >;
    partial(): Schema<Partial<T>, Partial<I>>;
  }
  export type infer<S> = S extends { readonly _type: infer T } ? T : never;
  export type input<S> = S extends { readonly _input: infer I } ? I : never;
  export type output<S> = S extends { readonly _type: infer T } ? T : never;
  export type ZodType<T = unknown> = Schema<T>;
}

interface ZodStatic {
  string(): z.Schema<string>;
  number(): z.Schema<number>;
  boolean(): z.Schema<boolean>;
  unknown(): z.Schema<unknown>;
  any(): z.Schema<any>;
  void(): z.Schema<void>;
  literal<const T extends string | number | boolean>(v: T): z.Schema<T>;
  enum<const T extends readonly string[]>(values: T): z.Schema<T[number]>;
  array<T, I>(item: z.Schema<T, I>): z.Schema<T[], I[]>;
  record<K extends string, V, I>(
    key: z.Schema<K>,
    value: z.Schema<V, I>,
  ): z.Schema<Record<K, V>, Record<K, I>>;
  object<S extends Record<string, z.Schema<unknown, unknown>>>(
    shape: S,
  ): z.Schema<
    { [K in keyof S as undefined extends z.infer<S[K]> ? never : K]: z.infer<S[K]> } &
    { [K in keyof S as undefined extends z.infer<S[K]> ? K : never]?: z.infer<S[K]> },
    { [K in keyof S as undefined extends z.input<S[K]> ? never : K]: z.input<S[K]> } &
    { [K in keyof S as undefined extends z.input<S[K]> ? K : never]?: z.input<S[K]> }
  >;
  union<S extends readonly z.Schema<unknown>[]>(
    options: S,
  ): z.Schema<z.infer<S[number]>>;
  discriminatedUnion<S extends readonly z.Schema<unknown>[]>(
    key: string,
    options: S,
  ): z.Schema<z.infer<S[number]>>;
  tuple<S extends readonly z.Schema<unknown>[]>(
    items: S,
  ): z.Schema<{ [K in keyof S]: z.infer<S[K]> }>;
  lazy<T>(fn: () => z.Schema<T>): z.Schema<T>;
  preprocess<T>(
    fn: (input: unknown) => unknown,
    schema: z.Schema<T>,
  ): z.Schema<T>;
}

declare const z: ZodStatic;
export { z };

// Drizzle-shaped stub: query chains resolve to any[] rows (the
// real schema-typed rows are checked locally); a plain `any`
// return poisoned row inference to {}[] in ternaries.
export type ColumnData<C> = C extends { readonly _: { data: infer D } }
  ? D
  : any;
export type SelectRow<F> = { [K in keyof F]: ColumnData<F[K]> };
export interface DbQuery<R = any> extends Promise<R[]> {
  readonly _: any; // drizzle RunnableQuery brand (batch items)
  from(...args: any[]): DbQuery<R>;
  where(...args: any[]): DbQuery<R>;
  orderBy(...args: any[]): DbQuery<R>;
  limit(...args: any[]): DbQuery<R>;
  offset(...args: any[]): DbQuery<R>;
  groupBy(...args: any[]): DbQuery<R>;
  values(...args: any[]): DbQuery<R>;
  set(...args: any[]): DbQuery<R>;
  returning(): DbQuery<any>;
  returning<F extends Record<string, unknown>>(fields: F): DbQuery<SelectRow<F>>;
  onConflictDoNothing(...args: any[]): DbQuery<R>;
  onConflictDoUpdate(...args: any[]): DbQuery<R>;
  [key: string]: any;
}
export interface SpaceDb {
  select(): DbQuery<any>;
  select<F extends Record<string, unknown>>(fields: F): DbQuery<SelectRow<F>>;
  insert(...args: any[]): DbQuery<any>;
  update(...args: any[]): DbQuery<any>;
  delete(...args: any[]): DbQuery<any>;
  batch(...args: any[]): Promise<any[]>;
  all(...args: any[]): Promise<any[]>;
  get(...args: any[]): Promise<any>;
  run(...args: any[]): Promise<any>;
  transaction<T>(fn: (tx: SpaceDb) => Promise<T>): Promise<T>;
  [key: string]: any;
}

// ---- Privileged contracts (host-only capabilities) ----
// Mirrors the real SDK's server-contract shapes: descriptors
// are the portable contract action code imports (generated
// into "@space/privileged", see scripts/privileged-type-shim
// .d.ts for CI) and passes to ctx.executePrivileged; handler
// implementations live in server/src/privileged.ts.
export declare const PRIVILEGED_CONTRACT_BRAND: "@hatch/space-sdk/privileged-contract/v1";
export interface PrivilegedContract<
  Name extends string = string,
  Req extends z.Schema<unknown, unknown> = z.Schema<unknown, unknown>,
  Res extends z.Schema<unknown, unknown> = z.Schema<unknown, unknown>,
> {
  readonly __brand: typeof PRIVILEGED_CONTRACT_BRAND;
  readonly name: Name;
  readonly request: Req;
  readonly response: Res;
  readonly capabilities?: readonly string[];
  readonly timeoutMs?: number;
}
export type PrivilegedContractSpec<
  Req extends z.Schema<unknown, unknown> = z.Schema<unknown, unknown>,
  Res extends z.Schema<unknown, unknown> = z.Schema<unknown, unknown>,
> = {
  readonly request: Req;
  readonly response: Res;
  readonly capabilities?: readonly string[];
  readonly timeoutMs?: number;
};
export type PrivilegedContractsFor<
  Specs extends Record<string, PrivilegedContractSpec>,
> = {
  readonly [Name in keyof Specs & string]: PrivilegedContract<
    Name,
    Specs[Name]["request"],
    Specs[Name]["response"]
  >;
};
export type PrivilegedRequest<C extends PrivilegedContract> =
  z.infer<C["request"]>;
export type PrivilegedResponse<C extends PrivilegedContract> =
  z.infer<C["response"]>;
export interface PrivilegedExecutor {
  executePrivileged<C extends PrivilegedContract>(
    contract: C,
    args: PrivilegedRequest<C>,
  ): Promise<PrivilegedResponse<C>>;
}
export type PrivilegedTransport = <C extends PrivilegedContract>(
  contract: C,
  args: PrivilegedRequest<C>,
) => Promise<unknown>;
export declare const PRIVILEGED_HANDLERS_FORMAT: "hatch-space-privileged-handlers-v1";
export type PrivilegedHandler<
  C extends PrivilegedContract = PrivilegedContract,
> = (
  args: PrivilegedRequest<C>,
) => Promise<PrivilegedResponse<C>> | PrivilegedResponse<C>;
export type PrivilegedHandlersFor<
  Contracts extends Record<string, PrivilegedContract>,
> = {
  readonly [Name in keyof Contracts]?: PrivilegedHandler<Contracts[Name]>;
};
export interface PrivilegedHandlerEntry<
  C extends PrivilegedContract = PrivilegedContract,
> {
  readonly contract: C;
  readonly handler: PrivilegedHandler<C>;
}
export interface PrivilegedHandlers {
  readonly format: typeof PRIVILEGED_HANDLERS_FORMAT;
  readonly entries: readonly PrivilegedHandlerEntry[];
}
export declare function definePrivilegedContracts<
  const Specs extends Record<string, PrivilegedContractSpec>,
>(specs: Specs): PrivilegedContractsFor<Specs>;
export declare function definePrivilegedHandlers<
  const Contracts extends Record<string, PrivilegedContract>,
>(
  contracts: Contracts,
  handlers: PrivilegedHandlersFor<Contracts>,
): PrivilegedHandlers;
export declare function isPrivilegedContract(
  value: unknown,
): value is PrivilegedContract;
export declare function isPrivilegedHandlers(
  value: unknown,
): value is PrivilegedHandlers;
export declare function createPrivilegedExecutor(
  declared: readonly PrivilegedContract[] | undefined,
  transport: PrivilegedTransport,
): PrivilegedExecutor;

export interface Ctx {
  db<S>(): SpaceDb;
  executePrivileged<C extends PrivilegedContract>(
    contract: C,
    args: PrivilegedRequest<C>,
  ): Promise<PrivilegedResponse<C>>;
  blobs: {
    put(...args: any[]): Promise<any>;
    getUrl(...args: any[]): Promise<any>;
    delete(...args: any[]): Promise<any>;
    [key: string]: any;
  };
  inference: {
    complete<T>(
      prompt: string,
      options: { schema: z.Schema<T, any>; [key: string]: unknown },
    ): Promise<T>;
    [key: string]: any;
  };
  tool: {
    generate(...args: any[]): Promise<any>;
    generate_media(...args: any[]): Promise<any>;
    [key: string]: ((...args: any[]) => Promise<any>) | undefined;
  };
  agent: {
    spawnTask(...args: any[]): Promise<any>;
    [key: string]: ((...args: any[]) => Promise<any>) | undefined;
  };
  viewer: any;
  emit(data: unknown): void;
  invalidateQueries(invalidation?: unknown): void;
  [key: string]: any;
}

export interface ActionDefinition<Req = unknown, Res = unknown, ReqIn = Req> {
  readonly request: z.Schema<Req, ReqIn>;
  readonly response: z.Schema<Res>;
  readonly handler: (ctx: Ctx, args: Req) => Promise<Res>;
  readonly description?: string;
  readonly privileged?: readonly PrivilegedContract[];
}

export type ActionsModule = Record<string, ActionDefinition<any, any>>;

export declare function defineAction<Req, Res, ReqIn = Req>(spec: {
  description?: string;
  privileged?: readonly PrivilegedContract[];
  request: z.Schema<Req, ReqIn>;
  response: z.Schema<Res>;
  handler: (ctx: Ctx, args: Req) => Promise<Res> | Res;
}): ActionDefinition<Req, Res, ReqIn>;

// Infer from the handler signature: Schema<T> is invariant in T
// (refine/transform), so ActionDefinition<unknown, infer Res>
// would never match a concrete action.
export type ActionRequest<A> =
  A extends { request: { readonly _input: infer ReqIn } } ? ReqIn : never;
export type ActionResponse<A> =
  A extends { handler: (ctx: Ctx, args: never) => Promise<infer Res> }
    ? Res
    : never;

// ---- @hatch/space-sdk/client surface (same file, path-mapped) ----
export type ApiRequest<C, K extends keyof C> =
  C[K] extends (args: infer A) => Promise<unknown> ? A : never;
export type ApiResponse<C, K extends keyof C> =
  C[K] extends (args: never) => Promise<infer R> ? R : never;

export declare function createActionClient<
  A extends Record<string, ActionDefinition<any, any>>,
>(): {
  [K in keyof A]: (args: ActionRequest<A[K]>) => Promise<ActionResponse<A[K]>>;
};

export declare function fileToBase64(file: Blob): Promise<{ dataBase64: string; mimeType: string }>;
export declare function bytesToBase64(bytes: Uint8Array): string;
export declare function bytesToBase64(bytes: Uint8Array): string;
export declare function setFailureNoticeText(text: string | (() => string)): void;
export declare const spaceQueryClient: any;

// ---- @hatch/space-sdk/fields surface ----
export interface FieldAttrs {
  maxLength?: number;
  minLength?: number;
  min?: number;
  max?: number;
  required?: boolean;
  [key: string]: unknown;
}
export type ActionFields<A> = {
  [K in keyof A]: Record<string, FieldAttrs>;
};
export declare function actionFields<A>(): ActionFields<A>;

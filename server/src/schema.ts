import { check, foreignKey, index, integer, real, sqliteTable, text, unique, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// FK/CHECK model (v1.6.32, migration 0011 — see
// docs/MIGRATIONS.md): nodes/edges belong to a board and
// cascade with it; edges additionally carry composite FKs so
// both endpoints must live on the edge's own board.
// snapshots/generations/view_bookmarks survive board deletion
// (trash restore reattaches them): board_id is nullable with
// ON DELETE SET NULL and detached_board_id remembers the
// deleted board. trash/activity/ops board_id and generation
// source/result node ids are historical references by design
// (no FK). Enum columns carry CHECK constraints mirroring
// the TS enums. CHECKs are always enforced by SQLite; FK
// enforcement needs PRAGMA foreign_keys=ON on the runtime
// connection (getHealth reports it) — action code maintains
// the same invariants explicitly either way.

const NODE_KINDS = [
  "text",
  "character",
  "image",
  "prompt",
  "shot",
  "note",
  "ipadapter",
  "instantid",
  "frame",
  "comment",
  "shape",
  "audio",
  "subject",
  "ui",
  "lottie",
] as const;

export const boards = sqliteTable("boards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  /** Optimistic-lock revision (v1.6.34, migration 0012): bumped by
   *  touchBoard and whole-board replace/restore; undo/restore must
   *  present the rev they based on so a stale device cannot
   *  silently overwrite newer edits. */
  rev: integer("rev").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const nodes = sqliteTable("nodes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id")
    .notNull()
    .references(() => boards.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: NODE_KINDS }).notNull(),
  title: text("title").notNull().default(""),
  x: real("x").notNull().default(0),
  y: real("y").notNull().default(0),
  w: real("w").notNull().default(260),
  h: real("h").notNull().default(320),
  z: integer("z").notNull().default(1),
  color: text("color").notNull().default("orange"),
  /** JSON object of string fields, interpreted per node kind on the client. */
  data: text("data").notNull().default("{}"),
  imageBlobKey: text("image_blob_key"),
  thumbBlobKey: text("thumb_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  /** Search projection (migration 0017, review #368): title +
   *  searchable data fields, maintained by DB triggers on every
   *  insert/title/data update so no writer can forget it.
   *  listLibrary LIKEs this narrow column instead of running
   *  json_extract over the whole data blob per row. */
  searchText: text("search_text").notNull().default(""),
}, (table) => [
  index("idx_nodes_board").on(table.boardId, table.z, table.id),
  // Review 168 (migration 0015): newest-card / sync lookups.
  index("idx_nodes_board_updated").on(table.boardId, table.updatedAt),
  index("idx_nodes_kind_updated").on(table.kind, table.updatedAt, table.id),
  index("idx_nodes_search_text").on(table.searchText),
  index("idx_nodes_image_blob").on(table.imageBlobKey),
  index("idx_nodes_thumb_blob").on(table.thumbBlobKey),
  // Target of the edges composite FKs (same-board endpoints).
  unique("nodes_id_board_unique").on(table.id, table.boardId),
  check(
    "nodes_kind_check",
    sql`${table.kind} IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')`,
  ),
]);

export const edges = sqliteTable("edges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id")
    .notNull()
    .references(() => boards.id, { onDelete: "cascade" }),
  fromId: integer("from_id").notNull(),
  toId: integer("to_id").notNull(),
  label: text("label").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_edges_board").on(table.boardId, table.id),
  // One undirected edge per card pair per board (v1.6.11);
  // migration 0009 dedupes existing rows before creating it.
  uniqueIndex("idx_edges_unique_pair").on(
    table.boardId,
    sql`min(${table.fromId}, ${table.toId})`,
    sql`max(${table.fromId}, ${table.toId})`,
  ),
  check("edges_no_self_loop", sql`${table.fromId} <> ${table.toId}`),
  foreignKey({
    name: "edges_from_same_board_fk",
    columns: [table.fromId, table.boardId],
    foreignColumns: [nodes.id, nodes.boardId],
  }).onDelete("cascade"),
  foreignKey({
    name: "edges_to_same_board_fk",
    columns: [table.toId, table.boardId],
    foreignColumns: [nodes.id, nodes.boardId],
  }).onDelete("cascade"),
]);

/** Whole-board version snapshots (auto / manual / before-restore).
 *  boardId null + detachedBoardId set = board is in the trash;
 *  restore reattaches, purge deletes (v1.6.32). */
export const snapshots = sqliteTable("snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id").references(() => boards.id, {
    onDelete: "set null",
  }),
  detachedBoardId: integer("detached_board_id"),
  name: text("name").notNull().default(""),
  kind: text("kind", { enum: ["auto", "manual", "before-restore"] })
    .notNull()
    .default("auto"),
  /** JSON { nodes: [...full rows incl. imageBlobKey], edges: [...] } */
  payload: text("payload").notNull(),
  /** FNV-1a of payload for dedupe without loading it (0010);
   *  "" on pre-0010 rows until backfilled on next dedupe check. */
  payloadHash: text("payload_hash").notNull().default(""),
  /** payload length, for per-board snapshot byte budget (0010). */
  payloadBytes: integer("payload_bytes").notNull().default(0),
  nodeCount: integer("node_count").notNull().default(0),
  edgeCount: integer("edge_count").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_snapshots_board").on(table.boardId, table.createdAt),
  index("idx_snapshots_detached").on(table.detachedBoardId),
  check(
    "snapshots_kind_check",
    sql`${table.kind} IN ('auto','manual','before-restore')`,
  ),
]);

/** AI generation history: every generated image, kept per source card.
 *  boardId/detachedBoardId as on snapshots; source/result node
 *  ids are historical (the card may be deleted or restored
 *  under a new id), so they carry no FK. */
export const generations = sqliteTable("generations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id").references(() => boards.id, {
    onDelete: "set null",
  }),
  detachedBoardId: integer("detached_board_id"),
  sourceNodeId: integer("source_node_id"),
  resultNodeId: integer("result_node_id"),
  instruction: text("instruction").notNull().default(""),
  prompt: text("prompt").notNull().default(""),
  orientation: text("orientation", {
    enum: ["square", "landscape", "portrait"],
  })
    .notNull()
    .default("square"),
  imageBlobKey: text("image_blob_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_generations_board").on(table.boardId, table.createdAt),
  index("idx_generations_source").on(table.sourceNodeId, table.createdAt),
  index("idx_generations_detached").on(table.detachedBoardId),
  check(
    "generations_orientation_check",
    sql`${table.orientation} IN ('square','landscape','portrait')`,
  ),
]);

/** Card templates saved from any board, reusable across projects. */
export const cardTemplates = sqliteTable("card_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  kind: text("kind", { enum: NODE_KINDS }).notNull(),
  title: text("title").notNull().default(""),
  w: real("w").notNull().default(272),
  h: real("h").notNull().default(320),
  color: text("color").notNull().default("orange"),
  data: text("data").notNull().default("{}"),
  imageBlobKey: text("image_blob_key"),
  thumbBlobKey: text("thumb_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  check(
    "card_templates_kind_check",
    sql`${table.kind} IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')`,
  ),
]);

/** Saved viewport bookmarks per board （书签视角）: name + pan/zoom.
 *  boardId/detachedBoardId as on snapshots. */
export const viewBookmarks = sqliteTable("view_bookmarks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id").references(() => boards.id, {
    onDelete: "set null",
  }),
  detachedBoardId: integer("detached_board_id"),
  name: text("name").notNull().default(""),
  x: real("x").notNull().default(0),
  y: real("y").notNull().default(0),
  k: real("k").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_bookmarks_board").on(table.boardId, table.id),
  index("idx_bookmarks_detached").on(table.detachedBoardId),
]);

/** Recycle bin: deleted cards / whole boards, restorable until purged.
 *  boardId is the (possibly deleted) origin board — historical,
 *  no FK. */
export const trashItems = sqliteTable("trash_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Board the cards came from (for a deleted board: its old id). */
  boardId: integer("board_id"),
  boardName: text("board_name").notNull().default(""),
  kind: text("kind", { enum: ["nodes", "board"] }).notNull().default("nodes"),
  title: text("title").notNull().default(""),
  /** JSON { nodes: FullNode[], edges: FullEdge[] } (+ name for boards). */
  payload: text("payload").notNull(),
  nodeCount: integer("node_count").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_trash_created").on(table.createdAt),
  check("trash_items_kind_check", sql`${table.kind} IN ('nodes','board')`),
]);

/** Activity log: who/what changed, newest first in the UI.
 *  boardId historical (may name a deleted board), no FK. */
export const activityLog = sqliteTable("activity_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  boardId: integer("board_id"),
  boardName: text("board_name").notNull().default(""),
  action: text("action").notNull().default(""),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_activity_board").on(table.boardId, table.createdAt),
]);

/** Observability + rate limiting: expensive-action hits (bucket),
 *  rate-limit rejections, client-reported errors and slow ops.
 *  Bounded + pruned server-side; no card content, no PII.
 *  boardId historical, no FK. */
export const opsLog = sqliteTable("ops_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", {
    enum: ["rate", "rate-rejected", "error", "slow", "conflict"],
  })
    .notNull()
    .default("rate"),
  bucket: text("bucket").notNull().default(""),
  action: text("action").notNull().default(""),
  boardId: integer("board_id"),
  detail: text("detail").notNull().default(""),
  durationMs: integer("duration_ms").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  index("idx_ops_log_bucket_created").on(table.bucket, table.createdAt),
  index("idx_ops_log_created").on(table.createdAt),
  check(
    "ops_log_kind_check",
    sql`${table.kind} IN ('rate','rate-rejected','error','slow','conflict')`,
  ),
]);

/** BYOK AI model configs (v1.6.39): the owner's own
 *  OpenAI-compatible endpoints for the AI chat. apiKey is
 *  write-only — actions return only a masked hint, never the
 *  key itself — and stored as plaintext in app.db because the
 *  platform offers no secret store (disclosed in the dialog
 *  and SECURITY.md, v1.6.41; exports/backups exclude this
 *  table, and clearAiModelKeys wipes every key at once).
 *  version is the CAS counter for concurrent edits (item 126). */
export const aiModels = sqliteTable("ai_models", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  provider: text("provider").notNull().default("custom"),
  baseUrl: text("base_url").notNull().default(""),
  model: text("model").notNull().default(""),
  apiKey: text("api_key").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  // Review11: name uniqueness is a DB constraint (migration
  // 0016), not just an insert-path check — concurrent renames
  // cannot land duplicates.
  uniqueIndex("ai_models_name_lower_unique").on(sql`lower(${table.name})`),
]);

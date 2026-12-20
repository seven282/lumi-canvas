-- FK/CHECK table rebuild (v1.6.32, docs/MIGRATIONS.md todo).
-- Model: nodes/edges board_id -> boards ON DELETE CASCADE;
-- edges composite FK (from_id, board_id) / (to_id, board_id)
-- -> nodes(id, board_id) ON DELETE CASCADE (same-board edges
-- enforced by the DB, not only by action code);
-- snapshots/generations/view_bookmarks board_id becomes
-- nullable REFERENCES boards(id) ON DELETE SET NULL plus a
-- detached_board_id column (no FK) that remembers the deleted
-- board so trash restore can reattach and purge can clean up
-- (the deliberate dangling-reference design, now explicit).
-- Enum columns get CHECK constraints matching schema.ts;
-- duplicate legacy indexes (nodes_board_idx, edges_board_idx,
-- snapshots_board_idx, generations_source_idx) die with the
-- old tables and are not recreated.
-- Destructive-migration spec (docs/MIGRATIONS.md): every
-- rebuilt table is first copied to <table>_bak_20261220;
-- drop those backups in the NEXT migration once verified.
-- Rollback: DROP TABLE <t>; ALTER TABLE <t>_bak_20261220
-- RENAME TO <t>; then recreate that table's idx_* indexes.
-- Expected deletions (orphans only, originals in backups):
-- nodes whose board is gone; edges that are self-loops or
-- whose endpoints are missing / on another board. Invalid
-- legacy enum values are normalized to a safe default
-- (kind -> 'text'/'manual'/'nodes', orientation -> 'square',
-- ops kind -> 'error'); originals remain in the backups.
-- The sequence below is safe with PRAGMA foreign_keys either
-- ON or OFF: old tables carry no FKs, new tables reference
-- only boards / the already-rebuilt nodes, and orphan rows
-- are removed before each copy. sqlite_sequence high-water
-- marks are carried over so ids are never reused.
CREATE TABLE nodes_bak_20261220 AS SELECT * FROM nodes;
--> statement-breakpoint
CREATE TABLE edges_bak_20261220 AS SELECT * FROM edges;
--> statement-breakpoint
CREATE TABLE snapshots_bak_20261220 AS SELECT * FROM snapshots;
--> statement-breakpoint
CREATE TABLE generations_bak_20261220 AS SELECT * FROM generations;
--> statement-breakpoint
CREATE TABLE view_bookmarks_bak_20261220 AS SELECT * FROM view_bookmarks;
--> statement-breakpoint
CREATE TABLE card_templates_bak_20261220 AS SELECT * FROM card_templates;
--> statement-breakpoint
CREATE TABLE trash_items_bak_20261220 AS SELECT * FROM trash_items;
--> statement-breakpoint
CREATE TABLE ops_log_bak_20261220 AS SELECT * FROM ops_log;
--> statement-breakpoint
DELETE FROM nodes WHERE NOT EXISTS (SELECT 1 FROM boards WHERE boards.id = nodes.board_id);
--> statement-breakpoint
DELETE FROM edges WHERE from_id = to_id OR NOT EXISTS (SELECT 1 FROM nodes WHERE nodes.id = edges.from_id AND nodes.board_id = edges.board_id) OR NOT EXISTS (SELECT 1 FROM nodes WHERE nodes.id = edges.to_id AND nodes.board_id = edges.board_id);
--> statement-breakpoint
UPDATE nodes SET kind = 'text' WHERE kind NOT IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie');
--> statement-breakpoint
UPDATE card_templates SET kind = 'text' WHERE kind NOT IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie');
--> statement-breakpoint
UPDATE snapshots SET kind = 'manual' WHERE kind NOT IN ('auto','manual','before-restore');
--> statement-breakpoint
UPDATE generations SET orientation = 'square' WHERE orientation NOT IN ('square','landscape','portrait');
--> statement-breakpoint
UPDATE trash_items SET kind = 'nodes' WHERE kind NOT IN ('nodes','board');
--> statement-breakpoint
UPDATE ops_log SET kind = 'error' WHERE kind NOT IN ('rate','rate-rejected','error','slow','conflict');
--> statement-breakpoint
CREATE TABLE nodes_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')),
  title TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  w REAL NOT NULL DEFAULT 260,
  h REAL NOT NULL DEFAULT 320,
  z INTEGER NOT NULL DEFAULT 1,
  color TEXT NOT NULL DEFAULT 'orange',
  data TEXT NOT NULL DEFAULT '{}',
  image_blob_key TEXT,
  thumb_blob_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (id, board_id)
);
--> statement-breakpoint
INSERT INTO nodes_new (id, board_id, kind, title, x, y, w, h, z, color, data, image_blob_key, thumb_blob_key, created_at, updated_at) SELECT id, board_id, kind, title, x, y, w, h, z, color, data, image_blob_key, thumb_blob_key, created_at, updated_at FROM nodes;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'nodes_new', seq FROM sqlite_sequence WHERE name = 'nodes' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'nodes_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'nodes'), 0)) WHERE name = 'nodes_new';
--> statement-breakpoint
DROP TABLE nodes;
--> statement-breakpoint
ALTER TABLE nodes_new RENAME TO nodes;
--> statement-breakpoint
CREATE INDEX idx_nodes_board ON nodes (board_id, z, id);
--> statement-breakpoint
CREATE INDEX idx_nodes_image_blob ON nodes (image_blob_key);
--> statement-breakpoint
CREATE INDEX idx_nodes_thumb_blob ON nodes (thumb_blob_key);
--> statement-breakpoint
CREATE TABLE edges_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  CHECK (from_id <> to_id),
  FOREIGN KEY (from_id, board_id) REFERENCES nodes(id, board_id) ON DELETE CASCADE,
  FOREIGN KEY (to_id, board_id) REFERENCES nodes(id, board_id) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO edges_new (id, board_id, from_id, to_id, label, created_at) SELECT id, board_id, from_id, to_id, label, created_at FROM edges;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'edges_new', seq FROM sqlite_sequence WHERE name = 'edges' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'edges_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'edges'), 0)) WHERE name = 'edges_new';
--> statement-breakpoint
DROP TABLE edges;
--> statement-breakpoint
ALTER TABLE edges_new RENAME TO edges;
--> statement-breakpoint
CREATE INDEX idx_edges_board ON edges (board_id, id);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_edges_unique_pair ON edges (board_id, MIN(from_id, to_id), MAX(from_id, to_id));
--> statement-breakpoint
CREATE TABLE snapshots_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  detached_board_id INTEGER,
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto','manual','before-restore')),
  payload TEXT NOT NULL,
  payload_hash TEXT NOT NULL DEFAULT '',
  payload_bytes INTEGER NOT NULL DEFAULT 0,
  node_count INTEGER NOT NULL DEFAULT 0,
  edge_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO snapshots_new (id, board_id, detached_board_id, name, kind, payload, payload_hash, payload_bytes, node_count, edge_count, created_at) SELECT id, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = snapshots.board_id) THEN board_id ELSE NULL END, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = snapshots.board_id) THEN NULL ELSE board_id END, name, kind, payload, payload_hash, payload_bytes, node_count, edge_count, created_at FROM snapshots;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'snapshots_new', seq FROM sqlite_sequence WHERE name = 'snapshots' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'snapshots_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'snapshots'), 0)) WHERE name = 'snapshots_new';
--> statement-breakpoint
DROP TABLE snapshots;
--> statement-breakpoint
ALTER TABLE snapshots_new RENAME TO snapshots;
--> statement-breakpoint
CREATE INDEX idx_snapshots_board ON snapshots (board_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_snapshots_detached ON snapshots (detached_board_id);
--> statement-breakpoint
CREATE TABLE generations_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  detached_board_id INTEGER,
  source_node_id INTEGER,
  result_node_id INTEGER,
  instruction TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '',
  orientation TEXT NOT NULL DEFAULT 'square' CHECK (orientation IN ('square','landscape','portrait')),
  image_blob_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO generations_new (id, board_id, detached_board_id, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, created_at) SELECT id, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = generations.board_id) THEN board_id ELSE NULL END, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = generations.board_id) THEN NULL ELSE board_id END, source_node_id, result_node_id, instruction, prompt, orientation, image_blob_key, created_at FROM generations;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'generations_new', seq FROM sqlite_sequence WHERE name = 'generations' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'generations_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'generations'), 0)) WHERE name = 'generations_new';
--> statement-breakpoint
DROP TABLE generations;
--> statement-breakpoint
ALTER TABLE generations_new RENAME TO generations;
--> statement-breakpoint
CREATE INDEX idx_generations_board ON generations (board_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_generations_source ON generations (source_node_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_generations_detached ON generations (detached_board_id);
--> statement-breakpoint
CREATE TABLE view_bookmarks_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  detached_board_id INTEGER,
  name TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  k REAL NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO view_bookmarks_new (id, board_id, detached_board_id, name, x, y, k, created_at) SELECT id, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = view_bookmarks.board_id) THEN board_id ELSE NULL END, CASE WHEN EXISTS (SELECT 1 FROM boards WHERE boards.id = view_bookmarks.board_id) THEN NULL ELSE board_id END, name, x, y, k, created_at FROM view_bookmarks;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'view_bookmarks_new', seq FROM sqlite_sequence WHERE name = 'view_bookmarks' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'view_bookmarks_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'view_bookmarks'), 0)) WHERE name = 'view_bookmarks_new';
--> statement-breakpoint
DROP TABLE view_bookmarks;
--> statement-breakpoint
ALTER TABLE view_bookmarks_new RENAME TO view_bookmarks;
--> statement-breakpoint
CREATE INDEX idx_bookmarks_board ON view_bookmarks (board_id, id);
--> statement-breakpoint
CREATE INDEX idx_bookmarks_detached ON view_bookmarks (detached_board_id);
--> statement-breakpoint
CREATE TABLE card_templates_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')),
  title TEXT NOT NULL DEFAULT '',
  w REAL NOT NULL DEFAULT 272,
  h REAL NOT NULL DEFAULT 320,
  color TEXT NOT NULL DEFAULT 'orange',
  data TEXT NOT NULL DEFAULT '{}',
  image_blob_key TEXT,
  thumb_blob_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO card_templates_new (id, name, kind, title, w, h, color, data, image_blob_key, thumb_blob_key, created_at, updated_at) SELECT id, name, kind, title, w, h, color, data, image_blob_key, thumb_blob_key, created_at, updated_at FROM card_templates;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'card_templates_new', seq FROM sqlite_sequence WHERE name = 'card_templates' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'card_templates_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'card_templates'), 0)) WHERE name = 'card_templates_new';
--> statement-breakpoint
DROP TABLE card_templates;
--> statement-breakpoint
ALTER TABLE card_templates_new RENAME TO card_templates;
--> statement-breakpoint
CREATE TABLE trash_items_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER,
  board_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'nodes' CHECK (kind IN ('nodes','board')),
  title TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL,
  node_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO trash_items_new (id, board_id, board_name, kind, title, payload, node_count, created_at) SELECT id, board_id, board_name, kind, title, payload, node_count, created_at FROM trash_items;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'trash_items_new', seq FROM sqlite_sequence WHERE name = 'trash_items' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'trash_items_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'trash_items'), 0)) WHERE name = 'trash_items_new';
--> statement-breakpoint
DROP TABLE trash_items;
--> statement-breakpoint
ALTER TABLE trash_items_new RENAME TO trash_items;
--> statement-breakpoint
CREATE INDEX idx_trash_created ON trash_items (created_at);
--> statement-breakpoint
CREATE TABLE ops_log_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'rate' CHECK (kind IN ('rate','rate-rejected','error','slow','conflict')),
  bucket TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  board_id INTEGER,
  detail TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO ops_log_new (id, kind, bucket, action, board_id, detail, duration_ms, created_at) SELECT id, kind, bucket, action, board_id, detail, duration_ms, created_at FROM ops_log;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'ops_log_new', seq FROM sqlite_sequence WHERE name = 'ops_log' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'ops_log_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'ops_log'), 0)) WHERE name = 'ops_log_new';
--> statement-breakpoint
DROP TABLE ops_log;
--> statement-breakpoint
ALTER TABLE ops_log_new RENAME TO ops_log;
--> statement-breakpoint
CREATE INDEX idx_ops_log_bucket_created ON ops_log (bucket, created_at);
--> statement-breakpoint
CREATE INDEX idx_ops_log_created ON ops_log (created_at);
--> statement-breakpoint
PRAGMA foreign_key_check;

-- Review14 server round (#465/#467/#469/#470).
-- #465 activity_log gains actor_role/actor_kind (role/kind
--   only, never PII; '' on pre-0019 rows).
-- #467 edges gain (board_id, from_id)/(board_id, to_id)
--   indexes for viewport incident-edge lookups.
-- #470 idx_nodes_search_text dropped: a B-tree on the long
--   search projection cannot serve LIKE %term% (infix), it
--   only amplified writes. The search_text column + triggers
--   stay as the narrow LIKE target; FTS5 trigram is the
--   evaluated successor but needs a shadow table + sync
--   triggers + query rewrite, deferred as its own change.
-- #469 DB CHECKs mirroring validation.ts/core clamps:
--   nodes/card_templates geometry + json_valid(data),
--   snapshots/trash counts >= 0 + json_valid(payload),
--   ai_models provider closed set + version >= 1. SQLite
--   cannot ADD CHECK, so those tables are rebuilt like 0011.
--   boards.rev >= 0 is enforced by trigger instead of a
--   rebuild: rebuilding boards would cascade through the
--   nodes/snapshots/generations/view_bookmarks FKs, which is
--   exactly the destructive path this migration must avoid.
-- Destructive-migration spec (docs/MIGRATIONS.md): every
-- rebuilt/normalized table is first copied to
-- <table>_bak_20261221; drop those backups in migration
-- 0021 or later, after a verified rollback window
-- (check-migrations enforces the deadline).
-- 回滚 rollback: DROP TABLE <t>; ALTER TABLE
-- <t>_bak_20261221 RENAME TO <t>; recreate that table's
-- idx_* indexes (and nodes search_text triggers);
-- ALTER TABLE activity_log DROP COLUMN actor_role;
-- ALTER TABLE activity_log DROP COLUMN actor_kind;
-- DROP TRIGGER boards_rev_nonnegative_insert;
-- DROP TRIGGER boards_rev_nonnegative_update;
-- CREATE INDEX idx_nodes_search_text ON nodes (search_text);
-- DROP INDEX idx_edges_board_from; DROP INDEX idx_edges_board_to;
-- Normalization (originals in backups): out-of-range
-- geometry is clamped to the validation bounds, invalid
-- JSON data/payload becomes '{}', negative counts/rev
-- become 0, unknown ai provider becomes 'custom',
-- version < 1 becomes 1. No rows are deleted.
-- FK safety: edges (the only table with FKs INTO nodes) is
-- dropped before nodes is rebuilt and recreated from its
-- backup afterwards, so the sequence is safe with
-- PRAGMA foreign_keys ON or OFF. sqlite_sequence high-water
-- marks are carried over so ids are never reused.
CREATE TABLE boards_bak_20261221 AS SELECT * FROM boards;
--> statement-breakpoint
CREATE TABLE nodes_bak_20261221 AS SELECT * FROM nodes;
--> statement-breakpoint
CREATE TABLE edges_bak_20261221 AS SELECT * FROM edges;
--> statement-breakpoint
CREATE TABLE snapshots_bak_20261221 AS SELECT * FROM snapshots;
--> statement-breakpoint
CREATE TABLE card_templates_bak_20261221 AS SELECT * FROM card_templates;
--> statement-breakpoint
CREATE TABLE trash_items_bak_20261221 AS SELECT * FROM trash_items;
--> statement-breakpoint
CREATE TABLE ai_models_bak_20261221 AS SELECT * FROM ai_models;
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN actor_role TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN actor_kind TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE boards SET rev = 0 WHERE rev < 0;
--> statement-breakpoint
CREATE TRIGGER boards_rev_nonnegative_insert BEFORE INSERT ON boards
WHEN NEW.rev < 0 BEGIN
  SELECT RAISE(ABORT, 'boards.rev must be >= 0');
END;
--> statement-breakpoint
CREATE TRIGGER boards_rev_nonnegative_update BEFORE UPDATE OF rev ON boards
WHEN NEW.rev < 0 BEGIN
  SELECT RAISE(ABORT, 'boards.rev must be >= 0');
END;
--> statement-breakpoint
CREATE TABLE edges_seq_0019 AS SELECT seq FROM sqlite_sequence WHERE name = 'edges';
--> statement-breakpoint
DROP TABLE edges;
--> statement-breakpoint
CREATE TABLE nodes_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')),
  title TEXT NOT NULL DEFAULT '',
  x REAL NOT NULL DEFAULT 0 CHECK (x BETWEEN -100000 AND 100000),
  y REAL NOT NULL DEFAULT 0 CHECK (y BETWEEN -100000 AND 100000),
  w REAL NOT NULL DEFAULT 260 CHECK (w BETWEEN 40 AND 3000),
  h REAL NOT NULL DEFAULT 320 CHECK (h BETWEEN 24 AND 3000),
  z INTEGER NOT NULL DEFAULT 1 CHECK (z BETWEEN -1000000 AND 1000000),
  color TEXT NOT NULL DEFAULT 'orange',
  data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data)),
  image_blob_key TEXT,
  thumb_blob_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  search_text TEXT NOT NULL DEFAULT '',
  UNIQUE (id, board_id)
);
--> statement-breakpoint
INSERT INTO nodes_new (id, board_id, kind, title, x, y, w, h, z, color, data, image_blob_key, thumb_blob_key, created_at, updated_at, search_text)
SELECT id, board_id, kind, title,
  MIN(100000, MAX(-100000, x)), MIN(100000, MAX(-100000, y)),
  MIN(3000, MAX(40, w)), MIN(3000, MAX(24, h)),
  MIN(1000000, MAX(-1000000, z)), color,
  CASE WHEN json_valid(data) THEN data ELSE '{}' END,
  image_blob_key, thumb_blob_key, created_at, updated_at, search_text
FROM nodes;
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
CREATE INDEX idx_nodes_board_updated ON nodes (board_id, updated_at);
--> statement-breakpoint
CREATE INDEX idx_nodes_kind_updated ON nodes (kind, updated_at, id);
--> statement-breakpoint
CREATE INDEX idx_nodes_image_blob ON nodes (image_blob_key);
--> statement-breakpoint
CREATE INDEX idx_nodes_thumb_blob ON nodes (thumb_blob_key);
--> statement-breakpoint
CREATE TRIGGER nodes_search_text_insert AFTER INSERT ON nodes BEGIN
  UPDATE nodes SET search_text = NEW.title
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.category') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.tags') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.alias') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.prompt') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.description') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.voice') END, '')
  WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER nodes_search_text_update AFTER UPDATE OF title, data ON nodes
WHEN NEW.title IS NOT OLD.title OR NEW.data IS NOT OLD.data BEGIN
  UPDATE nodes SET search_text = NEW.title
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.category') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.tags') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.alias') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.prompt') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.description') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.voice') END, '')
  WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TABLE edges (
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
INSERT INTO edges (id, board_id, from_id, to_id, label, created_at)
SELECT id, board_id, from_id, to_id, label, created_at FROM edges_bak_20261221;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'edges', seq FROM edges_seq_0019 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'edges');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM edges_seq_0019), 0)) WHERE name = 'edges';
--> statement-breakpoint
DROP TABLE edges_seq_0019;
--> statement-breakpoint
CREATE INDEX idx_edges_board ON edges (board_id, id);
--> statement-breakpoint
CREATE INDEX idx_edges_board_from ON edges (board_id, from_id);
--> statement-breakpoint
CREATE INDEX idx_edges_board_to ON edges (board_id, to_id);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_edges_unique_pair ON edges (board_id, MIN(from_id, to_id), MAX(from_id, to_id));
--> statement-breakpoint
CREATE TABLE snapshots_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER REFERENCES boards(id) ON DELETE SET NULL,
  detached_board_id INTEGER,
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'auto' CHECK (kind IN ('auto','manual','before-restore')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  payload_hash TEXT NOT NULL DEFAULT '',
  payload_bytes INTEGER NOT NULL DEFAULT 0 CHECK (payload_bytes >= 0),
  node_count INTEGER NOT NULL DEFAULT 0 CHECK (node_count >= 0),
  edge_count INTEGER NOT NULL DEFAULT 0 CHECK (edge_count >= 0),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO snapshots_new (id, board_id, detached_board_id, name, kind, payload, payload_hash, payload_bytes, node_count, edge_count, created_at)
SELECT id, board_id, detached_board_id, name, kind,
  CASE WHEN json_valid(payload) THEN payload ELSE '{}' END,
  payload_hash, MAX(0, payload_bytes), MAX(0, node_count), MAX(0, edge_count), created_at
FROM snapshots;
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
CREATE TABLE card_templates_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK (kind IN ('text','character','image','prompt','shot','note','ipadapter','instantid','frame','comment','shape','audio','subject','ui','lottie')),
  title TEXT NOT NULL DEFAULT '',
  w REAL NOT NULL DEFAULT 272 CHECK (w BETWEEN 40 AND 3000),
  h REAL NOT NULL DEFAULT 320 CHECK (h BETWEEN 24 AND 3000),
  color TEXT NOT NULL DEFAULT 'orange',
  data TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data)),
  image_blob_key TEXT,
  thumb_blob_key TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO card_templates_new (id, name, kind, title, w, h, color, data, image_blob_key, thumb_blob_key, created_at, updated_at)
SELECT id, name, kind, title, MIN(3000, MAX(40, w)), MIN(3000, MAX(24, h)), color,
  CASE WHEN json_valid(data) THEN data ELSE '{}' END,
  image_blob_key, thumb_blob_key, created_at, updated_at
FROM card_templates;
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
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  node_count INTEGER NOT NULL DEFAULT 0 CHECK (node_count >= 0),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO trash_items_new (id, board_id, board_name, kind, title, payload, node_count, created_at)
SELECT id, board_id, board_name, kind, title,
  CASE WHEN json_valid(payload) THEN payload ELSE '{}' END,
  MAX(0, node_count), created_at
FROM trash_items;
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
CREATE TABLE ai_models_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT 'custom' CHECK (provider IN ('openai','deepseek','qwen','kimi','zhipu','openrouter','custom','kling','seedance','vidu','wanxiang','hailuo','veo','custom-video')),
  base_url TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  api_key TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO ai_models_new (id, name, provider, base_url, model, api_key, version, created_at, updated_at)
SELECT id, name,
  CASE WHEN provider IN ('openai','deepseek','qwen','kimi','zhipu','openrouter','custom','kling','seedance','vidu','wanxiang','hailuo','veo','custom-video') THEN provider ELSE 'custom' END,
  base_url, model, api_key, MAX(1, version), created_at, updated_at
FROM ai_models;
--> statement-breakpoint
INSERT INTO sqlite_sequence (name, seq) SELECT 'ai_models_new', seq FROM sqlite_sequence WHERE name = 'ai_models' AND NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'ai_models_new');
--> statement-breakpoint
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'ai_models'), 0)) WHERE name = 'ai_models_new';
--> statement-breakpoint
DROP TABLE ai_models;
--> statement-breakpoint
ALTER TABLE ai_models_new RENAME TO ai_models;
--> statement-breakpoint
CREATE UNIQUE INDEX ai_models_name_lower_unique ON ai_models (lower(name));
--> statement-breakpoint
DROP INDEX IF EXISTS idx_nodes_search_text;
--> statement-breakpoint
PRAGMA foreign_key_check;

ALTER TABLE nodes ADD COLUMN thumb_blob_key TEXT;
--> statement-breakpoint
CREATE TABLE generations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL,
  source_node_id INTEGER,
  result_node_id INTEGER,
  instruction TEXT NOT NULL DEFAULT '',
  prompt TEXT NOT NULL DEFAULT '',
  orientation TEXT NOT NULL DEFAULT 'square',
  image_blob_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX generations_source_idx ON generations (source_node_id, created_at);
--> statement-breakpoint
CREATE TABLE card_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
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

CREATE TABLE ops_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'rate',
  bucket TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  board_id INTEGER,
  detail TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_ops_log_bucket_created ON ops_log (bucket, created_at);
--> statement-breakpoint
CREATE INDEX idx_ops_log_created ON ops_log (created_at);

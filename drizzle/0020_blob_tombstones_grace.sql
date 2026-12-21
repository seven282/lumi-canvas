CREATE TABLE IF NOT EXISTS blob_tombstones (
  blob_key TEXT PRIMARY KEY,
  delete_after INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_blob_tombstones_delete_after ON blob_tombstones (delete_after);

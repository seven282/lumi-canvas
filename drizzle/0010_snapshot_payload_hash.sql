-- Snapshot dedupe/retention without loading whole payloads:
-- store an FNV-1a hash + payload length alongside each snapshot.
-- payload_hash stays '' for existing rows (FNV cannot be computed
-- in SQL); the server backfills it lazily on the next dedupe check
-- against that row. Forward-only, additive, no data loss.
ALTER TABLE snapshots ADD COLUMN payload_hash text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE snapshots ADD COLUMN payload_bytes integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE snapshots SET payload_bytes = length(payload);

-- Review16 #536: generation history thumbnail (backfilled by
-- setNodeThumbnail; lists prefer it over the full image).
ALTER TABLE generations ADD COLUMN thumb_blob_key text;
--> statement-breakpoint
-- Review16 #531: activity retention cutoff delete by age.
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log (created_at);

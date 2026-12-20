ALTER TABLE boards ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE INDEX idx_nodes_kind_updated ON nodes (kind, updated_at, id);
--> statement-breakpoint
DROP TABLE IF EXISTS nodes_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS edges_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS snapshots_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS generations_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS view_bookmarks_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS card_templates_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS trash_items_bak_20261220;
--> statement-breakpoint
DROP TABLE IF EXISTS ops_log_bak_20261220;

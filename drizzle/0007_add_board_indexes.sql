CREATE INDEX IF NOT EXISTS idx_nodes_board ON nodes (board_id, z, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_nodes_image_blob ON nodes (image_blob_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_nodes_thumb_blob ON nodes (thumb_blob_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_edges_board ON edges (board_id, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_snapshots_board ON snapshots (board_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_generations_board ON generations (board_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_generations_source ON generations (source_node_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_bookmarks_board ON view_bookmarks (board_id, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_activity_board ON activity_log (board_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_trash_created ON trash_items (created_at);

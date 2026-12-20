DELETE FROM edges WHERE id NOT IN (SELECT MIN(id) FROM edges GROUP BY board_id, MIN(from_id, to_id), MAX(from_id, to_id));
--> statement-breakpoint
DELETE FROM edges WHERE NOT EXISTS (SELECT 1 FROM nodes WHERE nodes.id = edges.from_id AND nodes.board_id = edges.board_id) OR NOT EXISTS (SELECT 1 FROM nodes WHERE nodes.id = edges.to_id AND nodes.board_id = edges.board_id);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS idx_edges_unique_pair ON edges (board_id, MIN(from_id, to_id), MAX(from_id, to_id));

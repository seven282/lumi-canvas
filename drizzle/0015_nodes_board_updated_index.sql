-- Review 168: sync-status / newest-card lookups by (board, updated_at)
-- used to scan+sort every card on the board on each poll.
CREATE INDEX IF NOT EXISTS `idx_nodes_board_updated` ON `nodes` (`board_id`, `updated_at`);

-- #478 drop *_bak_* backups (plaintext BYOK copies). Rollback: none by design; backups must not be restored.
DROP TABLE IF EXISTS boards_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS nodes_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS edges_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS snapshots_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS card_templates_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS trash_items_bak_20261221;
--> statement-breakpoint
DROP TABLE IF EXISTS ai_models_bak_20261221;

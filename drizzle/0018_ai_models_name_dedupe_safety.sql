UPDATE `ai_models` SET `name` = `name` || ' (' || `id` || '-' || `id` || ')' WHERE `id` IN (SELECT a.`id` FROM `ai_models` a WHERE EXISTS (SELECT 1 FROM `ai_models` b WHERE lower(b.`name`) = lower(a.`name`) AND b.`id` < a.`id`)) AND NOT EXISTS (SELECT 1 FROM `ai_models` c WHERE lower(c.`name`) = lower(`ai_models`.`name` || ' (' || `ai_models`.`id` || '-' || `ai_models`.`id` || ')'));
--> statement-breakpoint
UPDATE `ai_models` SET `name` = `name` || ' (' || `id` || '·' || `id` || '·' || `id` || ')' WHERE `id` IN (SELECT a.`id` FROM `ai_models` a WHERE EXISTS (SELECT 1 FROM `ai_models` b WHERE lower(b.`name`) = lower(a.`name`) AND b.`id` < a.`id`));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `ai_models_name_lower_unique` ON `ai_models` (lower(`name`));

UPDATE `ai_models` SET `name` = `name` || ' (' || `id` || ')' WHERE `id` IN (SELECT a.`id` FROM `ai_models` a WHERE EXISTS (SELECT 1 FROM `ai_models` b WHERE lower(b.`name`) = lower(a.`name`) AND b.`id` < a.`id`));
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_models_name_lower_unique` ON `ai_models` (lower(`name`));

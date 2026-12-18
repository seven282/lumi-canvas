CREATE TABLE `trash_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`board_id` integer,
	`board_name` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'nodes' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`payload` text NOT NULL,
	`node_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`board_id` integer,
	`board_name` text DEFAULT '' NOT NULL,
	`action` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);

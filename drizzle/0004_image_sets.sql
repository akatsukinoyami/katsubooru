CREATE TABLE `image_set` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`fetch_missing` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `set_page` (
	`set_source_id` integer NOT NULL,
	`position` integer NOT NULL,
	`source_post_id` integer NOT NULL,
	`md5` text,
	PRIMARY KEY(`set_source_id`, `position`),
	FOREIGN KEY (`set_source_id`) REFERENCES `set_source`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `set_page_md5` ON `set_page` (`md5`);--> statement-breakpoint
CREATE TABLE `set_source` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`set_id` integer NOT NULL,
	`source_id` integer NOT NULL,
	`source_set_id` integer NOT NULL,
	`title` text NOT NULL,
	FOREIGN KEY (`set_id`) REFERENCES `image_set`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_id`) REFERENCES `source`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `set_source_site` ON `set_source` (`source_id`,`source_set_id`);--> statement-breakpoint
CREATE INDEX `set_source_set` ON `set_source` (`set_id`);--> statement-breakpoint
ALTER TABLE `media` ADD `phash` text;--> statement-breakpoint
ALTER TABLE `post` ADD `parent_id` integer;--> statement-breakpoint
ALTER TABLE `post` ADD `pools_at` integer;--> statement-breakpoint
CREATE INDEX `post_parent` ON `post` (`source_id`,`parent_id`);--> statement-breakpoint
UPDATE `post` SET `meta_at` = NULL;

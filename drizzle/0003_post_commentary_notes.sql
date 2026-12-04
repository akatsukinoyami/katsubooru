CREATE TABLE `note` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`post_id` integer NOT NULL,
	`x` integer NOT NULL,
	`y` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_post` ON `note` (`post_id`);--> statement-breakpoint
ALTER TABLE `post` ADD `comment_title` text;--> statement-breakpoint
ALTER TABLE `post` ADD `comment_body` text;--> statement-breakpoint
ALTER TABLE `post` ADD `comment_title_en` text;--> statement-breakpoint
ALTER TABLE `post` ADD `comment_body_en` text;--> statement-breakpoint
ALTER TABLE `post` ADD `meta_at` integer;
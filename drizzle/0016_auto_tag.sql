CREATE TABLE `auto_tag` (
	`media_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	`model` text NOT NULL,
	`score` real NOT NULL,
	PRIMARY KEY(`media_id`, `tag_id`),
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `auto_tag_tag` ON `auto_tag` (`tag_id`);--> statement-breakpoint
ALTER TABLE `media` ADD `tagged_with` text;
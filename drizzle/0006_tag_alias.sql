CREATE TABLE `tag_alias` (
	`source_id` integer NOT NULL,
	`name` text NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`source_id`, `name`),
	FOREIGN KEY (`source_id`) REFERENCES `source`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tag_alias_tag` ON `tag_alias` (`tag_id`);--> statement-breakpoint
CREATE INDEX `tag_alias_name` ON `tag_alias` (`name`);
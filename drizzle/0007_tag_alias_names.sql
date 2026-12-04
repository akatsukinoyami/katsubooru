-- Aliases are now names only, no tag is merged or deleted. The old table held merge records only.
DROP TABLE `tag_alias`;--> statement-breakpoint
CREATE TABLE `tag_alias` (
	`name` text PRIMARY KEY NOT NULL,
	`target` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tag_alias_target` ON `tag_alias` (`target`);

ALTER TABLE `post` ADD `md5` text NOT NULL DEFAULT '';--> statement-breakpoint
UPDATE `post` SET `md5` = (SELECT `md5` FROM `media` WHERE `media`.`id` = `post`.`media_id`);--> statement-breakpoint
CREATE INDEX `post_md5` ON `post` (`md5`);--> statement-breakpoint
-- Hash every media again: the worker checks each newly hashed media for near-duplicates.
UPDATE `media` SET `phash` = NULL;

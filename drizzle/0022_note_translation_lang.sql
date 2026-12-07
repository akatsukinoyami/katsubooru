ALTER TABLE `note` ADD `translation_lang` text;--> statement-breakpoint
-- Translations so far were all made in Russian.
UPDATE `note` SET `translation_lang` = 'ru' WHERE `translation` IS NOT NULL;
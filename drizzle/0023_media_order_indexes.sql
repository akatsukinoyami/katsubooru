CREATE INDEX `media_size` ON `media` (`size`);--> statement-breakpoint
CREATE INDEX `media_mpixels` ON `media` ("width" * "height");--> statement-breakpoint
CREATE INDEX `media_aspect` ON `media` (1.0 * "width" / "height");
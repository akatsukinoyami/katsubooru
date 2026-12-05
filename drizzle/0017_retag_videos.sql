-- Videos and GIFs were tagged from one frame; the worker tags them again from several.
UPDATE media SET tagged_with = NULL WHERE ext IN ('mp4', 'webm', 'gif');

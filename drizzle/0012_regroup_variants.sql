-- Groups now also follow site parent/child links: the worker builds them again.
UPDATE `media` SET `variant_of` = NULL;

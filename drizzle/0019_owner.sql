-- The first account becomes owner: the only role that may make and change admins.
UPDATE `user` SET `role` = 'owner' WHERE `id` = (SELECT min(`id`) FROM `user`);

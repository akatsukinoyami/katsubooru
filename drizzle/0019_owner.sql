-- The first admin becomes owner (not a plain user: an admin could demote or delete another admin before): the only role that may make and change admins.
UPDATE `user` SET `role` = 'owner' WHERE `id` = (SELECT min(`id`) FROM `user` WHERE `role` = 'admin');

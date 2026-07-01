-- +migrate Up
ALTER TABLE `user_setting` ADD COLUMN `save` smallint NOT NULL DEFAULT 0 COMMENT '是否保存到通讯录 1.是';

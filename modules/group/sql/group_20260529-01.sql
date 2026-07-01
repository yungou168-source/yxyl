-- +migrate Up

-- 群公告置顶
ALTER TABLE `group` ADD COLUMN notice_pinned tinyint(1) NOT NULL DEFAULT 0 COMMENT '群公告是否置顶：0-否，1-是';

-- +migrate Down

ALTER TABLE `group` DROP COLUMN notice_pinned;

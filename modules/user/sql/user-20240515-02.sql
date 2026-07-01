
-- +migrate Up

-- 检查invite_code列是否存在，如果不存在则添加
-- 这个迁移在之前的版本中可能已经执行过了
SET @exist := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user' AND COLUMN_NAME = 'invite_code');
SET @sqlstmt := IF(@exist > 0, 'SELECT 1', 'ALTER TABLE `user` ADD COLUMN `invite_code` varchar(40) NOT NULL DEFAULT \'\' COMMENT \'用户注册时使用的邀请码\' AFTER `github_uid`');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- +migrate Down

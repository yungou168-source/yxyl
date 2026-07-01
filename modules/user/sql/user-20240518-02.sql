
-- +migrate Up

-- 添加 creator_name 字段（如果不存在才添加）
SET @dbname = DATABASE();
SET @tablename = 'user_invite_code';
SET @columnname = 'creator_name';
SET @preparedStatement = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) = 0,
    'ALTER TABLE `user_invite_code` ADD COLUMN `creator_name` varchar(100) NOT NULL DEFAULT '''' COMMENT ''邀请人名称'' AFTER `uid`',
    'SELECT 1'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- +migrate Down

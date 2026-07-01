
-- +migrate Up

-- 给 user_bank_card 表添加 is_default 和 phone 字段（如果不存在才添加）
SET @dbname = DATABASE();
SET @tablename = 'user_bank_card';
SET @columnname = 'is_default';
SET @preparedStatement = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) = 0,
    'ALTER TABLE `user_bank_card` ADD COLUMN `is_default` tinyint NOT NULL DEFAULT 0 COMMENT ''是否默认 0.否 1.是'' AFTER `status`',
    'SELECT 1'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

SET @columnname = 'phone';
SET @preparedStatement = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) = 0,
    'ALTER TABLE `user_bank_card` ADD COLUMN `phone` varchar(20) NOT NULL DEFAULT '''' COMMENT ''银行预留手机号'' AFTER `is_default`',
    'SELECT 1'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- +migrate Down

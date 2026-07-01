-- +migrate Up

-- 给 user 表添加 pay_password 字段（支付/提现密码）
SET @dbname = DATABASE();
SET @tablename = 'user';
SET @columnname = 'pay_password';
SET @preparedStatement = (SELECT IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) = 0,
    'ALTER TABLE `user` ADD COLUMN `pay_password` varchar(40) NOT NULL DEFAULT '''' COMMENT ''支付/提现密码''',
    'SELECT 1'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- +migrate Down

-- ============================================================
-- Withdraw control and manual fund freeze migration
-- Database: im
-- Date: 2026-06-15
-- ============================================================

CREATE TABLE IF NOT EXISTS `user_withdraw_control` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `withdraw_enabled` tinyint NOT NULL DEFAULT 1 COMMENT '提现控制 1.允许 0.禁止',
  `block_message` varchar(500) NOT NULL DEFAULT '由于账户错误，导致该笔资金冻结' COMMENT '禁止提现时展示给用户的提示语',
  `operator_uid` varchar(40) NOT NULL DEFAULT '' COMMENT '设置管理员UID',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_uid` (`uid`),
  KEY `idx_withdraw_enabled` (`withdraw_enabled`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户提现控制表';

DROP PROCEDURE IF EXISTS add_user_fund_log_frozen_balance_column;
DELIMITER //
CREATE PROCEDURE add_user_fund_log_frozen_balance_column()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_fund_log'
      AND COLUMN_NAME = 'frozen_balance'
  ) THEN
    ALTER TABLE `user_fund_log` ADD COLUMN `frozen_balance` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '变动后冻结金额' AFTER `balance`;
  END IF;
END //
DELIMITER ;
CALL add_user_fund_log_frozen_balance_column();
DROP PROCEDURE IF EXISTS add_user_fund_log_frozen_balance_column;

DROP PROCEDURE IF EXISTS add_withdraw_freeze_compat_columns;
DELIMITER //
CREATE PROCEDURE add_withdraw_freeze_compat_columns()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'device'
      AND COLUMN_NAME = 'login_ip'
  ) THEN
    ALTER TABLE `device` ADD COLUMN `login_ip` varchar(40) NOT NULL DEFAULT '' COMMENT 'last login IP' AFTER `device_model`;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_fund_log'
      AND COLUMN_NAME = 'operator_name'
  ) THEN
    ALTER TABLE `user_fund_log` ADD COLUMN `operator_name` varchar(100) NOT NULL DEFAULT '' COMMENT 'operator name' AFTER `operator_uid`;
  END IF;
END //
DELIMITER ;
CALL add_withdraw_freeze_compat_columns();
DROP PROCEDURE IF EXISTS add_withdraw_freeze_compat_columns;

DROP PROCEDURE IF EXISTS normalize_withdraw_freeze_collation;
DELIMITER //
CREATE PROCEDURE normalize_withdraw_freeze_collation()
BEGIN
  DECLARE target_collation varchar(64) DEFAULT 'utf8mb4_unicode_ci';
  SELECT TABLE_COLLATION INTO target_collation
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'user'
  LIMIT 1;

  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_balance'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `user_balance` CONVERT TO CHARACTER SET utf8mb4 COLLATE ', target_collation);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_bank_card'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `user_bank_card` CONVERT TO CHARACTER SET utf8mb4 COLLATE ', target_collation);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_fund_log'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `user_fund_log` CONVERT TO CHARACTER SET utf8mb4 COLLATE ', target_collation);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_withdrawal'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `user_withdrawal` CONVERT TO CHARACTER SET utf8mb4 COLLATE ', target_collation);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_withdraw_control'
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `user_withdraw_control` CONVERT TO CHARACTER SET utf8mb4 COLLATE ', target_collation);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //
DELIMITER ;
CALL normalize_withdraw_freeze_collation();
DROP PROCEDURE IF EXISTS normalize_withdraw_freeze_collation;

-- Verify table and column.
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'user_withdraw_control';

SELECT COLUMN_NAME, COLUMN_TYPE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'user_fund_log'
  AND COLUMN_NAME IN ('frozen_balance', 'operator_name');

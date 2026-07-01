-- +migrate Up

DROP PROCEDURE IF EXISTS add_withdraw_freeze_compat_columns;
-- +migrate StatementBegin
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
END;
-- +migrate StatementEnd
CALL add_withdraw_freeze_compat_columns();
DROP PROCEDURE IF EXISTS add_withdraw_freeze_compat_columns;

DROP PROCEDURE IF EXISTS normalize_withdraw_freeze_collation;
-- +migrate StatementBegin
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
END;
-- +migrate StatementEnd
CALL normalize_withdraw_freeze_collation();
DROP PROCEDURE IF EXISTS normalize_withdraw_freeze_collation;

-- +migrate Down

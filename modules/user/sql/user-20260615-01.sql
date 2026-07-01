-- +migrate Up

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
-- +migrate StatementBegin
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
END;
-- +migrate StatementEnd
CALL add_user_fund_log_frozen_balance_column();
DROP PROCEDURE IF EXISTS add_user_fund_log_frozen_balance_column;

-- +migrate Down

DROP PROCEDURE IF EXISTS drop_user_fund_log_frozen_balance_column;
-- +migrate StatementBegin
CREATE PROCEDURE drop_user_fund_log_frozen_balance_column()
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user_fund_log'
      AND COLUMN_NAME = 'frozen_balance'
  ) THEN
    ALTER TABLE `user_fund_log` DROP COLUMN `frozen_balance`;
  END IF;
END;
-- +migrate StatementEnd
CALL drop_user_fund_log_frozen_balance_column();
DROP PROCEDURE IF EXISTS drop_user_fund_log_frozen_balance_column;

DROP TABLE IF EXISTS `user_withdraw_control`;

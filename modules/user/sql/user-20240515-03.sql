
-- +migrate Up

-- 用户余额表
CREATE TABLE IF NOT EXISTS `user_balance` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `balance` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '余额',
  `frozen_balance` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '冻结金额',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uk_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户余额表';

-- 用户资金明细表
CREATE TABLE IF NOT EXISTS `user_fund_log` (
  `id` bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` varchar(40) NOT NULL DEFAULT '' COMMENT '用户UID',
  `type` smallint NOT NULL DEFAULT 1 COMMENT '类型 1.充值 2.扣除',
  `amount` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '变动金额',
  `balance` decimal(12,2) NOT NULL DEFAULT 0.00 COMMENT '变动后余额',
  `remark` varchar(500) NOT NULL DEFAULT '' COMMENT '备注',
  `operator_uid` varchar(40) NOT NULL DEFAULT '' COMMENT '操作人UID',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_uid` (`uid`),
  KEY `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户资金明细表';

-- +migrate Down
